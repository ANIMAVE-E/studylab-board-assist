import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as server from './tutor.mjs';

const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../public/study/agentcore.js', import.meta.url), 'utf8'), context);
for (const api of [server, context.window.SL.agent]) {
  const s = api.cleanTeacherSession({topic:'DNS', phase:'waiting_answer', generation:4, turnId:'t1',
    pendingCheck:{id:'q1', question:'What does DNS do?'}});
  for (const q of ['रुको','बस करो','stop now']) assert.equal(api.classifyLearnerTurn(q,s),'stop');
  assert.equal(api.classifyLearnerTurn('stop after chapter 3',s),'answer');
  assert.equal(api.classifyLearnerTurn('Explain load balancers',s),'new-topic');
  assert.equal(api.classifyLearnerTurn('क्या DNS है?',s),'clarification');
  assert.equal(api.classifyLearnerTurn('Thanks',s),'message');
  assert.equal(api.beginTeacherTurn({...s,phase:'stopped'},'Thanks').blocked,true);
  assert.equal(api.applyCheckGrade(s,{outcome:'correct',checkId:'q0',evidence:'yes'}).advance,false);
  const uncertain=api.applyCheckGrade(s,'not-json',{answerId:'ans1'});
  assert.equal(uncertain.advance,false);
  assert.equal(api.applyCheckGrade(uncertain.session,{outcome:'correct',evidence:'DNS maps names to addresses'},{answerId:'ans1',checkId:'q1'}).advance,true);
  for(const text of ['Right now, I cannot tell if your answer is correct.', 'Correct me if I’m wrong, but your answer is unclear.'])
    assert.notEqual(api.parseCheckGrade(text).outcome,'correct');
  assert.equal(api.parseCheckGrade('Right. DNS resolves names.').outcome,'correct');
  for (const text of ["That's correct! The browser connects to the server.", "That’s correct!", "You're correct.", "Yes, that is correct.", "Your answer is right."])
    assert.equal(api.parseCheckGrade(text).outcome, 'correct');
  for (const text of ["That's not correct.", "You're not right."])
    assert.equal(api.parseCheckGrade(text).outcome, 'incorrect');
  for (const text of ["That's correct only if cached.", "Correct me if I'm wrong.", "Right now, I'm not sure."])
    assert.equal(api.parseCheckGrade(text).outcome, 'uncertain');
  const pending={id:'q2',question:'DNS क्या है?'};
  assert.equal(api.commitPendingCheck(s,pending,{ok:true,appliedIds:['unrelated']}).ok,false);
  const host={ok:true,observation:{elements:[{id:'real',text:pending.question}]}};
  assert.equal(api.commitPendingCheck(s,{...pending,visibleElementId:'wrong'},host).ok,false);
  assert.equal(api.commitPendingCheck(s,pending,host).session.pendingCheck.visibleElementId,'real');
  assert.equal(api.validateBoardDecision({kind:'reply',turnId:'t1',text:'hi',tool:'web'}).ok,false);
  assert.equal(api.validateBoardDecision({kind:'ask',turnId:'t1',text:'hi',question:'x'.repeat(1001)}).ok,false);
}
console.log('Teacher session hardening: server/browser parity passed.');

const { sanitiseBoardFields, pickEnv, assistFallbackPlan } = await import('../functions/api/tutor.js')
const session = server.cleanTeacherSession({ phase: 'running', topic: 'DNS', generation: 4,
  turnId: 'turn4', conceptIndex: 1, pendingCheck: { id: 'dns-check', question: 'What does DNS do?', visibleElementId:'actual-question' } })
const attempt = answer => ({ mode: 'assist', surface: 'board', question: answer,
  history: [{ role: 'user', text: answer }], teacherSession: session, turnId: 'turn4',
  checkGrade: { checkId: 'dns-check', answerId: 'attempt4', turnId: 'turn4', generation: 4, answer } })
