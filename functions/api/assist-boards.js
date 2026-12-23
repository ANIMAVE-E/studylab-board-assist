// The session gateway authorizes this route. The expected owner guards
// long-lived tabs whose browser cookies have switched to a different account.
import { currentSession } from './auth/[[path]].js'
import { accessOf, windowState } from '../../lib/access.js'

const reply = (status, value) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } })
const idPattern = /^[\w-]{1,80}$/
const maxBoard = 8 * 1024 * 1024
const maxAccount = 64 * 1024 * 1024
const maxBoards = 500
const maxRecords = 2000 // tombstones retained to reject stale offline writes
const encoder = new TextEncoder()
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
function validBoard(board, id) {
  if (!object(board) || board.id !== id || typeof board.t !== 'string' || board.t.length > 500 ||
      !Array.isArray(board.msgs) || board.msgs.length > 5000) return false
  const mids = new Set()
  for (const m of board.msgs) {
    if (!object(m) || typeof m.t !== 'string' || typeof m.r !== 'string') return false
    if (m.mid != null) {
      if (typeof m.mid !== 'string' || !idPattern.test(m.mid) || mids.has(m.mid)) return false
      mids.add(m.mid)
    }
  }
  if (board.scene != null) {
    if (!object(board.scene) || !Array.isArray(board.scene.elements) || board.scene.elements.length > 10000 ||
        (board.scene.files != null && !object(board.scene.files))) return false
    const ids = new Set()
    for (const el of board.scene.elements) {
      if (!object(el) || typeof el.id !== 'string' || !idPattern.test(el.id) ||
          ids.has(el.id) || typeof el.type !== 'string') return false
      ids.add(el.id)
      for (const field of ['x','y','width','height','angle','version','versionNonce','updated'])
        if (el[field] != null && !Number.isFinite(el[field])) return false
    }
    for (const [key, file] of Object.entries(board.scene.files || {}))
      if (!idPattern.test(key) || !object(file) || (file.dataURL != null && typeof file.dataURL !== 'string')) return false
  }
  for (const key of ['teacherSession','agenda','turnState','checkFeedback','lastAsk','queued','ownership'])
    if (board[key] != null && !object(board[key])) return false
  if (board.skeletons != null && !Array.isArray(board.skeletons)) return false
  if (board.dsl != null && typeof board.dsl !== 'string') return false
  return true
}

