// tests/cinema-evidence.test.js
// Exercise the actual final render boundary with bounded, non-GPU renderers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Arena} from '../src/arena.js';
import {arenaEvidence} from '../src/arena-evidence.js';
import {createCinemaEvidence,beginCinemaEvidence,stageCinemaCue,stageAuthoredShot,commitCinemaEvidence} from '../src/cinema-evidence.js';

const cue={kind:'uppercut',focusY:.192,eyeY:.12,dolly:.075,trackX:0,trackZ:0,stable:false};
const frame=(tick=120.25)=>({tick,poseTick:tick,seed:17,venue:'dome',rules:39,phase:'live',showcase:null,replay:false});

function fixture() {
  const arena=Object.assign(Object.create(Arena.prototype),{
    cinemaEvidence:createCinemaEvidence(),actors:[],scene:{},camera:{},decoration:{fans:[]},
    quality:'cinema',minimizeMotion:{matches:false},presentationFrame:frame(),
    renderer:{info:{render:{frame:7,calls:0,triangles:0},memory:{textures:0,geometries:0}},
      render(scene,camera){
        assert.equal(scene,arena.scene);assert.equal(camera,arena.camera);
        this.info.render.frame++;
      }},
  });
  return arena;
}

function stage(arena,tick=120.25,value=cue,gate=null) {
  arena.presentationFrame=frame(tick);
  beginCinemaEvidence(arena.cinemaEvidence,arena.presentationFrame,'Auto');
  stageCinemaCue(arena.cinemaEvidence,value,gate);
}

test('only the final renderer return publishes the exact presented tick and cue',()=>{
  const arena=fixture(),sample={...cue};
  stage(arena,120.25,sample);
  assert.equal(arena.cinemaEvidence.presented,false);
  // A later authority tick and reuse of a caller object cannot rewrite the staged frame.
  arena.presentationFrame.tick=121;
  sample.focusY=-5;
  arena.renderPresentation(null,null);
  assert.deepEqual(arena.cinemaEvidence.visible,{
    current:true,tick:120.25,poseTick:120.25,seed:17,venue:'dome',rules:39,angle:'Auto',owner:'arena',gate:null,
    authoredName:null,authoredSlot:null,
    called:true,applied:true,...cue,renderBefore:7,renderFrame:8,
  });
});

test('a selector returning null clears every previous cue value on the next rendered frame',()=>{
  const arena=fixture();stage(arena);arena.renderPresentation(null,null);
  stage(arena,122,null);arena.renderPresentation(null,null);
  const row=arena.cinemaEvidence.visible;
  assert.equal(row.tick,122);assert.equal(row.renderFrame,9);
  assert.equal(row.called,true);assert.equal(row.applied,false);assert.equal(row.kind,null);
  assert.equal(row.gate,null);assert.equal(row.stable,false);
  for(const field of ['focusY','eyeY','dolly','trackX','trackZ'])assert.equal(row[field],0);
});

test('a gated camera frame is distinct from a called selector with no cue',()=>{
  const arena=fixture();stage(arena);arena.renderPresentation(null,null);
  stage(arena,123,null,'fixed-camera');arena.renderPresentation(null,null);
  const row=arena.cinemaEvidence.visible;
  assert.equal(row.tick,123);assert.equal(row.gate,'fixed-camera');
  assert.equal(row.called,false);assert.equal(row.applied,false);assert.equal(row.kind,null);
  assert.equal(row.focusY,0);assert.equal(row.dolly,0);
});

test('only an authored shot staged in this draw survives into its published frame',()=>{
  const arena=fixture();stage(arena,123,null,'authored-shot');
  stageAuthoredShot(arena.cinemaEvidence,'Hoist',0);
  arena.renderPresentation(null,null);
  assert.equal(arena.cinemaEvidence.visible.authoredName,'Hoist');
  assert.equal(arena.cinemaEvidence.visible.authoredSlot,0);
  assert.equal(arena.cinemaEvidence.visible.applied,false);
  // A truthy hold request without a usable preceding shot still gates the
  // continuous layer, but cannot inherit a remembered applied shot.
  stage(arena,124,null,'authored-shot');arena.renderPresentation(null,null);
  assert.equal(arena.cinemaEvidence.visible.authoredName,null);
  assert.equal(arena.cinemaEvidence.visible.authoredSlot,null);
});

