// tests/control-framing.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {clearance,controlFrameState} from '../src/framing.js';
import {lowerControlLimit,liveControlFraming} from '../src/context-control-layout.js';
import {cameraEvidence} from '../src/arena-evidence.js';

const names=['head','pelvis','leftFoot','rightFoot','leftHand','rightHand'];
const near=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
function actor(x,head,hip,feet,hands,z=-5){
  const heights=[head,hip,feet,feet,hands,hands];
  return {bones:Object.fromEntries(names.map((name,i)=>[name,{getWorldPosition:p=>p.set(x,heights[i],z)}]))};
}
const camera=()=>new PerspectiveCamera(40,1.6,.05,100);
function fit(cam,actors,upper,lower){
  cam.updateMatrixWorld(true);
  const tan=Math.tan(cam.fov*Math.PI/360);
  for(const a of actors)for(const name of names){
    const p=a.bones[name].getWorldPosition(new Vector3()).applyMatrix4(cam.matrixWorldInverse);
    const pad=name==='head'?.19:.11;
    assert.ok((p.y+pad)/(-p.z*tan)<=upper+1e-8,`${name} enters upper HUD`);
    assert.ok((p.y-pad)/(-p.z*tan)>=-lower-1e-8,`${name} enters lower controls`);
    assert.ok((Math.abs(p.x)+pad)/(-p.z*tan*cam.aspect)<=.89+1e-8,`${name} leaves horizontal frame`);
  }
}

test('the smallest camera-space pan clears a ground head without an unnecessary dolly',()=>{
  const pair=[actor(-.3,.5,0,-.5,.2),actor(.3,-1.1,-.9,-.7,-1)];
  const cam=camera(),before=cam.quaternion.clone(),state={lower:.55,pan:0};
  const old=camera();near(clearance(old,pair,1/60,0,false,.68),0);
  const head=pair[1].bones.head.getWorldPosition(new Vector3()).project(old);
  assert.ok(head.y<-.55,'the baseline head must reproduce the control intrusion');
  const retreat=clearance(cam,pair,1/60,0,false,.68,0,state);
  near(retreat,0);assert.ok(state.pan<0);near(cam.position.x,0);near(cam.position.z,0);
  assert.deepEqual(cam.quaternion.toArray(),before.toArray());
  fit(cam,pair,.68,.55);
  const wanted=-1.1-.19+5*Math.tan(cam.fov*Math.PI/360)*.55;
  near(state.pan,wanted);
});

test('dolly begins only when both padded bodies cannot fit the usable vertical band',()=>{
  const pair=[actor(-.3,1.4,.1,-.6,.4),actor(.3,-1.4,-1.1,-.7,-1.2)];
  const cam=camera(),state={lower:.4,pan:0};
  const retreat=clearance(cam,pair,1/60,0,false,.7,0,state);
  const required=3.18/(Math.tan(cam.fov*Math.PI/360)*1.1)-5;
  assert.ok(required>0);near(retreat,required);fit(cam,pair,.7,.4);
  const shorter=retreat-1e-4,tan=Math.tan(cam.fov*Math.PI/360);
  const minimum=1.4+.19-(5+shorter)*tan*.7;
  const maximum=-1.4-.19+(5+shorter)*tan*.4;
  assert.ok(minimum>maximum,'a smaller retreat must have no feasible pan');
});

test('small pose changes stay continuous and camera orientation remains authored',()=>{
  const state={lower:.55,pan:0};let previous,retreat=0;
  for(const offset of [0,.001,.002,.003,.004]){
    const pair=[actor(-.3,.5,0,-.5,.2),actor(.3,-1.1+offset,-.9,-.7,-1)];
    const cam=camera();
    retreat=clearance(cam,pair,1/60,retreat,false,.68,0,state);
    if(previous)assert.ok(cam.position.distanceTo(previous)<.004);
    previous=cam.position.clone();fit(cam,pair,.68,.55);
    assert.deepEqual(cam.quaternion.toArray(),[0,0,0,1]);
  }
});