const gradeTag = (outcome,evidence='The answer matches the Check.') => '\n[[grade]]'+JSON.stringify({outcome,evidence,answerQuote:'DNS resolves domain names to IP addresses',checkId:'dns-check',answerId:'attempt4',turnId:'turn4',generation:4})+'[[/grade]]'
const right = 'Right. The browser contacts the server.\nCheck: What comes back?'+gradeTag('correct')
const answer = attempt('DNS resolves domain names to IP addresses')
function unchanged(b, text = right) {
  const r = server.enforceReply(b, text, { final: true })
  assert.equal(r.grade, undefined)
  assert.equal(r.teacherSession.conceptIndex, 1)
  assert.equal(r.teacherSession.pendingCheck.id, 'dns-check')
  return r
}
for (const q of ['Thanks', 'Text only, please explain load balancer', 'stop', 'why?', 'Explain caching'])
  unchanged(attempt(q))
unchanged({ ...answer, checkGrade: undefined })
unchanged({ ...answer, question: 'Thanks' })
for (const patch of [{ generation: 2 }, { turnId: 'old' }, { checkId: 'other' }, { answer: 'other' }])
  unchanged(sanitiseBoardFields({ ...answer, checkGrade: { ...answer.checkGrade, ...patch } }))
unchanged({ ...answer, reads: ['web'] }, "Right. I'll check.\n[[web: DNS]]")
for (const instruction of ['highlight: missing', 'erase: ghost']) {
  const r = unchanged({ ...answer, agent: true },
    'Right.\n[[draw]]\n' + instruction + '\n[[/draw]]\n[[remember: DNS]]')
  assert.equal(r.toolResult.ok, false)
  assert.equal(r.decision, null)
  assert.deepEqual(r.memory, [])
}
const repaired = sanitiseBoardFields({ ...answer, mode: 'assist_data', question: 'Repair the diagram' })
assert.equal(server.enforceReply(repaired, right, { final: true }).grade.answerId, 'attempt4')
assert.equal(server.enforceReply(answer, right, { final: true }).teacherSession.conceptIndex, 2)
const alternative = server.enforceReply(answer, "That's correct! The browser contacts the server.\nCheck: What comes back?"+gradeTag("correct"), { final: true })
assert.equal(alternative.grade.outcome, 'correct')
assert.equal(alternative.grade.answerId, 'attempt4')
assert.equal(alternative.teacherSession.conceptIndex, 2)
unchanged({ ...answer, checkGrade: undefined }, "That's correct! The browser contacts the server.")
const env = { TUTOR_LLM_KEY: 'restricted', TUTOR_LLM_MODEL: 'private', TUTOR_LLM_URL: 'https://example.invalid',
  OPENAI_API_KEY: 'named' }
const rights = { direct: true, directKey: false, models: ['private'], admin: false }
const selected = pickEnv(env, rights, { model: 'private' })
assert.equal(selected.TUTOR_LLM_KEY, 'named')
assert.notEqual(selected.TUTOR_LLM_URL, env.TUTOR_LLM_URL)
assert.deepEqual(await assistFallbackPlan(env, env, selected, rights, answer, 42), [])

// Restricted direct Gemini credentials must never impersonate a public slot.
const { providerAvailability, rightsOf, resolveProviderPreference } = await import('../functions/api/tutor.js')
const restrictedGemini = { TUTOR_LLM_FORMAT: 'gemini', TUTOR_LLM_KEY: 'restricted-main', TUTOR_LLM_MODEL: 'gemini-test' }
const restrictedRights = await rightsOf(restrictedGemini, 42)
assert.equal(restrictedRights.directKey, false)
assert.equal(restrictedRights.direct, false)
assert.equal(providerAvailability(restrictedGemini, restrictedRights).find(x=>x.id==='gemini').available,false)
assert.equal(resolveProviderPreference(restrictedGemini, restrictedRights, {provider:'gemini'}).honoured,false)
assert.equal(pickEnv(restrictedGemini, restrictedRights, {}).TUTOR_LLM_KEY,'')
const namedGemini = {...restrictedGemini, GEMINI_API_KEY: ' named-public ' }
const namedRights = await rightsOf(namedGemini, 42)
assert.equal(pickEnv(namedGemini,namedRights,{}).TUTOR_LLM_KEY,'named-public')
assert.equal(resolveProviderPreference(namedGemini,namedRights,{provider:'gemini'}).env.TUTOR_LLM_KEY,'named-public')
assert.equal(resolveProviderPreference(restrictedGemini,{...restrictedRights,directKey:true,admin:true},{provider:'gemini'}).env.TUTOR_LLM_KEY,'restricted-main')

