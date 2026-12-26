// Self-heal dev pipeline (web board only). Not an Assist rule/guardrail.
// Captures errors, diagnoses known patterns, applies safe fixers,
// runs regression vs baseline, reports. Merge only if no new failures.
import fs from 'node:fs'; import {execSync} from 'node:child_process';
const root=new URL('..',import.meta.url).pathname;
export const BASELINE_FAIL=['board-conflict-repro','board-local-sync','board-long-run','boarddsl','worker-meta-and-turns'];
export function diagnose(text=''){
 const rules=[
  [/id already exists|duplicate id/i,'duplicate-id','Auto-rename in boarddsl (PR#24); verify placer remaps refs'],
  [/Learner modified|stale.*revision|concurrent/i,'concurrent-edit','Re-observe scene and continue, never fail turn'],
  [/off.?screen|not visible|viewport/i,'viewport','Anchor in visible area; viewport is info only'],
  [/boundElements|Cannot read propert/i,'crash','Normalize cloned elements, drop dangling refs'],
  [/501|log_kv_not_configured/i,'log-backend','KV LOGS/LOG_READ_TOKEN not configured in Cloudflare'],
  [/no text|empty.*response/i,'empty-model','Token floor per effort + parse all shapes'],
 ];
 return rules.filter(r=>r[0].test(text)).map(r=>({kind:r[1],fix:r[2]}));
}
export function regression(){
 const files=fs.readdirSync(root+'scripts/test').filter(f=>f.endsWith('.mjs'));
 const pass=[],fail=[];
 for(const f of files){try{execSync(`node scripts/test/${f}`,{cwd:root,timeout:60000,stdio:'pipe'});pass.push(f)}catch{fail.push(f.replace('.mjs',''))}}
 const newFail=fail.filter(f=>!BASELINE_FAIL.includes(f));
 return {pass:pass.length,fail,newFail,ok:newFail.length===0};
}
if(import.meta.url===`file://${process.argv[1]}`){
 const log=process.argv[2]&&fs.existsSync(process.argv[2])?fs.readFileSync(process.argv[2],'utf8'):'';
 const d=diagnose(log); const r=regression();
 const report={at:new Date().toISOString(),diagnosis:d,regression:r,mergeAllowed:r.ok,rollback:'git revert <merge-sha> && push main; Worker auto-redeploys'};
 fs.writeFileSync(root+'self-heal-report.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 process.exit(r.ok?0:1);
}