export async function onRequest({ request, env, data }) {
  const uid = data?.access?.uid
  if (!uid) return reply(401, { code: 'sign-in-required' })
  if (!env.DB) return reply(503, { code: 'board-storage-unavailable' })
  const session = await currentSession(env.DB, request)
  if (!session || String(session.id) !== String(uid) || windowState(accessOf(session), Math.floor(Date.now() / 1000)) !== 'ok')
    return reply(401, { code: 'sign-in-required' })
  const url = new URL(request.url)
  if (request.headers.get('x-board-owner') !== String(uid) ||
      (request.headers.get('origin') && request.headers.get('origin') !== url.origin))
    return reply(403, { code: 'account-changed' })
  const id = url.searchParams.get('id')
  if (id !== null && !idPattern.test(id)) return reply(400, { code: 'invalid-board' })
  if (!['GET', 'PUT'].includes(request.method) || (request.method === 'PUT' && id === null))
    return reply(405, { code: 'invalid-method' })

  const db = env.DB, q = (sql, ...params) => db.prepare(sql).bind(...params)
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS assist_boards (uid INTEGER NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL, op TEXT NOT NULL, title TEXT NOT NULL, size INTEGER NOT NULL, PRIMARY KEY(uid,id))'),
    db.prepare('CREATE TABLE IF NOT EXISTS assist_board_parts (uid INTEGER NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL, part INTEGER NOT NULL, contents TEXT NOT NULL, PRIMARY KEY(uid,id,revision,part))')
  ])
  if (request.method === 'GET') {
    if (id === null) {
      const after = url.searchParams.get('after') || ''
      const page = (await q('SELECT id, revision, title, size=0 AS deleted FROM assist_boards WHERE uid=? AND id>? ORDER BY id LIMIT 101', uid, after).all()).results
      const boards = page.slice(0, 100)
      return reply(200, { boards, next: page.length > 100 ? boards[99].id : null })
    }
    const [meta, parts] = await db.batch([
      q('SELECT revision, size FROM assist_boards WHERE uid=? AND id=?', uid, id),
      q('SELECT p.contents FROM assist_board_parts p JOIN assist_boards b USING(uid,id,revision) WHERE uid=? AND id=? ORDER BY part', uid, id)
    ])
    const row = meta.results[0]
    return reply(200, { revision: row?.revision || 0, board: row?.size ? JSON.parse(parts.results.map(p => p.contents).join('')) : null })
  }

  const stream = request.body?.getReader()
  if (!stream) return reply(400, { code: 'invalid-board' })
  const decoder = new TextDecoder()
  let raw = '', uploaded = 0
  for (;;) {
    const part = await stream.read()
    if (part.done) break
    uploaded += part.value.byteLength
    if (uploaded > maxBoard + 1024) {
      await stream.cancel()
      return reply(413, { code: 'board-quota' })
    }
    raw += decoder.decode(part.value, { stream: true })
  }
  raw += decoder.decode()
  let input
  try { input = JSON.parse(raw) } catch { return reply(400, { code: 'invalid-board' }) }
  const { base, op, board } = input || {}
  if (!Number.isSafeInteger(base) || base < 0 || typeof op !== 'string' || !idPattern.test(op) ||
      (board !== null && !validBoard(board, id)))
    return reply(400, { code: 'invalid-board' })

  const body = board ? JSON.stringify(board) : ''
  const size = encoder.encode(body).byteLength
  if (size > maxBoard) return reply(413, { code: 'board-quota' })
  const old = await q('SELECT revision, op FROM assist_boards WHERE uid=? AND id=?', uid, id).first()
  if (old?.op === op) return reply(200, { revision: old.revision })
  if ((old?.revision || 0) !== base) return reply(409, { code: 'board-conflict' })
  if (!old && board === null) return reply(200, { revision: 0 }) // do not create nonexistent-board tombstones

  const revision = base + 1, title = board?.t.slice(0, 80) || ''
  const vacant = '(SELECT COALESCE(SUM(size),0) FROM assist_boards WHERE uid=? AND id<>?) + ? <= ?'
  // Revalidate identity at the actual database mutation, not merely at
  // request entry: logout, disable or deletion can race a large upload.
  const alive = 'EXISTS (SELECT 1 FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=? AND u.disabled=0 AND s.token_hash=? AND s.expires>unixepoch())'
  const change = base ?
    q('UPDATE assist_boards SET revision=?,op=?,title=?,size=? WHERE uid=? AND id=? AND revision=? AND ' + vacant + ' AND (?=0 OR (SELECT COUNT(*) FROM assist_boards WHERE uid=? AND id<>? AND size>0) < ?) AND ' + alive,
      revision, op, title, size, uid, id, base, uid, id, size, maxAccount, size, uid, id, maxBoards, uid, session.s_hash) :
    q('INSERT INTO assist_boards (uid,id,revision,op,title,size) SELECT ?,?,?,?,?,? WHERE ' + vacant +
      ' AND (SELECT COUNT(*) FROM assist_boards WHERE uid=? AND size>0) < ? AND (SELECT COUNT(*) FROM assist_boards WHERE uid=?) < ? AND ' + alive + ' ON CONFLICT(uid,id) DO NOTHING',
      uid, id, revision, op, title, size, uid, id, size, maxAccount, uid, maxBoards, uid, maxRecords, uid, session.s_hash)
  const statements = [change]
  for (let start = 0, i = 0; start < body.length; i++) {
    let end = Math.min(body.length, start + 200000)
    if (end < body.length && /[\uD800-\uDBFF]/.test(body[end - 1])) end--
    statements.push(q('INSERT OR IGNORE INTO assist_board_parts (uid,id,revision,part,contents) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM assist_boards WHERE uid=? AND id=? AND revision=? AND op=?)',
      uid, id, revision, i, body.slice(start, end), uid, id, revision, op))
    start = end
  }
  statements.push(q('DELETE FROM assist_board_parts WHERE uid=? AND id=? AND revision<? AND EXISTS (SELECT 1 FROM assist_boards WHERE uid=? AND id=? AND revision=? AND op=?)',
    uid, id, revision, uid, id, revision, op))
  const [written] = await db.batch(statements)
  if (written.meta?.changes) return reply(200, { revision })
  if (!await currentSession(db, request)) return reply(401, { code: 'sign-in-required' })
  const current = await q('SELECT revision, op FROM assist_boards WHERE uid=? AND id=?', uid, id).first()
  if (current?.op === op) return reply(200, { revision: current.revision })
  if ((current?.revision || 0) !== base) return reply(409, { code: 'board-conflict' })
  return reply(413, { code: 'board-quota' })
}
