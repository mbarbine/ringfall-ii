// tests/presentation-cinema-evidence-lifecycle.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCinemaEvidence,clearCinemaEvidence,invalidateCinemaEvidence,beginCinemaEvidence,stageCinemaCue,stageAuthoredShot,commitCinemaEvidence} from '../src/cinema-evidence.js';

const frame=tick=>({tick,poseTick:tick,seed:17,venue:'dome',rules:39});
const cue={kind:'uppercut',focusY:.192,eyeY:.12,dolly:.075,trackX:0,trackZ:0,stable:false};
function stage(evidence,tick=120){
  beginCinemaEvidence(evidence,frame(tick),'Auto');
  stageCinemaCue(evidence,cue);
}

test('a render counter advance without a begun draw is not camera evidence',()=>{
  const e=createCinemaEvidence();
  assert.equal(commitCinemaEvidence(e,7,8),false);
  assert.equal(e.presented,false);
  assert.equal(e.visible.current,false);
});

test('a completed draw cannot be published again by another render pass',()=>{
  const e=createCinemaEvidence();stage(e);
  assert.equal(commitCinemaEvidence(e,7,8),true);
  const previous={...e.visible};
  assert.equal(commitCinemaEvidence(e,8,9),false);
  assert.deepEqual(e.visible,previous);
});

test('a new draw invalidation retires an unfinished earlier cue',()=>{
  const e=createCinemaEvidence();stage(e,120);commitCinemaEvidence(e,7,8);
  stage(e,121);invalidateCinemaEvidence(e);
  const previous={...e.visible};
  assert.equal(commitCinemaEvidence(e,8,9),false);
  assert.deepEqual(e.visible,previous);
  assert.equal(e.visible.current,false);
});

test('clearing a card prevents an unstaged draw from resurrecting evidence',()=>{
  const e=createCinemaEvidence();stage(e);commitCinemaEvidence(e,7,8);
  clearCinemaEvidence(e);
  assert.equal(commitCinemaEvidence(e,8,9),false);
  assert.equal(e.presented,false);
  assert.equal(e.visible.tick,null);
});

test('an empty final presentation cannot be promoted by a later counter advance',()=>{
  const e=createCinemaEvidence();stage(e);
  assert.equal(commitCinemaEvidence(e,7,7),false);
  assert.equal(commitCinemaEvidence(e,7,8),false);
  assert.equal(e.presented,false);
});

test('cue and authored shot staging outside a draw cannot mutate pending evidence',()=>{
  const e=createCinemaEvidence(),previous={...e.pending};
  stageCinemaCue(e,cue);stageAuthoredShot(e,'Hoist',0);
  assert.deepEqual(e.pending,previous);
});

test('each real draw publishes the original cue and counters, including zero tick',()=>{
  const e=createCinemaEvidence(),pending=e.pending,visible=e.visible;
  for(const [i,tick] of [0,121,121].entries()){
    stage(e,tick);stageAuthoredShot(e,'Hoist',0);
    assert.equal(commitCinemaEvidence(e,7+i,8+i),true);
    assert.deepEqual(e.visible,{current:true,...frame(tick),angle:'Auto',owner:'arena',gate:null,
      authoredName:'Hoist',authoredSlot:0,called:true,applied:true,...cue,renderBefore:7+i,renderFrame:8+i});
  }
  assert.equal(e.pending,pending);assert.equal(e.visible,visible);
});

for(const owner of ['portrait','tabletop'])test(`${owner} still reports its own view without arena camera offsets`,()=>{
  const e=createCinemaEvidence();stage(e);stageAuthoredShot(e,'Hoist',0);
  assert.equal(commitCinemaEvidence(e,7,8,owner),true);
  assert.deepEqual(e.visible,{current:true,...frame(120),angle:'Auto',owner,
    gate:owner==='portrait'?'portrait-camera':'tabletop',authoredName:null,authoredSlot:null,
    called:true,applied:false,kind:null,focusY:0,eyeY:0,dolly:0,trackX:0,trackZ:0,stable:false,renderBefore:7,renderFrame:8});
});

test('a fresh begin clears prior cue fields and permits recovery after failure',()=>{
  const e=createCinemaEvidence();stage(e);commitCinemaEvidence(e,7,NaN);
  beginCinemaEvidence(e,frame(121),'Fixed');stageCinemaCue(e,null,'fixed-camera');
  assert.equal(commitCinemaEvidence(e,7,8),true);
  assert.equal(e.visible.tick,121);assert.equal(e.visible.current,true);
  assert.equal(e.visible.applied,false);assert.equal(e.visible.kind,null);assert.equal(e.visible.gate,'fixed-camera');
});