for (const api of [server, context.window.SL.agent]) {
  for (const reply of ['Right, but your answer is incorrect.', 'Correct. However, your response is wrong.', {outcome:'correct', evidence:'Your answer is not correct.'}])
    assert.equal(api.parseCheckGrade(reply).outcome,'uncertain')
  assert.equal(api.parseCheckGrade('Right. DNS resolves names.').outcome,'correct')
}
const incomplete = {text:right,finishReason:'length',complete:false,truncated:true}
const rejected = server.enforceReply(answer,right,{final:true,providerResult:incomplete})
assert.equal(rejected.rejected,true)
assert.equal(rejected.grade,undefined)
assert.equal(rejected.decision,null)
assert.deepEqual(rejected.memory,[])
let calls=0
const [failureStatus, failureBody] = await server.answer({...answer},async()=>{if(++calls===1)return incomplete;throw new Error('repair failed')})
assert.equal(failureStatus,502)
assert.equal(failureBody.grade,undefined)
assert.equal(failureBody.boardDecision,undefined)
assert.equal(failureBody.teacherSession,undefined)
const [repairStatus,repairBody] = await server.answer({...answer},async()=>++calls===3?incomplete:{text:right,finishReason:'stop',complete:true})
assert.equal(repairStatus,200)
assert.equal(repairBody.grade.outcome,'correct')
assert.equal(repairBody.providerResult.complete,true)
console.log('Provider permission, truncated response and contradictory grade regressions passed.')

// Model verdict must be bound, not inferred from prose; contradictory evidence never masters.
unchanged(answer,'Right. The browser contacts the server.')
unchanged(answer,'Right. '+gradeTag('correct').replace('dns-check','other-check'))
const contrad=server.enforceReply(answer,'Right, but your answer is incorrect.'+gradeTag('correct','Your answer is wrong.'),{final:true})
assert.equal(contrad.grade.outcome,'uncertain')
assert.equal(contrad.grade.advance,false)
const loopBody={...answer,teacherLoop:true,boardState:{revision:'r1',elements:[{id:'actual-question',type:'text',text:'Check: What does DNS do?'}],relations:[],question:{id:'dns-check',elementId:'actual-question',text:'What does DNS do?'}}}
assert.equal(server.gradeRequestOf({...loopBody,boardState:{...loopBody.boardState,elements:[]}}),null,'metadata without actual question cannot grant grade')
const tag=decision=>'[[decision]]'+JSON.stringify(decision)+'[[/decision]]'
const d={kind:'tool',turnId:'turn4',actions:[{actionId:'a1',expectedRevision:'r1',op:'add',payload:{id:'node',type:'rectangle',label:'Browser'}}]}
const decision=server.enforceReply(loopBody,tag(d),{final:true})
assert.equal(decision.toolResult.ok,true)
assert.equal(decision.decision.actions[0].payload.id,'node')
assert.equal(decision.grade,undefined)
const ask={kind:'ask',turnId:'turn4',question:'What comes back?',text:'HTTP response.'}
const terminal=server.enforceReply(loopBody,tag(ask)+gradeTag('correct'),{final:true})
assert.equal(terminal.grade.advance,true)
assert.equal(terminal.decision.question,'What comes back?')
const denied=server.enforceReply(loopBody,tag({...d,actions:[{actionId:'a2',expectedRevision:'r1',op:'erase',payload:{scope:'board'}}]}),{final:true})
assert.equal(denied.toolResult.ok,false)
assert.equal(denied.decision,null)
assert.equal(server.enforceReply(loopBody,tag(ask),{final:true}).toolResult.ok,false)
console.log('Bound model grade and strict decision loop regression passed.')
