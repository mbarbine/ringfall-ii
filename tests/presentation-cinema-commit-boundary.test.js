// tests/presentation-cinema-commit-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCinemaEvidence,beginCinemaEvidence,stageCinemaCue,stageAuthoredShot,commitCinemaEvidence} from '../src/cinema-evidence.js';

const frame={tick:120.25,poseTick:120.25,seed:17,venue:'dome',rules:39};
const cue={kind:'uppercut',focusY:.192,eyeY:.12,dolly:.075,trackX:0,trackZ:0,stable:false};
function stage(evidence=createCinemaEvidence()) {
  beginCinemaEvidence(evidence,frame,'Auto');
  stageCinemaCue(evidence,cue);
  stageAuthoredShot(evidence,'Hoist',0);
  return evidence;
}

function rejected(before,after,owner) {
  const e=stage();
  assert.equal(commitCinemaEvidence(e,0,1),true);
  stage(e);
  const historical={...e.visible};
  assert.equal(historical.current,false);
  assert.equal(commitCinemaEvidence(e,before,after,owner),false);
  assert.equal(e.pendingOpen,false);
  assert.deepEqual(e.visible,historical);
  assert.equal(commitCinemaEvidence(e,1,2),false,'a later pass cannot promote the rejected draw');
  stage(e);
  assert.equal(commitCinemaEvidence(e,1,2),true,'next staged draw recovers');
}

test('negative render counters never qualify a final pass',()=>{
  for(const [before,after] of [[-2,-1],[-1,0],[-1,1]])rejected(before,after);
});
test('unknown view owners cannot impersonate the tabletop delegate',()=>{
  for(const owner of ['typo','',null,false,{},'Arena'])rejected(1,2,owner);
});
test('every invalid counter case exercises a fresh staged draw',()=>{
  for(const [before,after] of [[7,7],[7,6],[null,8],[7,NaN],[7,Infinity],[7,8.5],[7,Number.MAX_SAFE_INTEGER+1]])rejected(before,after);
});
test('valid arena counters and cue values remain exact',()=>{
  const e=stage();
  assert.equal(commitCinemaEvidence(e,0,1),true);
  assert.deepEqual(e.visible,{current:true,...frame,angle:'Auto',owner:'arena',gate:null,called:true,applied:true,authoredName:'Hoist',authoredSlot:0,...cue,renderBefore:0,renderFrame:1});
  assert.equal(commitCinemaEvidence(e,1,2),false);
  stage(e);
  assert.equal(commitCinemaEvidence(e,Number.MAX_SAFE_INTEGER-1,Number.MAX_SAFE_INTEGER),true);
});
test('portrait and tabletop retain established delegate semantics',()=>{
  for(const owner of ['portrait','tabletop']){
    const e=stage();
    assert.equal(commitCinemaEvidence(e,7,9,owner),true);
    assert.deepEqual(e.visible,{current:true,...frame,angle:'Auto',owner,gate:owner==='portrait'?'portrait-camera':'tabletop',called:true,applied:false,authoredName:null,authoredSlot:null,kind:null,focusY:0,eyeY:0,dolly:0,trackX:0,trackZ:0,stable:false,renderBefore:7,renderFrame:9});
  }
});
