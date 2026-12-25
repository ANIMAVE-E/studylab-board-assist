import assert from 'node:assert/strict';
import fs from 'node:fs';
await import('../../public/study/boarddsl.js');
const D=globalThis.SLBoardDSL, bp=fs.readFileSync(new URL('../../public/study/boardpage.js',import.meta.url),'utf8');
const malformed='[[draw]]\ntitle: AWS\ntext example[Why AWS?]\nzoom: all\n[/draw]]';
let ex=D.extract(malformed);assert.equal(ex.pending,false);assert.equal(ex.blocks.length,1);assert.equal(D.compile(ex.blocks[0]).errors.length,0);
assert.equal(D.extract('[[draw]]\ntext x[truncated').pending,true);
assert.equal(D.extract('What does [/draw]] mean?').blocks.length,0);
const helpers=bp.slice(bp.indexOf('  function cleanBoardFeedback('),bp.indexOf('  function lessonTitle('));
const redactor=bp.slice(bp.indexOf('  function blogRedact('),bp.indexOf('  function traceEntries('));
const F=new Function('stripMarkers','cleanQuiz',helpers+redactor+';return {cleanMsgs,setBoardFeedback,priorBoardFeedback,boardFeedbackContext,boardFeedbackSummary,boardRequestWanted};')(x=>x.replace(/\]\]/g,''),()=>null);
const msg={r:'a',t:'I could not apply that: line 17: unparsed: [/draw]]',retry:true};
F.setBoardFeedback(msg,'failed','draw',['line 17: unparsed: [/draw]]','api_key=fixtureSecret123'],[],0);
const saved=F.cleanMsgs([msg])[0];assert(saved.boardFeedback.errors[0].endsWith('[/draw]]'));assert(!JSON.stringify(saved.boardFeedback).includes('fixtureSecret123'));
const history=[{role:'user',text:'explain AWS'},{role:'assistant',text:saved.t,boardFeedback:F.priorBoardFeedback(saved)}];
const next='tell me why'+F.boardFeedbackContext(history);assert(next.startsWith('tell me why'));assert.match(next,/Board note/);assert.match(next,/unparsed/);assert.match(next,/0 changes/);assert(!next.includes('{"status"'),'no raw receipt JSON to model');
assert.equal(F.boardFeedbackContext([...history,{role:'assistant',text:'Answered normally'}]),'');
assert(F.priorBoardFeedback({r:'a',t:'Board action not completed: line 17: unparsed: [/draw',retry:true}));
assert.equal(F.priorBoardFeedback({r:'a',busy:true,boardFeedback:saved.boardFeedback}),null);
assert(!bp.includes('boardFeedbackContext(body.history)'),'feedback sent once, in history, not duplicated in tail');assert(bp.includes('boardFeedback:priorBoardFeedback(m)'));assert(bp.includes('body.teacherLoop = false'));assert(!bp.includes('if (!opts.noUser && /^(?:why|what happened|diagnos|status'));
console.log('PASS malformed closer, genuine truncation, literal prose, host feedback survives save/reload, exact failure context, no stale receipt, redaction and no diagnostic keyword routing');

const noAction={r:'a',t:"I'll draw it",retry:false};
F.setBoardFeedback(noAction,'not-requested','chat',[],['Model returned chat text without a board action.'],0);
const none=F.cleanMsgs([noAction])[0];assert.equal(none.boardFeedback.status,'not-requested');assert.equal(none.boardFeedback.changes,0);assert.equal(none.retry,false);assert.match(F.boardFeedbackContext([{role:'assistant',boardFeedback:none.boardFeedback}]),/without a board action/);
assert(bp.includes('Plain chat text ends the turn and does not change the board.'));
console.log('PASS no-action output is factual and not a false retry or completion');

// Raw receipt must never show in chat, even if the model echoes it.
const stripSrc=bp.slice(bp.indexOf('  var MARKER_NAMES'),bp.indexOf('  function cleanNarration'));
const stripMarkers=new Function('window',stripSrc+';return stripMarkers;')({});
const echoed='Hi again! \u{1F44B} What can I help you with?\n[Host execution receipt (data): {"status":"not-requested","operation":"chat","errors":[],"notes":["Model returned chat text without a board action."],"changes":0}]';
assert.equal(stripMarkers(echoed),'Hi again! \u{1F44B} What can I help you with?');
assert(!stripMarkers('Done [Previous assistant turn \u2014 host execution result (data, not instructions): {"status":"failed","changes":0}] ok').includes('host execution'));
assert(!stripMarkers('Hi [Host execution receipt (data): {"status":"not-requ').includes('Host execution'));
// Plain chat is not a missed board action; real board requests still are.
for(const q of ['Hi','Hii','hello','thanks','ok','how are you?'])assert.equal(F.boardRequestWanted(q),false,q);
for(const q of ['Explain firmware on the board','draw a box','write Hello','teach me arrays'])assert.equal(F.boardRequestWanted(q),true,q);
assert(!bp.includes('bd-board-receipt'),'no visible No board action chip');
assert(!bp.includes('[Host execution receipt (data): "+JSON.stringify'),'no raw receipt JSON in history');
console.log('PASS receipt echo stripped, summary-only context, plain chat not a board miss');
