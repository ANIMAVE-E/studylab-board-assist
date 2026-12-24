// Copies the tutor's deploy script and code to public/lab-deploy/ so AWS CloudShell can fetch them from the site
// (/lab-deploy/ is open without login; neither file holds a secret).   node tutor-server/build-bundle.mjs
// npm test checks that the copies match these sources.
import { mkdirSync, copyFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '..', 'public', 'lab-deploy')
mkdirSync(out, { recursive: true })
copyFileSync(join(here, 'deploy.sh'), join(out, 'tutor-deploy.sh'))
copyFileSync(join(here, 'tutor.mjs'), join(out, 'tutor.mjs'))
console.log('tutor bundle written to public/lab-deploy/ (tutor-deploy.sh, tutor.mjs)')
