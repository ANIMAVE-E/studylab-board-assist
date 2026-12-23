// Offline acceptance fixture. Use Node 22.13+ with node:sqlite available.
// No network, browser, model credentials or cloud databases are used.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { runInNewContext } from 'node:vm'
import { onRequest } from '../../functions/api/assist-boards.js'

const sql = new DatabaseSync(':memory:')
sql.exec(`
  CREATE TABLE users (id INTEGER PRIMARY KEY, disabled INTEGER, flags TEXT, is_admin INTEGER);
  CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER, expires INTEGER);
  INSERT INTO users VALUES (10,0,'{}',0), (20,0,'{}',0);
`)
let revokeDuringMutation = null
function database() {
  return {
    prepare(query) {
      const queryStatement = sql.prepare(query)
      function bind(...params) {
        return {
          first: async () => queryStatement.get(...params),
          all: async () => ({ results: queryStatement.all(...params) }),
          run: async () => ({ meta: queryStatement.run(...params) }),
          read: /^SELECT .+ FROM/i.test(query), query
        }
      }
      return { bind, run: () => bind().run() }
    },
    async batch(statements) {
      if(revokeDuringMutation && /^(INSERT INTO|UPDATE) assist_boards/.test(statements[0]?.query || '')) { revokeDuringMutation(); revokeDuringMutation=null }
      sql.exec('BEGIN')
      try {
        const results = []
        for (const s of statements) results.push(await (s.read ? s.all() : s.run()))
        sql.exec('COMMIT')
        return results
      } catch (err) {
        sql.exec('ROLLBACK')
        throw err
      }
    }
  }
}
const DB = database()
async function device(uid, token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const hash = Buffer.from(digest).toString('base64')
  sql.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash, uid, Math.floor(Date.now() / 1000) + 3600)
  return (id, body, expectedOwner = uid) => onRequest({
    request: new Request('https://fixture.test/api/assist-boards' + (id ? '?id=' + id : ''), {
      method: body ? 'PUT' : 'GET',
      headers: { cookie: '__Host-sl_session=' + token, 'x-board-owner': String(expectedOwner), origin: 'https://fixture.test' },
      body: body ? JSON.stringify(body) : undefined
    }),
    env: { DB }, data: { access: { uid } }
  })
}
const phone = await device(10, 'a'.repeat(43))
const laptop = await device(10, 'b'.repeat(43))
const guest = await device(20, 'c'.repeat(43))
const board = { id: 'dns', t: 'DNS', msgs: [{ mid: 'm1', r: 'u', t: 'Explain DNS' }],
  scene: { elements: [{ id: 'image', type: 'image', fileId: 'image' }],
    files: { image: { dataURL: 'data:image/png;base64,' + 'A'.repeat(1300000) } } } }

const save = { base: 0, op: 'phone-initial', board }
const initial = await phone('dns', save)
assert.equal(initial.status, 200)
assert.equal((await initial.json()).revision, 1)
assert.deepEqual(await (await laptop('dns')).json(), { revision: 1, board })
assert.deepEqual(await (await laptop('dns', save)).json(), { revision: 1 })
assert.deepEqual(await (await guest('dns')).json(), { revision: 0, board: null })
assert.equal((await guest('dns', save, 10)).status, 403)
assert.equal((await phone('dns', null, 20)).status, 403)
assert.deepEqual((await (await guest()).json()).boards, [])

const renamed = { ...board, t: 'DNS on laptop' }
assert.equal((await laptop('dns', { base: 1, op: 'laptop-title', board: renamed })).status, 200)
assert.equal((await phone('dns', { base: 1, op: 'phone-stale', board })).status, 409)
assert.deepEqual(await (await laptop('dns')).json(), { revision: 2, board: renamed })
assert.equal((await phone('dns', { base: 2, op: 'phone-delete', board: null })).status, 200)
assert.equal((await laptop('dns', { base: 2, op: 'laptop-stale', board: renamed })).status, 409)
assert.deepEqual(await (await laptop('dns')).json(), { revision: 3, board: null })

