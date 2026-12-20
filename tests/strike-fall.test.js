// tests/strike-fall.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {strikeFall,supportCollapse,supportBoot,directionalFall,directionalFallForPose} from '../src/strike-fall.js';
const f=(x=0,z=1)=>({x,z,angle:Math.atan2(-x,-z)});
const p=(poise=100,extra={})=>({x:0,z:0,angle:0,poise,stamina:100,hp:100,speed:0,...extra});
const move=(id='low_kick',strength=.36)=>({id,knockdownStrength:strength,category:'quick'});
const hit=(src,target,m=move(),zone='leg',cost=30)=>strikeFall(src,target,m,zone,cost,100);
test('fresh cuts do not knock down; depleted support progresses through knee and knees',()=>{
 const fresh=hit(f(),p());assert.equal(fresh.kind,'check');assert.equal(fresh.fall,false);
 const one=hit(f(),p(48,{legHit:{side:-1,t:90,load:.6}}));assert.equal(one.kind,'knee');
 const two=hit(f(),p(25,{legHit:{side:-1,t:90,load:.6}}));assert.equal(two.kind,'knees');
 const down=hit(f(),p(10,{legHit:{side:-1,t:90,load:.9}}));assert.equal(down.kind,'fall');
 assert.equal(down.direction,'forward');assert.ok(down.poise<=3);
});
test('sweeps, head strikes and body blows differ from ordinary cuts',()=>{
 const weak=hit(f(),p(25),move('low_kick',.18),'leg',35);assert.notEqual(weak.kind,'fall');
 const sweep=hit(f(),p(25),move('sweep_kick',.8),'leg',35);assert.equal(sweep.kind,'fall');assert.equal(sweep.direction,'side');
 const high=hit(f(),p(20),move('high_kick',.7),'head',35);assert.equal(high.kind,'fall');assert.equal(high.direction,'backward');
 const body=hit(f(),p(100),move('front_kick',.55),'body',35);assert.equal(body.fall,false);
});
test('front, rear, side and mirrored directions follow victim facing, not screen axes',()=>{
 for(const angle of [0,.4,1.8,-2.9])for(const lane of [-Math.PI,-Math.PI/2,0,Math.PI/2]){
  const axis=angle+lane,src={x:-Math.sin(axis),z:-Math.cos(axis),angle:axis};
  const r=hit(src,p(10,{angle}),move('high_kick',.8),'head',45);
  assert.equal(r.direction,Math.abs(lane)<.1?'forward':Math.abs(lane)>3?'backward':'side');
  assert.ok(Math.cos(r.axis-axis)>.999999);assert.ok(Math.cos(r.groundFacing-r.axis)<-.999999);
 }
});
test('reaction sampling is bounded, deterministic and vanishes at recovery',()=>{
 for(const kind of ['check','stagger','reel','knee','knees'])for(const direction of ['forward','backward','side'])for(const side of [-1,1]){
  const plan={kind,direction,side,zone:'leg',axis:Math.PI/2,facing:0};
  assert.equal(supportCollapse(plan,0,21),null);assert.equal(supportCollapse(plan,21,21),null);
  for(let t=.25;t<21;t+=.25){const a=supportCollapse(plan,t,21);assert.deepEqual(a,supportCollapse(plan,t,21));assert.ok(a.drop>=0&&a.drop<=.54);assert.ok(Object.values(a).filter(v=>typeof v==='number').every(Number.isFinite));}
 }
 const one={kind:'knee',direction:'forward',side:-1,zone:'leg',axis:0,facing:0};
 assert.ok(supportBoot(one,8,21,-1,0).z<0);assert.ok(supportBoot(one,8,21,1,0).z>0);
 assert.ok(supportBoot({...one,kind:'knees'},8,21,1,0).z<0);
});
test('forward and side trajectories reach the existing grounded endpoint without a discontinuity',()=>{
 for(const dir of ['forward','side','backward']){
  const plan={kind:'fall',direction:dir,facing:0,groundFacing:dir==='forward'?Math.PI:dir==='side'?-Math.PI/2:0};
  const start=directionalFall(plan,0),end=directionalFall(plan,35.999);
  assert.equal(start.u,0);assert.ok(Math.abs(end.hip-.132)<1e-6);assert.ok(Math.abs(end.z+.998)<1e-6);
  assert.ok(Math.abs(end.prone)<1e-6);assert.equal(directionalFall(plan,36),null);
  if(dir==='forward'){assert.ok(directionalFall(plan,20).pitch>0);assert.ok(directionalFall(plan,20).brace>.8);}
  for(const stop of [24,28,36]){const last=directionalFall(plan,stop-.001,stop);assert.ok(last.prone<1e-6);assert.equal(directionalFall(plan,stop,stop),null);}
 }
});
test('large deterministic balance matrix never turns a healthy ordinary cut into a knockdown',()=>{
 let n=0;
 for(const poise of [0,5,20,40,65,100])for(const fatigue of [0,20,50,100])for(const load of [0,.25,.7,1])for(const speed of [0,2,5])for(const zone of ['leg','body','head'])for(const strength of [.18,.36,.8])for(const lane of [0,Math.PI/2,Math.PI]){
  const target=p(poise,{stamina:fatigue,legHit:{side:-1,t:99,load},speed});
  const source=f(Math.sin(lane),Math.cos(lane));const before=structuredClone(target);
  const r=hit(source,target,move('low_kick',strength),zone,35);assert.deepEqual(target,before);
  assert.deepEqual(r,hit(source,target,move('low_kick',strength),zone,35));
  assert.ok(r.poise>=0&&r.poise<=poise);assert.ok(Number.isFinite(r.axis));
  if(poise>=65&&zone==='leg')assert.equal(r.fall,false);n++;
 }
 assert.equal(n,7776);
});

test('ordinary low kick at catalog strength can collapse an exhausted damaged support leg',()=>{
 const m=move('low_kick',.24);
 assert.equal(hit(f(),p(),m,'leg',35).fall,false);
 assert.equal(hit(f(),p(5,{legHit:{side:-1,t:99,load:.98}}),m,'leg',35).fall,true);
 assert.equal(hit(f(),p(5,{legHit:{side:1,t:99,load:.98}}),m,'leg',35).fall,false);
});

test('queued get-up keeps the directional fall through contact and the authored roll',()=>{
 for(const lane of [0,Math.PI/2,-Math.PI/2]) {
  const plan=strikeFall(f(-Math.sin(lane),-Math.cos(lane)),p(1),move('high_kick',.8),'head',50,100);
  assert.equal(plan.fall,true);
  for(let age=0;age<36;age+=.25){
   const state={mode:'down',age,landed:false,downStrikeFall:plan};
   const expected=directionalFallForPose(state,39);
   assert.ok(expected);
   assert.deepEqual(directionalFallForPose({...state,wake:{start:24,x:0,z:0}},39),expected);
   assert.equal(directionalFallForPose(state,38),null);
   assert.equal(directionalFallForPose({...state,landed:true},39),null);
   assert.equal(directionalFallForPose({...state,matPlay:{}},39),null);
   assert.equal(directionalFallForPose({...state,mode:'ready'},39),null);
  }
  assert.equal(directionalFallForPose({mode:'down',age:36,downStrikeFall:plan,wake:{start:24}},39),null);
 }
});