test('a failed direct render cannot publish even if its internal frame counter advanced',()=>{
  const arena=fixture();stage(arena);arena.renderPresentation(null,null);
  const prior={...arena.cinemaEvidence.visible,current:false},failure=new Error('draw failed');
  arena.renderer.render=()=>{arena.renderer.info.render.frame++;throw failure;};
  stage(arena,124,{...cue,kind:'sweep',focusY:-.18});
  assert.throws(()=>arena.renderPresentation(null,null),error=>error===failure);
  assert.deepEqual(arena.cinemaEvidence.visible,prior);
});

test('a failed cinema composite cannot promote its successful offscreen pass',()=>{
  const arena=fixture();stage(arena);arena.renderPresentation(null,null);
  const prior={...arena.cinemaEvidence.visible,current:false},failure=new Error('composite failed');
  arena.expose=(owner,review)=>{
    assert.equal(owner,arena);assert.equal(review,false);
    arena.renderer.info.render.frame++;
    throw failure;
  };
  stage(arena,125,{...cue,kind:'running',trackX:.2});
  assert.throws(()=>arena.renderPresentation(null,null),error=>error===failure);
  assert.deepEqual(arena.cinemaEvidence.visible,prior);
  delete arena.expose;
  stage(arena,126,null);arena.renderPresentation(null,null);
  assert.equal(arena.cinemaEvidence.visible.tick,126);
  assert.equal(arena.cinemaEvidence.visible.kind,null);
});

test('earlier probe frames do not turn an empty final presentation into rendered evidence',()=>{
  const arena=fixture();stage(arena);arena.renderPresentation(null,null);
  const prior={...arena.cinemaEvidence.visible,current:false};
  stage(arena,127);
  arena.renderer.info.render.frame+=6;
  arena.expose=()=>{};
  arena.renderPresentation(null,null);
  assert.deepEqual(arena.cinemaEvidence.visible,prior);
});

test('a failed same-tick redraw stays explicitly historical even when every old stamp still matches',()=>{
  const arena=fixture();stage(arena);arena.renderPresentation(null,null);
  const before={...arena.cinemaEvidence.visible},failure=new Error('failed before frame increment');
  stage(arena,120.25);
  arena.renderer.render=()=>{throw failure;};
  assert.throws(()=>arena.renderPresentation(null,null),error=>error===failure);
  const after=arenaEvidence(arena,{tick:121,version:39,options:{seed:17,venue:'dome'}}).cinema;
  assert.equal(after.tick,arena.presentationFrame.tick);
  assert.equal(after.poseTick,arena.presentationFrame.poseTick);
  assert.equal(after.renderFrame,arena.renderer.info.render.frame);
  assert.equal(after.current,false);
  assert.deepEqual(after,{...before,current:false});
});

test('the actual draw entry invalidates old evidence before resize or pose work can fail',()=>{
  const arena=fixture();stage(arena);arena.renderPresentation(null,null);
  const before={...arena.cinemaEvidence.visible},failure=new Error('resize failed');
  arena.actors=[{}];arena.immersiveLook=false;
  arena.resize=()=>{throw failure;};
  assert.throws(()=>arena.draw({version:39},0),error=>error===failure);
  assert.deepEqual(arena.cinemaEvidence.visible,{...before,current:false});
});