test('pan follows a pitched and rolled camera instead of changing its selected angle',()=>{
  const cam=camera();cam.position.set(1,2,5);cam.rotation.set(-.2,.6,.04);cam.updateMatrixWorld(true);
  const matrix=cam.matrixWorld.clone(),before=cam.position.clone(),rotation=cam.quaternion.clone();
  const pair=[actor(-.3,.5,0,-.5,.2),actor(.3,-1.1,-.9,-.7,-1)];
  for(const a of pair)for(const bone of Object.values(a.bones)){
    const original=bone.getWorldPosition;
    bone.getWorldPosition=p=>original(p).applyMatrix4(matrix);
  }
  const state={lower:.55,pan:0},retreat=clearance(cam,pair,1/60,0,false,.68,0,state);
  near(retreat,0);assert.deepEqual(cam.quaternion.toArray(),rotation.toArray());
  const local=cam.position.clone().sub(before).applyQuaternion(rotation.clone().invert());
  near(local.x,0);near(local.y,state.pan);near(local.z,0);fit(cam,pair,.68,.55);
});

test('hidden controls release a prior pan monotonically without a camera cut',()=>{
  const pair=[actor(-.3,.5,0,-.5,.2),actor(.3,-1.1,-.9,-.7,-1)];
  const state={lower:.55,pan:0};clearance(camera(),pair,1/60,0,false,.68,0,state);
  const before=state.pan;state.lower=null;
  for(let i=0;i<20;i++){
    const prior=state.pan;
    clearance(camera(),pair,1/60,0,false,.68,0,state);
    assert.ok(state.pan>prior&&state.pan<0);
    assert.ok(state.pan-prior<.03);
  }
  assert.ok(Math.abs(state.pan)<Math.abs(before));
});

test('closing controls restores the original close-hands foot allowance and lens',()=>{
  const pair=[actor(-.3,.2,-.8,-3.2,-.2),actor(.3,.1,-.8,-3.1,-.2)];
  const make=()=>new PerspectiveCamera(60,1.6,.05,100);
  const baseline=make(),wanted=clearance(baseline,pair,1/60,0,false,.83,1);
  near(wanted,0);
  const state={lower:.55,pan:0};let retreat=clearance(make(),pair,1/60,0,false,.83,1,state);
  assert.ok(state.pan<0);state.lower=null;
  let final;
  for(let i=0;i<600;i++){
    const prior=state.pan;final=make();retreat=clearance(final,pair,1/60,retreat,false,.83,1,state);
    assert.ok(Math.abs(state.pan)<=Math.abs(prior));
  }
  near(state.pan,0);near(retreat,wanted);assert.ok(final.position.distanceTo(baseline.position)<1e-7);
});

test('a released constrained pan converges to an original shot that needs vertical dolly',()=>{
  const pair=[actor(-.3,1.8,.1,-.6,.4),actor(.3,-1.6,-1.1,-.7,-1.2)];
  const baseline=camera(),wanted=clearance(baseline,pair,1/60,0,false,.7);
  assert.ok(wanted>0);
  const state={lower:.4,pan:0};let retreat=clearance(camera(),pair,1/60,0,false,.7,0,state);
  state.lower=null;let final;
  for(let i=0;i<600;i++){
    final=camera();retreat=clearance(final,pair,1/60,retreat,false,.7,0,state);
  }
  near(state.pan,0);near(retreat,wanted);assert.ok(final.position.distanceTo(baseline.position)<1e-7);
});

test('a control band above the midpoint still fits both padded bodies without rotating the shot',()=>{
  const pair=[actor(-.3,.5,0,-.5,.2),actor(.3,-1.1,-.9,-.7,-1)];
  const cam=camera(),state={lower:-.12,pan:0},rotation=cam.quaternion.clone();
  const retreat=clearance(cam,pair,1/60,0,false,.7,0,state);
  assert.ok(retreat>0);fit(cam,pair,.7,-.12);
  assert.deepEqual(cam.quaternion.toArray(),rotation.toArray());
});

