import assert from 'node:assert'; import {diagnose,BASELINE_FAIL} from '../self-heal.mjs';
assert.equal(diagnose('id already exists')[0].kind,'duplicate-id');
assert.equal(diagnose('Learner modified board')[0].kind,'concurrent-edit');
assert.ok(BASELINE_FAIL.length>=1); console.log('self-heal ok');
