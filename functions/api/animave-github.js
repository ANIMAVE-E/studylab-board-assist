const branchName = /^[a-z0-9](?:[a-z0-9-]{0,62})$/i
const repoName = /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i
const MAX_FILE = 1_000_000
const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const encode = (text) => {
  const bytes = new TextEncoder().encode(text)
  let raw = ''
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(raw)
}
function decode(value) {
  if (typeof value !== 'string' || value.length > 1_400_000) throw new Error('File exceeds 1 MB.')
  const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0))
  if (bytes.length > MAX_FILE || bytes.includes(0)) throw new Error('Choose a text file of at most 1 MB.')
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}
export async function githubTool({ request, env, uid, day }) {
  if (request.method !== 'POST') return reply(405, { error: 'POST only.' })
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin) return reply(403, { error: 'Other origin.' })
  if (!env.GITHUB_WRITE_TOKEN) return reply(503, { error: 'not set up: add GITHUB_WRITE_TOKEN in Cloudflare' })
  const raw = await request.text()
  if (raw.length > 2_100_000) return reply(413, { error: 'Request is too large.' })
  let b
  try { b = JSON.parse(raw) } catch { return reply(400, { error: 'Invalid input.' }) }
  const op = b?.op
  if (!['branch', 'read', 'write', 'edit', 'pr', 'list', 'checks'].includes(op)) return reply(400, { error: 'Invalid operation.' })
  const repos = String(env.GITHUB_WRITE_REPOS || 'ANIMAVE-E/neotech').split(',').map(r => r.trim()).filter(r => repoName.test(r))
  if (op === 'list' && b.arg === 'repos') return reply(200, { repos })
  const repo = repos.find(r => r.toLowerCase() === String(b.repo || 'ANIMAVE-E/neotech').toLowerCase())
  if (!repo) return reply(403, { error: 'Repository is outside GITHUB_WRITE_REPOS.' })
  if (op === 'branch' && (typeof b.arg !== 'string' || !branchName.test(b.arg))) return reply(400, { error: 'Choose a short branch name.' })
  const branch = op === 'branch' ? 'assist/' + b.arg : b.branch
  if (['branch', 'read', 'write', 'edit', 'pr'].includes(op) && (typeof branch !== 'string' || !branch.startsWith('assist/') || !branchName.test(branch.slice(7)))) {
    return reply(403, { error: 'Choose a branch named assist/<short-name>.' })
  }
  const name = typeof b.arg === 'string' ? b.arg : ''
  if (['read', 'write', 'edit'].includes(op) && (name.length > 300 || !/^[a-z0-9_. /-]+$/i.test(name) ||
       name.split('/').some(part => !part || part.trim() !== part || /^\.{1,2}$|^\.github$|^\.git$/i.test(part)))) {
    return reply(403, { error: 'This path is unavailable.' })
  }
  const token = env.GITHUB_WRITE_TOKEN
  const api = (route, method = 'GET', body) => fetch('https://api.github.com/repos/' + repo + route, {
    method, redirect: 'manual', signal: AbortSignal.timeout(12000),
    headers: { 'user-agent': 'StudyLab-NeocoAI', authorization: 'Bearer ' + token, 'x-github-api-version': '2022-11-28', accept: 'application/vnd.github+json', 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const bad = response => reply(response.status === 404 ? 404 : response.status === 409 ? 409 : 502, { error: 'GitHub returned HTTP ' + response.status + '.' })
  try {
    if (op === 'branch') {
      const base = await api('/git/ref/heads/develop')
      if (!base.ok) return bad(base)
      const sha = (await base.json()).object?.sha
      if (!/^[a-f0-9]{40}$/i.test(sha || '')) return reply(502, { error: 'GitHub did not return a develop commit.' })
      const created = await api('/git/refs', 'POST', { ref: 'refs/heads/' + branch, sha })
      return created.ok ? reply(201, { branch, from: 'develop' }) : bad(created)
    }
    if (op === 'list') {
      if (name !== 'branches' && name !== 'prs') return reply(400, { error: 'Choose repos, branches, or prs.' })
      const response = await api(name === 'branches' ? '/branches?per_page=30' : '/pulls?base=develop&per_page=30')
      if (!response.ok) return bad(response)
      const entries = await response.json()
      return reply(200, { entries: entries.map(e => name === 'branches' ? e.name : { title: e.title, number: e.number, url: e.html_url, head: e.head?.ref }) })
    }
    if (op === 'checks') {
      if (!/^[1-9]\d{0,8}$/.test(name)) return reply(400, { error: 'Give a pull request number.' })
      const pr = await api('/pulls/' + name)
      if (!pr.ok) return bad(pr)
      const sha = (await pr.json()).head?.sha
      if (!/^[a-f0-9]{40}$/i.test(sha || '')) return reply(502, { error: 'GitHub did not return a commit.' })
      const checks = await api('/commits/' + sha + '/check-runs?per_page=30')
      if (!checks.ok) return bad(checks)
      return reply(200, { checks: ((await checks.json()).check_runs || []).map(c => ({ name: c.name, status: c.status, conclusion: c.conclusion })) })
    }
    if (op === 'pr') {
      if (!name.trim() || name.length > 200 || typeof b.text !== 'string' || b.text.length > 18000) return reply(400, { error: 'Provide a title and description.' })
      const pull = await api('/pulls', 'POST', { head: branch, base: 'develop', title: name, body: b.text })
      if (!pull.ok) return bad(pull)
      const entry = await pull.json()
      return reply(201, { number: entry.number, url: entry.html_url })
    }
    const path = '/contents/' + name.split('/').map(encodeURIComponent).join('/')
    const current = await api(path + '?ref=' + encodeURIComponent(branch))
    if (!current.ok && !(op === 'write' && current.status === 404)) return bad(current)
    const file = current.ok ? await current.json() : null
    if (file && (file.type !== 'file' || file.size > MAX_FILE || !/^[a-f0-9]{40}$/i.test(file.sha || ''))) return reply(400, { error: 'Choose a regular text file of at most 1 MB.' })
    if (op === 'read') return reply(200, { path: name, text: decode(file.content) })
    if (typeof b.text !== 'string') return reply(400, { error: 'A replacement block is required.' })
    let text = b.text
    if (op === 'edit') {
      if (typeof b.old !== 'string' || !b.old) return reply(400, { error: 'An exact old block is required.' })
      const before = decode(file.content), at = before.indexOf(b.old)
      if (at < 0 || before.indexOf(b.old, at + 1) >= 0) return reply(409, { error: 'The old block must match exactly once.' })
      text = before.slice(0, at) + text + before.slice(at + b.old.length)
    }
    if (new TextEncoder().encode(text).length > MAX_FILE) return reply(413, { error: 'File exceeds 1 MB.' })
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS an_github_usage (user_id INTEGER NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(user_id,day))').run()
    const allowed = await env.DB.prepare('INSERT INTO an_github_usage VALUES (?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET n=n+1 WHERE n<30 RETURNING n').bind(uid, day).first()
    if (!allowed) return reply(429, { error: 'Daily cap of 30 commit attempts reached.' })
    const saved = await api(path, 'PUT', { branch, message: 'Neoco AI: update ' + name, content: encode(text), sha: file?.sha })
    if (!saved.ok) return bad(saved)
    return reply(200, { branch, path: name, sha: (await saved.json()).commit?.sha })
  } catch { return reply(502, { error: 'GitHub could not complete the operation.' }) }
}
