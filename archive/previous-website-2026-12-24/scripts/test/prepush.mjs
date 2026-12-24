// Pre-push guardrail: run BEFORE pushing to develop, whoever/whatever you are.
//   node scripts/test/prepush.mjs [changed-file ...]
// Deploy (.github/workflows/deploy.yml) runs: npm ci -> npm test
// (scripts/test/check.mjs) -> vite build -> wrangler pages deploy.
// This script runs every check.mjs section that can run in the current tree,
// plus the two things check.mjs does NOT cover but that broke deploys/users
// before: cache-tag freshness for changed frontend files, and the AI evals.
// Sections that need the full generated content tree are reported as SKIPPED
// (never silently passed); in a full checkout nothing is skipped.
// Exit 1 if any check that ran failed. Quality rule: fix the code or update a
// stale test expectation with the intentional new contract — never delete or
// weaken a check to get green.
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, cpSync, writeFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const study = join(root, 'public', 'study')
const changed = process.argv.slice(2).map((f) => f.replace(/^\.\//, ''))
let failed = 0
const ok = (name, cond, detail = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`); if (!cond) failed++ }
const skip = (name, why) => console.log(`skip ${name} - ${why}`)
const run = (file, args = [], scriptArgs = []) => {
  try { return { good: true, out: execFileSync(process.execPath, [...args, join(root, file), ...scriptArgs], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000 }) } }
  catch (e) { return { good: false, out: (e.stdout || '') + (e.stderr || '') } }
}
const suite = (name, file, args = [], scriptArgs = []) => {
  if (!existsSync(join(root, file))) return skip(name, `${file} not in this tree`)
  const { good, out } = run(file, args, scriptArgs)
  ok(name, good, out.trim().split('\n').filter((l) => l.trim() && !/^Node\.js v/.test(l)).pop() || '')
  if (!good) console.log(out.trim().split('\n').slice(-30).join('\n'))
}

// 0. Full tree? Then the real gate is check.mjs itself — run it verbatim.
const fullTree = existsSync(join(study, 'content.js')) && existsSync(join(study, 'visuals'))
if (fullTree) {
  suite('npm test (scripts/test/check.mjs, all sections)', 'scripts/test/check.mjs')
} else {
  console.log('partial tree: content sections 2-4 of check.mjs need the full generated content; running everything else')
  skip('check.mjs sections 2-4 (content index/chunks/links/size)', 'generated content not in this tree — CI will run them; do not push content changes from a partial tree')

  // 1. changed + AI-surface scripts parse (check.mjs section 1, scoped)
  const parseTargets = [...new Set([
    ...changed.filter((f) => /\.(js|mjs)$/.test(f)),
    'public/study/assist.js', 'public/study/agentcore.js', 'functions/api/tutor.js', 'tutor-server/tutor.mjs',
  ])].filter((f) => existsSync(join(root, f)))
  const bad = parseTargets.filter((f) => { try { execFileSync(process.execPath, ['--check', join(root, f)], { stdio: 'pipe' }); return false } catch { return true } })
  ok('scripts parse', !bad.length, bad.join(', ') || `${parseTargets.length} files`)

  // 5. token-only CSS layers (check.mjs section 5)
  for (const f of ['calm.css', 'roles.css', 'lab.css', 'overview.css', 'runner.css', 'cards.css', 'hld-lab.css', 'sqllab.css', 'select.css']) {
    if (!existsSync(join(study, f))) { skip(`${f} uses tokens only`, 'not in this tree'); continue }
    const n = (readFileSync(join(study, f), 'utf8').replace(/url\("data:[^"]*"\)/g, '').match(/#[0-9a-fA-F]{3,8}\b/g) || []).length
    ok(`${f} uses tokens only`, n === 0, `${n} hex values`)
  }

  // 6. localStorage keys documented (check.mjs section 6, scoped to files present)
  const KNOWN = ['animaveUi', 'amoled', 'sqlSolve', 'aiAssist', 'aiFill', 'hldLab', 'routeStep', 'backend', 'backendSet', 'repo', 'labOpen', 'labxOpen', 'labFold', 'solve', 'ideLayout', 'ideTimer', 'ideLang', 'sheetOpen', 'done', 'conf', 'saved', 'last', 'cards', 'mode', 'role', 'lang', 'layout', 'collapsed', 'openGroups', 'qaFilter', 'theme', 'lab', 'labFilter', 'labSession', 'labSubs', 'labNotes', 'labLayout', 'motion', 'code', 'sqllab', 'labx', 'labxFilter', 'labxSession', 'labxSubs', 'labxNotes', 'labxLayout', 'routine', 'routineSteps', 'routineLang', 'routinePlan', 'owner', 'loginId', 'syncBase', 'notes', 'routineDone', 'routineSched', 'routinePicks', 'routineCheckins', 'routineReviews', 'routineQuiz', 'routineMocks', 'routineProject', 'routineTimer', 'jobs', 'routineUltra', 'telemetry', 'ultraIntake', 'ultraAdvice', 'ultraView', 'lessonTimer', 'lessonTimerRun', 'highlights', 'starred', 'editor', 'board', 'recovery']
  const jsFiles = existsSync(study) ? readdirSync(study).filter((f) => f.endsWith('.js') && !f.startsWith('content')) : []
  const used = new Set()
  for (const f of jsFiles) for (const m of readFileSync(join(study, f), 'utf8').matchAll(/studylab:([a-zA-Z]+)/g)) used.add(m[1])
  const unknown = [...used].filter((k) => !KNOWN.includes(k))
  ok('localStorage keys are documented', !unknown.length, unknown.length ? 'new keys: ' + unknown.join(', ') + ' (add to brain/ + check.mjs KNOWN + here)' : `${used.size} keys in ${jsFiles.length} files present`)

  // 7. dead CSS (check.mjs section 7)
  if (existsSync(join(root, 'scripts/test/css-dead.mjs'))) {
    const { good, out } = run('scripts/test/css-dead.mjs')
    const n = Number((/total (\d+)/.exec(out) || [0, -1])[1])
    ok('no dead CSS declarations', good && n === 0, n > 0 ? `${n} found, run: node scripts/test/css-dead.mjs --fix` : '')
  } else skip('no dead CSS declarations', 'css-dead.mjs not in this tree')

  // 9. bundle copies byte-identical (check.mjs section 9) — broke deploy 2026-12-22
  const same = (a, b) => existsSync(join(root, a)) && existsSync(join(root, b)) && readFileSync(join(root, a), 'utf8') === readFileSync(join(root, b), 'utf8')
  const pairs = [
    ['lab-server/labx-vm/runner.py', 'public/lab-deploy/labx-runner.py'],
    ['lab-server/labx-vm/install.sh', 'public/lab-deploy/labx-install.sh'],
    ['tutor-server/tutor.mjs', 'public/lab-deploy/tutor.mjs'],
    ['tutor-server/deploy.sh', 'public/lab-deploy/tutor-deploy.sh'],
  ]
  for (const [a, b] of pairs) {
    if (!existsSync(join(root, a)) || !existsSync(join(root, b))) { skip(`copy in sync: ${b}`, 'source or copy not in this tree'); continue }
    ok(`copy in sync: ${b}`, same(a, b), same(a, b) ? '' : `differs from ${a} — run the matching build-bundle.mjs`)
  }

  // 9-13. every backend suite check.mjs runs
  suite('AI tutor tests (tutor-server/test.mjs)', 'tutor-server/test.mjs')
  suite('board DSL tests (scripts/test/boarddsl.mjs)', 'scripts/test/boarddsl.mjs', ['--no-warnings'])
  // Regression (run #543): a partial tree has no package.json, so .js files
  // load as CJS here but as ESM in CI (repo package.json "type": "module").
  // Stage the board DSL suite under an explicit type:module package.json —
  // exactly CI's module context — so this class can never pass locally and
  // crash in CI again.
  if (existsSync(join(root, 'scripts/test/boarddsl.mjs')) && existsSync(join(study, 'boarddsl.js')) && existsSync(join(study, 'boardpage.js')) && existsSync(join(root, 'brain/KIRO-HARNESS.md'))) {
    const stage = mkdtempSync(join(tmpdir(), 'sl-prepush-esm-'))
    try {
      mkdirSync(join(stage, 'scripts/test'), { recursive: true })
      mkdirSync(join(stage, 'public/study'), { recursive: true })
      mkdirSync(join(stage, 'brain'), { recursive: true })
      writeFileSync(join(stage, 'package.json'), JSON.stringify({ name: 'study-lab', private: true, type: 'module' }))
      cpSync(join(root, 'scripts/test/boarddsl.mjs'), join(stage, 'scripts/test/boarddsl.mjs'))
      cpSync(join(study, 'boarddsl.js'), join(stage, 'public/study/boarddsl.js'))
      cpSync(join(study, 'boardpage.js'), join(stage, 'public/study/boardpage.js'))
      // N8 host harness loads the real agentcore beside boardpage
      if (existsSync(join(study, 'agentcore.js'))) cpSync(join(study, 'agentcore.js'), join(stage, 'public/study/agentcore.js'))
      if (existsSync(join(study, 'boardpage.css'))) cpSync(join(study, 'boardpage.css'), join(stage, 'public/study/boardpage.css'))
      cpSync(join(root, 'brain/KIRO-HARNESS.md'), join(stage, 'brain/KIRO-HARNESS.md'))
      let good = true, out = ''
      try { out = execFileSync(process.execPath, ['--no-warnings', join(stage, 'scripts/test/boarddsl.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }
      catch (e) { good = false; out = (e.stdout || '') + (e.stderr || '') }
      ok('board DSL tests under CI module context (type:module)', good && /boarddsl tests: \d+ passed, 0 failed/.test(out),
        out.trim().split('\n').filter((l) => l.trim() && !/^Node\.js v/.test(l)).pop() || '')
      if (!good) console.log(out.trim().split('\n').slice(-30).join('\n'))
    } finally { rmSync(stage, { recursive: true, force: true }) }
  } else skip('board DSL tests under CI module context (type:module)', 'boarddsl files not in this tree')
  suite('AI trial tests (scripts/test/try.mjs)', 'scripts/test/try.mjs', ['--no-warnings'])
  suite('Animave machine tests (scripts/test/animave-vm.mjs)', 'scripts/test/animave-vm.mjs', ['--no-warnings'])
  suite('agentcore.mjs', 'scripts/test/agentcore.mjs', ['--no-warnings'])
  suite('animave.mjs', 'scripts/test/animave.mjs', ['--no-warnings'])
  suite('access control tests (scripts/test/access.mjs)', 'scripts/test/access.mjs', ['--no-warnings'])
  suite('AI workspace tests (scripts/test/files.mjs)', 'scripts/test/files.mjs', ['--no-warnings'])
  suite('LabX VM tests (scripts/test/vm.mjs)', 'scripts/test/vm.mjs', ['--no-warnings'])
  suite('LabX on the VM tests (scripts/test/labx-vm.mjs)', 'scripts/test/labx-vm.mjs', ['--no-warnings']) // 'setup failed' x9 locally = restrictive shell umask; re-run with umask 022
  suite('Netlify proxy tests (scripts/test/netlify-proxy.mjs)', 'scripts/test/netlify-proxy.mjs', ['--no-warnings'])
}

// N9 quality gate (also check.mjs section 14, so CI requires them via
// npm test without a workflow-file change): AI evals, pack-evals
// --strict (oracle can never pass as the production router),
// cross-surface matrix, deterministic mocked-model browser E2E.
suite('AI evals (tutor-server/eval-assist.mjs)', 'tutor-server/eval-assist.mjs')
suite('pack evals (tutor-server/pack-evals.mjs --strict)', 'tutor-server/pack-evals.mjs', [], ['--strict'])
suite('cross-surface matrix (scripts/test/cross-surface.mjs)', 'scripts/test/cross-surface.mjs', ['--no-warnings'])
suite('teacher hardening server/browser parity', 'tutor-server/teacher-hardening-regression.test.mjs', ['--no-warnings'])
suite('mocked browser E2E (scripts/test/browser-e2e.mjs)', 'scripts/test/browser-e2e.mjs', ['--no-warnings'])
suite('account board sync fixture', 'scripts/test/assist-board-sync.mjs', ['--no-warnings'])
suite('model-in-place native teacher fixture', 'scripts/test/assist-model-role.mjs', ['--no-warnings'])
suite('model-in-place complex load balancer fixture', 'scripts/test/assist-model-role.mjs', ['--no-warnings'], ['--complex'])
suite('model-in-place validated text route', 'scripts/test/assist-model-role.mjs', ['--no-warnings'], ['--complex', '--text'])
suite('model-in-place rejects incorrect relation acknowledgement', 'scripts/test/assist-model-role.mjs', ['--no-warnings'], ['--tamper'])
suite('model-in-place retries without duplicate calls', 'scripts/test/assist-model-role.mjs', ['--no-warnings'], ['--retry'])

// Cache tags: check.mjs does not verify them; a stale ?v= tag ships old code
// to users. For every changed frontend file, its tag in index.html must be
// sha256(file)[:10]. (Unchanged files are not re-judged here.)
const indexHtml = join(study, 'index.html')
if (existsSync(indexHtml)) {
  const html = readFileSync(indexHtml, 'utf8')
  const targets = changed.filter((f) => f.startsWith('public/study/') && /\.(js|css)$/.test(f))
  if (!targets.length) skip('cache tags for changed frontend files', 'no changed public/study js/css passed as arguments — pass your changed files!')
  for (const f of targets) {
    const base = f.split('/').pop()
    const m = new RegExp(base.replace('.', '\\.') + '\\?v=([0-9a-f]+)').exec(html)
    if (!m) { ok(`cache tag ${base}`, false, 'no ?v= tag in index.html'); continue }
    const want = createHash('sha256').update(readFileSync(join(root, f))).digest('hex').slice(0, 10)
    ok(`cache tag ${base}`, m[1] === want, m[1] === want ? m[1] : `tag ${m[1]} != sha256[:10] ${want} — update index.html`)
  }
} else skip('cache tags', 'public/study/index.html not in this tree')

console.log(failed ? `\nPREPUSH FAILED: ${failed} check(s) — do not push; fix root cause, never weaken a check` : '\nprepush passed — safe to push (CI still runs full check.mjs + build)')
process.exit(failed ? 1 : 0)
