// tests/predictive-combat.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createOpponentMotionTracker,opponentWindow,selectAssistedRush} from '../src/predictive-combat.js';
import {rushInterception} from '../src/interception.js';
import {rushRoute,rushBook} from '../src/breakneck.js';
import {simpleCombatInput} from '../src/simple-combat-input.js';
const m={version:39,tick:100,phase:'live',options:{mode:'singles'},objects:[],events:[]};
const f={slot:0,mode:'ready',x:0,z:0,angle:Math.PI/2,outside:false,stamina:100,hype:0,age:8,runTicks:12,vx:4,vz:0,speed:4};
const p={slot:1,mode:'ready',x:1.3,z:0,outside:false,vx:0,vz:0,actionInstance:4};
const v={ring:true,x:5.75,z:4.25};
const raw=Object.freeze({act:'kick',run:true,x:0,z:0,pressId:20});
const send=(a,b,edge=raw,match=m,accel=null)=>simpleCombatInput(match,a,b,edge,v,rushRoute,undefined,undefined,accel);

test('predict completion and conservative release; only a current observed whiff earns a recovery forecast',()=>{
 const target={...p,mode:'attack',action:'jab',actionStartedAt:75,age:25,duration:65,continueAt:50};
 assert.deepEqual(opponentWindow(m,f,target),{kind:'attack',completion:40,release:24,recoveryTicks:0});
 const miss={type:'miss',slot:1,target:0,attacker:1,defender:0,move:'jab',outcome:'short',t:98};
 const match={...m,events:[miss]};
 assert.equal(opponentWindow(match,f,target).recoveryTicks,24);
 const context={window:opponentWindow(match,f,target)};
 assert.equal(rushInterception(f,target,'stampede_kick',v,context).recoveryTicks,24);
 for(const b of [{...target,continueAt:30},{...target,actionStartedAt:99},{...target,action:'hook'},{...target,stepIn:{drive:{}}},{...target,hit:true}]){
   const win=opponentWindow(match,f,b);
   assert.equal(rushInterception(f,b,'stampede_kick',v,{window:win}),null);
 }
 assert.equal(opponentWindow({...m,events:[miss,{type:'hit',attacker:0,defender:1,slot:0,target:1,outcome:'hit',t:99}]},f,target).kind,'attack');
});
test('measure acceleration from simulation samples, ignore repeated renders, resets, surface changes and teleports',()=>{
 const tracker=createOpponentMotionTracker(),match={...m,tick:0};
 for(let t=0;t<=8;t++){
   match.tick=t;const b={...p,x:1.3+t*t/3600*3,vx:t*.1};
   tracker.observe(match,b);tracker.observe(match,b);
 }
 const b={...p,x:1.3+64/3600*3,vx:.8},a=tracker.read(match,b);
 assert.ok(Math.abs(a.ax-6)<1e-8);assert.equal(a.az,0);assert.equal(a.samples,8);
 assert.deepEqual(tracker.read(match,b),a);
 assert.equal(tracker.read(match,{...b,outside:true}),null);
 assert.equal(tracker.read(match,{...b,x:5}),null);
 match.tick=1;tracker.observe(match,b);assert.equal(tracker.read(match,b),null);
});
test('acceleration changes the predicted lane without moving either fighter',()=>{
 const b=Object.freeze({...p,vx:0,vz:2.3});
 const still=rushInterception(f,b,'stampede_kick',v);
 const away=rushInterception(f,b,'stampede_kick',v,{acceleration:{ax:0,az:12}});
 const brake=rushInterception(f,b,'stampede_kick',v,{acceleration:{ax:0,az:-12}});
 assert.ok(brake.bestLateral<still.bestLateral&&still.bestLateral<away.bestLateral);
 assert.ok(brake.contactTicks>=away.contactTicks);
 const mirrored=rushInterception({...f,x:-f.x,z:-f.z},{...b,x:-b.x,z:-b.z,vx:-b.vx,vz:-b.vz},'stampede_kick',v,{acceleration:{ax:0,az:-12}});
 assert.equal(away.bestGap,mirrored.bestGap);
 assert.equal(away.contactTicks,mirrored.contactTicks);
});
test('ambiguous repeated attacks choose another eligible authored lane, deliberate directions win',()=>{
 const events=[{type:'strike',attacker:0,defender:1,move:'stampede_kick',outcome:'hit',t:90},{type:'strike',attacker:0,defender:1,move:'stampede_kick',outcome:'hit',t:95}];
 const match={...m,events};
 assert.equal(rushRoute(m,f,p,send(f,p)), 'stampede_kick');
 const next=send(f,p,raw,match);
 assert.equal(next.pressId,raw.pressId);
 assert.equal(rushRoute(match,f,p,next),'scythe_sweep');
 const deliberate={...raw,x:1,z:0};
 assert.deepEqual(send(f,p,deliberate,match),{...deliberate,act:'kung'});
 const diagonal={...raw,x:Math.SQRT1_2,z:Math.SQRT1_2};
 assert.deepEqual(send(f,p,diagonal,match),{...diagonal,act:'kung'});
 const explicit={...raw,act:'kung'};
 assert.equal(send(f,p,explicit,match),explicit);
 assert.equal(send({...f,stamina:0},p,raw,match),raw);
 assert.equal(send(f,{...p,outside:true},raw,match),raw);
});
test('bounded prediction and explicit precedence across both seats, all rush profiles and changing velocities',()=>{
 let count=0;
 for(const sign of [-1,1])for(const id of Object.keys(rushBook))for(const gap of [.9,1.3,2.1,2.4])for(const velocity of [-3,0,3])for(const accel of [-12,0,12]){
   const a=Object.freeze({...f,angle:sign*Math.PI/2,vx:sign*4});
   const b=Object.freeze({...p,x:sign*gap,vx:sign*velocity,vz:0});
   const e=rushInterception(a,b,id,v,{acceleration:{ax:sign*accel,az:0}});
   assert.ok(e&&Number.isFinite(e.bestGap)&&e.contactTicks>=0&&e.contactTicks<=5);
   assert.deepEqual(e,rushInterception(a,b,id,v,{acceleration:{ax:sign*accel,az:0}}));
   const edge={...raw,x:sign,z:0};
   const output=send(a,b,edge,m,{ax:sign*accel,az:0});
   assert.equal(output.pressId,edge.pressId);assert.equal(output.x,edge.x);assert.equal(output.z,edge.z);
   if(output.act!==edge.act)assert.ok(rushRoute(m,a,b,output));
   count++;
 }
 assert.equal(count,1440);
});