// Use the actual progress merge implementation for the paired chat edits.
const sandbox = { window: { addEventListener() {} }, location: { pathname: '/study/' } }
runInNewContext(readFileSync(new URL('../../public/study/sync.js', import.meta.url), 'utf8'), sandbox)
const pack = (...s) => ({ 'studylab:aiAssist': JSON.stringify({ s }) })
const base = { id: 'chat', t: 'DNS', c: [{ mid: 'original', r: 'u', t: 'DNS' }], u: 0 }
const rename = { ...base, t: 'DNS lookup', rn: 1, c: base.c.concat({ mid: 'phone', r: 'u', t: 'What is TTL?' }), u: 1 }
const append = { ...base, c: base.c.concat({ mid: 'laptop', r: 'u', t: 'Explain caching' }), u: 2 }
const sync = sandbox.window.SLSync
const merge = (a, b, c) => JSON.parse(sync.merge(a, b, c)['studylab:aiAssist']).s
const chats = merge(pack(base), pack(rename), pack(append))
assert.equal(chats.length, 1)
assert.equal(chats[0].t, 'DNS lookup')
assert.deepEqual(chats[0].c.map(m => m.mid).sort(), ['laptop', 'original', 'phone'])
assert.deepEqual(merge(pack(base), pack(), pack(append)), [])

// Server shape validation and missing deletes do not accumulate tombstones.
assert.equal((await phone('bad', {base:0,op:'bad',board:{id:'bad',t:'Bad',msgs:[],scene:{elements:[{id:'e',type:'text',x:'bad'}]}}})).status, 400)
assert.deepEqual(await (await phone('missing', {base:0,op:'missing-del',board:null})).json(), {revision:0})
assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM assist_boards WHERE uid=10 AND id='missing'").get().n, 0)
// Resurrecting an old tombstone still counts against active cap.
const fill=sql.prepare('INSERT INTO assist_boards(uid,id,revision,op,title,size) VALUES (?,?,?,?,?,?)')
for(let i=0;i<500;i++) fill.run(10,'cap-'+i,1,'op','title',1)
assert.equal((await phone('dns',{base:3,op:'resurrect',board})).status,413)
sql.prepare("DELETE FROM assist_boards WHERE uid=10 AND id LIKE 'cap-%'").run()
// Explicit account ownership, coherent element version, cross-field check.
const bsw={window:{},crypto}
runInNewContext(readFileSync(new URL('../../public/study/boardstore.js',import.meta.url),'utf8'),bsw)
const {mergeBoard,legacyOwner}=bsw.window.SLBoardStore._test
assert.equal(legacyOwner(JSON.stringify({v:1,chats:[]}),10),'legacy-unowned')
assert.equal(legacyOwner(JSON.stringify({accountOwnerId:20,chats:[]}),10),'legacy-unowned')
assert.equal(legacyOwner(JSON.stringify({accountOwnerId:10,chats:[]}),10),10)
const qboard={id:'q',scene:{elements:[{id:'q',type:'text',x:0,y:0,isDeleted:false}]},teacherSession:{phase:'waiting_answer',pendingCheck:{visibleElementId:'q'}}}
const left=structuredClone(qboard), right=structuredClone(qboard)
left.teacherSession.pendingCheck.answerId='a1'
right.scene.elements[0].isDeleted=true
assert.equal(mergeBoard(qboard,left,right).conflict,true)
const x=structuredClone(qboard),y=structuredClone(qboard)
x.scene.elements[0].x=30; y.scene.elements[0].y=40
assert.equal(mergeBoard(qboard,x,y).conflict,true)
// Concurrent choices do not synthesize a model/provider/effort selection.
const choice=(m)=>({'studylab:aiAssist':JSON.stringify({m})})
const cb={model:'m0',effort:'low',selectionAt:1},cl={model:'m1',effort:'high',selectionAt:2},cr={model:'m2',effort:'max',selectionAt:3}
const selected=JSON.parse(sync.merge(choice(cb),choice(cl),choice(cr))['studylab:aiAssist']).m
assert.deepEqual(selected,cr)
// Simulate deleting an account after request authentication, immediately
// before the atomic board mutation. Neither metadata nor chunks may survive.
sql.prepare("INSERT INTO users VALUES (30,0,'{}',0)").run()
const staleDevice=await device(30,'d'.repeat(43))
revokeDuringMutation=()=>{sql.exec('DELETE FROM sessions WHERE user_id=30; DELETE FROM users WHERE id=30')}
const stale=await staleDevice('stale-board',{base:0,op:'stale-op',board:{id:'stale-board',t:'Stale',msgs:[]}})
assert.equal(stale.status,401)
assert.equal(sql.prepare('SELECT COUNT(*) n FROM assist_boards WHERE uid=30').get().n,0)
assert.equal(sql.prepare('SELECT COUNT(*) n FROM assist_board_parts WHERE uid=30').get().n,0)
console.log('assist-board-sync: passed')
