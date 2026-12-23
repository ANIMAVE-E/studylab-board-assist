// AI Assist's pointer in a real browser: it finds its target after the page redraws, after the numbers change (Replay),
// by the words the AI gave, inside a closed section, and says what it could not find; the arrow follows a scroll.
// Run with PLAYWRIGHT_MODULE pointing to an installed Playwright ES module (like animave-browser.mjs).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = (name) => readFileSync(new URL('../../public/study/' + name, import.meta.url), 'utf8')
const PAGE = '<main><h1>Settings</h1><section><h2>Profile</h2><label>Name <input name="nm"></label>' +
  '<button type="button" onclick="window.hit=(window.hit||[]).concat(\'Save\')">Save changes</button>' +
  '<button type="button" onclick="window.hit=(window.hit||[]).concat(\'Cancel\')">Cancel</button></section>' +
  '<details><summary>More options</summary><button type="button" onclick="window.hit=(window.hit||[]).concat(\'Reset\')">Reset everything</button></details>' +
  '<div style="height:1600px"></div><button type="button" id="far">Far button</button><div style="height:1600px"></div></main>'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] })
let passed = 0
const ok = (name) => { passed++; console.log('ok', name) }
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (r) => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><html data-theme="light"><body>' + PAGE + '</body></html>' }) : r.fulfill({ status: 404, body: '' }))
  await page.goto('https://site.test/')
  await page.addStyleTag({ content: src('tokens.css') + src('assist.css') })
  await page.evaluate(() => { window.SL = { LS: { get: (k, d) => d, set() {} }, ico: () => '', account: { me: () => ({ isAdmin: true }), isAdmin: () => true }, esc: (s) => String(s) } })
  for (const name of ['agentcore.js', 'assistlib.js', 'assist.js']) await page.addScriptTag({ content: src(name) })
  const run = (reply, redraw) => page.evaluate(([reply, redraw, html]) => {
    window.hit = []
    document.body.innerHTML = html; window.scrollTo(0, 0) // every case starts from the same page
    SL.assist._controls()
    const parsed = SL.assist._parse(reply)
    if (redraw === 'same') document.body.innerHTML = html // the page draws itself again: new elements, same look
    if (redraw === 'shift') { document.body.innerHTML = html; document.querySelector('section').insertAdjacentHTML('afterbegin', '<button type="button">New first button</button>'); SL.assist._controls() }
    return SL.assist._acts(parsed.acts).then((sum) => ({ sum, hit: window.hit }))
  }, [reply, redraw, PAGE])
  const actions = (steps) => 'Here.\n```actions\n' + JSON.stringify(steps) + '\n```'

  const list = await page.evaluate(() => SL.assist._controls())
  assert.match(list, /#4 button "Save changes"/)
  assert.match(list, /#7 button "Reset everything" \(inside the closed "More options"\)/)
  ok('the controls list numbers them and says which sit in a closed section')

  let r = await run(actions([{ do: 'click', ref: 5 }]), 'same')
  assert.deepEqual(r.hit, ['Cancel'], JSON.stringify(r))
  ok('a button with no id or name is found again after the page redraws')

  r = await run(actions([{ do: 'click', ref: 5 }]), 'shift')
  assert.deepEqual(r.hit, ['Cancel'], JSON.stringify(r))
  ok('when the numbers change (Replay), the saved words win over the old number')

  r = await run(actions([{ do: 'click', label: 'reset everything' }]))
  assert.deepEqual(r.hit, ['Reset'])
  assert.equal(await page.evaluate(() => document.querySelector('details').open), true)
  ok('a step with "label" finds it by its words and opens the closed section first')

  r = await run(actions([{ do: 'click', ref: 99 }, { do: 'click', ref: 4 }]))
  assert.deepEqual(r.hit, ['Save'])
  assert.match(r.sum, /1 not found/)
  ok('a number that does not exist is reported, and the other steps still run')

  const moved = await page.evaluate(async () => {
    SL.assist._controls()
    const far = SL.assist._parse('```actions\n[{"do":"point","label":"Far button"}]\n```').acts
    const done = SL.assist._acts(far)
    for (let i = 0; i < 60 && !document.querySelector('.as-glow'); i++) await new Promise((res) => setTimeout(res, 20))
    const cur = document.querySelector('.as-cur'), before = parseFloat(cur.style.top)
    const target = document.getElementById('far').getBoundingClientRect()
    window.scrollBy(0, 120)
    await new Promise((res) => setTimeout(res, 50))
    const after = parseFloat(cur.style.top)
    await done
    return { glow: true, near: Math.abs(before - (target.top + Math.min(target.height / 2, 18))) < 3, followed: Math.round(before - after) }
  })
  assert.ok(moved.near, JSON.stringify(moved))
  assert.equal(moved.followed, 120, JSON.stringify(moved))
  ok('the arrow lands on the target and follows it when the page scrolls')

  const long = await page.evaluate(() => {
    document.querySelector('main').insertAdjacentHTML('beforeend', Array.from({ length: 139 }, (_, i) => '<button type="button">A long button label number ' + i + ' with some extra words to fill the line</button>').join(''))
    return SL.assist._controls()
  })
  assert.ok(long.length <= 7000, String(long.length))
  assert.match(long, /\n\(\d+ more controls not listed: scroll to them, then \[\[look\]\] again\)$/)
  assert.ok(long.split('\n').slice(0, -1).every((l) => /^#\d+ \w+ "[^"]*"/.test(l)), 'no line cut in half')
  ok('a long list is cut at whole lines and says how many were left out')

  assert.deepEqual(errors, [])
  ok('no page errors')
} finally {
  await browser.close()
}
console.log('AI Assist pointer checks: all ' + passed + ' passed')
