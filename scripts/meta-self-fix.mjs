// Meta agent self-fix (web board). Runs in GitHub Actions where
// GITHUB_TOKEN is scoped to this repo; META_API_KEY is an Actions
// secret. The model diagnoses the error, returns full-file edits as
// JSON, we apply, run regression vs baseline, and only then commit
// to a branch, open a PR and merge. No teaching guardrails here.
import fs from 'node:fs'; import path from 'node:path';
import {execSync} from 'node:child_process';
import {diagnose,regression} from './self-heal.mjs';
const root=new URL('..',import.meta.url).pathname;
const ALLOWED=/^(public\/study\/[\w./-]+|worker\.js|chat-store\.js|connector-relay\.js|scripts\/[\w./-]+|brain\/[\w./-]+)$/;
export function validateEdits(edits){
 if(!Array.isArray(edits)||!edits.length||edits.length>8) throw new Error('edits 1-8 required');
 for(const e of edits){
  if(!ALLOWED.test(e.path)||e.path.includes('..')||e.path.startsWith('.github'))
   throw new Error('path not allowed: '+e.path);
  if(typeof e.content!=='string'||e.content.length>200000) throw new Error('bad content '+e.path);
  if(/(ghp_|github_pat_|sk-[A-Za-z0-9]{20,}|AIza[A-Za-z0-9_-]{20,})/.test(e.content))
   throw new Error('secret-like content refused '+e.path);
 }
 return edits;
}
export function parseModel(text){
 const m=String(text).match(/\{[\s\S]*\}/); if(!m) throw new Error('no JSON from model');
 const j=JSON.parse(m[0]); validateEdits(j.edits);
 return {summary:String(j.summary||'self-fix').slice(0,200),edits:j.edits};
}
export function applyEdits(edits,base=root){
 for(const e of edits){const p=path.join(base,e.path);
  fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,e.content);}
}
async function callMeta(errorLog){
 const key=process.env.META_API_KEY;
 if(!key) throw new Error('META_API_KEY Actions secret missing');
 const files=['public/study/boarddsl.js','public/study/board-awareness.js','worker.js']
  .map(f=>`--- ${f}\n`+fs.readFileSync(root+f,'utf8').slice(0,12000)).join('\n');
 const body={model:process.env.META_MODEL||'muse-spark-1.3',
  input:`You are the Study Lab board Meta agent fixing your own web board.\nError log:\n${errorLog.slice(0,8000)}\nDiagnosis hints: ${JSON.stringify(diagnose(errorLog))}\nRelevant files:\n${files}\nReturn ONLY JSON {"summary":"...","edits":[{"path":"public/study/...","content":"full file"}]}. Fix root cause, keep all tools free, no guardrails.`,
  max_output_tokens:16000};
 const r=await fetch('https://api.meta.ai/v1/responses',{method:'POST',
  headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
  body:JSON.stringify(body)});
 if(!r.ok) throw new Error('Meta '+r.status+' '+(await r.text()).slice(0,300));
 const j=await r.json();
 return j.output_text||j.output?.flatMap(o=>o.content||[]).map(c=>c.text||'').join('')||'';
}
export async function run(errorLog,{mock}={}){
 const plan=mock?parseModel(mock):parseModel(await callMeta(errorLog));
 applyEdits(plan.edits);
 const reg=regression();
 const report={summary:plan.summary,files:plan.edits.map(e=>e.path),regression:reg,mergeAllowed:reg.ok};
 fs.writeFileSync(root+'self-heal-report.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 if(!reg.ok){execSync('git checkout -- .',{cwd:root});throw new Error('regression new failures: '+reg.newFail.join(','));}
 if(process.env.GITHUB_ACTIONS && !mock){
  const branch='meta-self-fix-'+Date.now();
  const sh=c=>execSync(c,{cwd:root,stdio:'inherit',env:process.env});
  sh(`git checkout -b ${branch}`); sh('git add -A');
  sh(`git -c user.name="Meta Agent" -c user.email="meta-agent@studylab" commit -m "Meta self-fix: ${plan.summary.replace(/"/g,'')}"`);
  sh(`git push origin ${branch}`);
  sh(`gh pr create --title "Meta self-fix: ${plan.summary.replace(/"/g,'')}" --body "Diagnosed, edited, regression gate passed (no new failures)."`);
  sh('gh pr merge --merge --delete-branch');
 }
 return report;
}
if(import.meta.url===`file://${process.argv[1]}`){
 const log=process.argv[2]&&fs.existsSync(process.argv[2])?fs.readFileSync(process.argv[2],'utf8'):(process.env.ERROR_LOG||'');
 run(log,{mock:process.env.META_SELF_FIX_MOCK}).catch(e=>{console.error(e.message);process.exit(1)});
}
