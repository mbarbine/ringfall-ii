import test from 'node:test';
import assert from 'node:assert/strict';
import {checkObservation,nativeJob,standingIssues} from '../tools/renaissance/standing-receipts.mjs';
import {studyFor} from '../tools/renaissance/standing-play-job.mjs';
import {planPlay} from '../tools/renaissance/standing-play-plan.mjs';

const source={revision:'a'.repeat(40),committedAt:'2026-01-01T00:00:00.000Z'};
const now='2026-01-02T00:00:00.000Z';

test('a digest, matching date or matching source alone cannot admit a study',()=>{
  const plan=planPlay();
  const job=studyFor({...source,plan,scope:plan.scope,seeds:plan.seeds});
  assert.deepEqual(nativeJob(job,source),{scope:'smoke',seeds:0});
  for(const change of [{revision:'b'.repeat(40)},{kind:'standing-play-summary'},{node:'v0.0.0'},
    {book:'optional'},{arithmetic:'trial'},{scope:'book'},{rules:38},{schema:2},{hz:30},{graphics:'cinema'}])
    assert.throws(()=>nativeJob({...job,...change},source),/native/);
  for(const observedAt of [now,source.committedAt])checkObservation({observedAt},source,now);
  for(const observedAt of [null,undefined,'yesterday','2025-12-31T23:59:59.999Z','2026-01-02T00:00:00.001Z',
    '2026-01-02T00:00:00Z'])assert.throws(()=>checkObservation({observedAt},source,now),/stale/);
});

// Decision-table tests only. These objects are never passed to a receipt
// writer or represented as observations.
const state='b'.repeat(64);
function examples(){
  return [0,1].map(seat=>{
    const move='headbutt',key=move+'-'+seat;
    const card={host:'harness',move,seat,key,tick:2};
    const row={seat,key,move,status:'observed',prefix:true,rows:[false,true].map(guard=>({
      move,tick:2,seat,guard,outcome:guard?'block':'hit',status:'observed',issues:[],
      crossEngine:{status:'identical',node:state,browser:state}}))};
    const refusal={status:'observed',key,start:2,refused:true,same:true,settled:true,control:state,observed:state};
    return {card,row,refusal};
  });
}
test('four starts, full state equality and both refusal controls are mandatory',()=>{
  const issues=rows=>standingIssues('headbutt',rows);
  assert.deepEqual(issues(examples()),[]);
  assert.deepEqual(issues(examples().slice(1)),['missing-seat']);
  assert.deepEqual(issues([...examples(),examples()[0]]),['missing-seat']);
  for(const alter of [
    r=>r.row.prefix=false,r=>r.row.rows.pop(),r=>r.row.rows[0].issues.push('press'),
    r=>r.row.rows[1].guard=false,r=>r.row.rows[1].outcome='hit',r=>r.row.rows[0].tick++,
    r=>r.row.rows[0].crossEngine.status='held',r=>r.row.rows[1].crossEngine.node='c'.repeat(64),
    r=>r.refusal.status='held',r=>r.refusal.control='c'.repeat(64),r=>r.refusal.key='headbutt-0',
    r=>r.refusal.refused=false,r=>r.refusal.same=false,r=>r.refusal.settled=false]){
    const rows=examples();
    alter(rows[1]);
    assert.ok(issues(rows).length);
  }
  const rows=examples();
  rows[0].card.book='alternate';
  assert.throws(()=>issues(rows),/mixed/);
  assert.throws(()=>standingIssues('unlisted',[]),/mixed/);
});
