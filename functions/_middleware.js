// Everything on the site needs a login (Study Lab pages, content files, the lab and code APIs). Open without a login:
// the public home page (/), the Explore demo (/explore/), the careers page (/careers/) and the Animave AI trial (/try/ and
// /api/try) with their files in /home/, the login page and the files it loads, the login API, and /lab-deploy/ (the lab server bundle fetched by curl in AWS).
// Not logged in: page requests go to the login page, other requests get 401.
// Access (lib/access.js, set by the admin): the site cookie carries what this user may not open, signed with it. Lesson text
// of a turned-off learning path, the data and APIs of a turned-off tool, and everything after the user's last access day
// answer 403 here, without a database lookup. context.data.access holds it for the functions behind.
import { checkGate } from '../lib/gate.js'
import { unpackAccess, blockedBy } from '../lib/access.js'
import { fromNetlify } from '../lib/netlify.js'

const OPEN = [
  /^\/(?:index\.html)?$/, // the public NeoTech home page (index.html) and its files in /home/
  /^\/(?:careers|explore|try)\/?(?:index\.html)?$/, // the public careers page, the Explore demo and the Animave AI trial
  /^\/home\/(?:home\.css|home\.js|try\.css|try\.js)$/,
  /^\/api\/try$/, // the trial's own API (functions/api/try.js): its own limits per visitor, IP and day, no site data
  /^\/(?:public\/)?study\/login(?:\.html)?$/,
  /^\/public\/study\/(?:theme\.js|tokens\.css|toast\.css|login\.css|toast\.js|sync\.js|login\.js)$/,
  /^\/study\/(?:theme\.js|tokens\.css|toast\.css|login\.css|toast\.js|sync\.js|login\.js)$/,
  /^\/api\/auth\/(?:login|me|logout|password)$/, // password: a new user sets theirs before getting the site cookie
  /^\/lab-deploy\//,
  /^\/favicon\.ico$/,
]
const deny = (msg, extra) => new Response(JSON.stringify(Object.assign({ error: msg }, extra || {})), { status: 403, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export async function onRequest({ request, env, next, data }) {
  // Standalone board-assist deployment with no database/auth configured yet:
  // serve the board like the GitHub Pages preview instead of redirecting to a
  // login that cannot work. Binding D1 (DB) or setting AUTH_SECRET turns the
  // full login gate below back on. API routes still check auth themselves.
  if (!env.DB && !env.AUTH_SECRET) return next()
  // the Netlify copy proxies here, signed (lib/netlify.js): then it is this site's own request
  const nf = await fromNetlify(request, env)
  if (nf && nf.bad) return deny('Netlify proxy: ' + nf.bad)
  if (nf) { request = nf.request; if (data) data.netlify = true } // functions keep slow answers under Netlify's 26 s
  const url = new URL(request.url)
  if (OPEN.some((r) => r.test(url.pathname))) return nf ? next(request) : next()
  const gate = await checkGate(env, request.headers.get('Cookie'))
  if (gate) {
    const acc = unpackAccess(gate.acc)
    if (!acc) return deny('Please log in again.')
    if (acc.u && Date.now() / 1000 > acc.u && !/^\/api\/auth\//.test(url.pathname)) { // access ended: only the account API answers (it logs out)
      const page = request.method === 'GET' && (request.headers.get('Accept') || '').includes('text/html')
      if (page) return new Response(null, { status: 302, headers: { Location: '/public/study/login.html?ended=1', 'Cache-Control': 'no-store' } })
      return deny('Your access has ended.', { access: 'ended' })
    }
    const b = blockedBy(url.pathname, acc)
    if (b) return deny(b.kind === 'tool' ? 'This tool is turned off for your account.' : 'This course is turned off for your account.', { access: 'off', kind: b.kind, key: b.key })
    if (data) data.access = { uid: gate.uid, ...acc }
    const res = nf ? await next(request) : await next()
    // logged-in content must not be stored by shared caches
    const out = new Response(res.body, res)
    if (!/\/lab-deploy\//.test(url.pathname)) out.headers.set('Cache-Control', 'private, ' + (out.headers.get('Cache-Control') || 'no-cache').replace(/\bpublic,?\s*/g, ''))
    return out
  }
  const page = request.method === 'GET' && (request.headers.get('Accept') || '').includes('text/html')
  if (page) return new Response(null, { status: 302, headers: { Location: '/public/study/login.html', 'Cache-Control': 'no-store' } })
  return new Response(JSON.stringify({ error: 'Please log in.' }), { status: 401, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}