for(const mode of ['direct','cinema','portrait','tabletop'])test('the '+mode+' presentation keeps its original renderer arguments and final frame',()=>{
  const arena=fixture(),replay={freeze:true};let calls=0,tabletop=null;
  const advance=()=>{calls++;arena.renderer.info.render.frame+=2;};
  if(mode==='direct')arena.renderer.render=(scene,camera)=>{
    assert.equal(scene,arena.scene);assert.equal(camera,arena.camera);advance();
  };
  if(mode==='cinema')arena.expose=(owner,review)=>{
    assert.equal(owner,arena);assert.equal(review,true);advance();
  };
  if(mode==='portrait'){
    arena.spectator=true;arena.inspect=1;arena.actors=[{},{}];
    arena.portrait={render(owner,actor,side){
      assert.equal(owner,arena);assert.equal(actor,arena.actors[1]);assert.equal(side,-1);advance();
    }};
  }
  if(mode==='tabletop')tabletop={present(owner){assert.equal(owner,arena);advance();}};
  stage(arena,128,null,'replay');arena.renderPresentation(replay,tabletop);
  assert.equal(calls,1);assert.equal(arena.cinemaEvidence.visible.renderBefore,7);
  assert.equal(arena.cinemaEvidence.visible.renderFrame,9);
  assert.equal(arena.cinemaEvidence.visible.applied,false);
  assert.equal(arena.cinemaEvidence.visible.owner,['portrait','tabletop'].includes(mode)?mode:'arena');
});

test('the actual portrait delegate cannot publish a cue or authored shot applied to arena.camera',()=>{
  const arena=fixture();stage(arena);
  stageAuthoredShot(arena.cinemaEvidence,'Hoist',0);
  arena.spectator=true;arena.inspect=0;arena.actors=[{}];
  arena.portrait={render(){arena.renderer.info.render.frame++;}};
  arena.renderPresentation(null,null);
  const row=arena.cinemaEvidence.visible;
  assert.equal(row.tick,120.25);assert.equal(row.renderFrame,8);
  assert.equal(row.owner,'portrait');assert.equal(row.gate,'portrait-camera');
  assert.equal(row.called,true,'The selector really ran before the separate view took ownership');
  assert.equal(row.applied,false);assert.equal(row.kind,null);assert.equal(row.stable,false);
  assert.equal(row.authoredName,null);assert.equal(row.authoredSlot,null);
  for(const field of ['focusY','eyeY','dolly','trackX','trackZ'])assert.equal(row[field],0);
});

test('frame evidence is detached and cannot mutate the retained cue or later authority',()=>{
  const arena=fixture();stage(arena);arena.renderPresentation(null,null);
  const match={tick:125,version:39,options:{seed:17,venue:'dome'}};
  const report=arenaEvidence(arena,match);
  assert.equal(report.authorityTick,125);assert.equal(report.cinema.tick,120.25);
  report.cinema.kind='changed';report.cinema.tick=999;
  assert.equal(arena.cinemaEvidence.visible.kind,'uppercut');
  assert.equal(arena.cinemaEvidence.visible.tick,120.25);assert.equal(match.tick,125);
});

test('retiring a card clears its evidence while reusing both preallocated records',()=>{
  const arena=fixture(),pending=arena.cinemaEvidence.pending,visible=arena.cinemaEvidence.visible;
  arena.tokens=0;arena.impactFX={bind(value){assert.equal(value,null);}};
  stage(arena);arena.renderPresentation(null,null);arena.retireCard();
  assert.equal(arena.cinemaEvidence.presented,false);
  assert.equal(arena.cinemaEvidence.pending,pending);assert.equal(arena.cinemaEvidence.visible,visible);
  assert.equal(pending.kind,null);assert.equal(visible.kind,null);assert.equal(visible.renderFrame,null);
  stage(arena,0,null);arena.renderPresentation(null,null);
  assert.equal(arena.cinemaEvidence.visible,visible);assert.equal(visible.tick,0);
});

test('invalid or unchanged final frame counters cannot publish a pending cue',()=>{
  const evidence=createCinemaEvidence();beginCinemaEvidence(evidence,frame(),'Auto');stageCinemaCue(evidence,cue);
  for(const [before,after] of [[7,7],[7,6],[null,8],[7,NaN],[7,Infinity],[7,8.5]]){
    assert.equal(commitCinemaEvidence(evidence,before,after),false);
    assert.equal(evidence.presented,false);
  }
});