test('an unobstructed band and replay keep the existing clearance result',()=>{
  const pair=[actor(-.3,1.4,.1,-.6,.4),actor(.3,-1.4,-1.1,-.7,-1.2)];
  for(const replay of [false,true]){
    const a=camera(),b=camera(),state={lower:replay?.4:null,pan:0};
    near(clearance(a,pair,1/60,.1,replay,.7),clearance(b,pair,1/60,.1,replay,.7,0,state));
    assert.deepEqual(a.position.toArray(),b.position.toArray());near(state.pan,0);
  }
});

test('rematches reset the old pan, while excluded views cannot inherit it',()=>{
  const active={lower:.55,pan:-.3,enabled:true};
  assert.equal(controlFrameState(active,{snap:true}),active);near(active.pan,0);
  for(const flag of ['spectator','replay','tabletop','result']){
    const state={lower:.55,pan:-.3,enabled:true};
    assert.equal(controlFrameState(state,{[flag]:true}),null);near(state.pan,0);
  }
  const disabled={lower:.55,pan:-.3,enabled:false};
  assert.equal(controlFrameState(disabled),null);near(disabled.pan,0);
  const reduced={lower:.55,pan:0,enabled:true};
  assert.equal(controlFrameState(reduced,{reduced:true}),reduced,'reduced motion still needs a readable frame');
});

test('ordinary tape and staged scenes never request live-control framing',()=>{
  const live={screen:'game',paused:false,replay:null,showing:null,intro:null,celebration:null,ground:null};
  assert.equal(liveControlFraming(live),true);
  for(const key of ['paused','replay','showing','intro','celebration','ground'])
    assert.equal(liveControlFraming({...live,[key]:{}}),false,key);
  assert.equal(liveControlFraming({...live,screen:'desk'}),false);
});

test('canvas-relative control bands ignore empty, outside and already-reserved boxes',()=>{
  const box=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
  const canvas=box(100,50,1280,800);
  near(lowerControlLimit(canvas,[box(400,695,450,44)]),.5925);
  near(lowerControlLimit(canvas,[box(400,425,450,44)]),-.0825);
  assert.equal(lowerControlLimit(canvas,[box(400,695,0,44)]),null);
  assert.equal(lowerControlLimit(canvas,[box(1500,695,100,44)]),null);
  assert.equal(lowerControlLimit(canvas,[box(400,860,450,44)]),null);
  assert.equal(lowerControlLimit(canvas,[box(400,100,450,44)]),null);
  assert.equal(lowerControlLimit(canvas,[box(400,790,450,44)]),null);
  assert.equal(lowerControlLimit(box(0,0,0,0),[]),null);
  // A portrait pad below its shorter canvas must not reserve its page height.
  assert.equal(lowerControlLimit(box(0,0,390,660),[box(180,700,200,130)]),null);
});

test('opt-in camera evidence is detached and distinguishes CSS from drawing-buffer pixels',()=>{
  const cam=camera();cam.updateMatrixWorld(true);
  const actors=[actor(-.3,.5,0,-.5,.2),actor(.3,-1.1,-.9,-.7,-1)];
  const state={lower:.55,pan:0,enabled:true};
  const arena={camera:cam,actors,viewHeight:800,canvas:{width:1600,height:1000,
    getBoundingClientRect(){throw Error('evidence must not read layout');}},controlFrame:state};
  const before=cam.position.clone(),evidence=cameraEvidence(arena);
  assert.deepEqual(evidence.cssViewport,{width:1280,height:800});
  assert.deepEqual(evidence.drawingBuffer,{width:1600,height:1000});
  assert.equal(evidence.actors.length,2);assert.equal(evidence.actors[0].landmarks.length,6);
  evidence.position[0]=999;evidence.quaternion[0]=999;evidence.controlFrame.pan=999;
  assert.deepEqual(cam.position.toArray(),before.toArray());assert.equal(cam.quaternion.x,0);assert.equal(state.pan,0);
  assert.equal(cameraEvidence({}),null);
});
