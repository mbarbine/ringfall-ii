import test from 'node:test';
import assert from 'node:assert/strict';
import {liveLockFault,tieSteeringBlocked,boundedTieTurn} from '../src/hold-stability.js';
import {surfaceTraction,steerVelocity,airVelocity,airStep,landingRecord,landingPose} from '../src/movement-dynamics.js';
test('valid lock retains six beats; invalid pairs and expired clocks are detected in both seats',()=>{
 for(const owner of [0,1]){
  const defender=1-owner,players=[];
  players[owner]={slot:owner,mode:'lock',target:defender,actionStartedAt:100,outside:false};
  players[defender]={slot:defender,mode:'trapped',target:owner,outside:false};
  const lock={owner,defender,age:245,score:81};
  assert.equal(liveLockFault(lock,players,345),null);
  assert.equal(liveLockFault({...lock,age:252},players,352),'timeout');
  assert.equal(liveLockFault(lock,players,353),'timeout');
  assert.equal(liveLockFault({...lock,age:NaN},players,345),'clock');
  assert.equal(liveLockFault(lock,players.map((p,i)=>i===defender?{...p,mode:'ready'}:p),345),'ownership');
 }
});
test('release priority and cumulative angular budget prevent endless steering',()=>{
 for(const key of ['commit','tieFinish','releaseMove'])assert.equal(tieSteeringBlocked({[key]:key==='releaseMove'?{pending:true}:{}}),true);
 assert.equal(tieSteeringBlocked({}),false);
 for(const haul of [false,true]){let spent=0;for(let i=0;i<600;i++){
  const r=boundedTieTurn((i%2?1:-1)*.049,spent,haul);spent=r.spent;assert.ok(spent<=(haul?1.8:1.2)+1e-12);
 }assert.ok(Math.abs(spent-(haul?1.8:1.2))<1e-12);}
});
test('traction and vector acceleration are bounded; no velocity overshoot',()=>{
 assert.ok(surfaceTraction({floor:'yardTurf'},false)<surfaceTraction({floor:'canvas'},false));
 assert.ok(surfaceTraction({floor:'rubber'},false)>1);
 assert.equal(surfaceTraction({ring:true,floor:'canvas'},true),.82);
 for(const traction of [.74,1,1.16])for(let i=0;i<360;i++){
  const a=i*Math.PI/180,tx=5*Math.sin(a),tz=5*Math.cos(a);let vx=0,vz=0;
  for(let t=0;t<60;t++){const prev=Math.hypot(tx-vx,tz-vz);const n=steerVelocity(vx,vz,tx,tz,traction,28);assert.ok(Math.hypot(n.vx-vx,n.vz-vz)<=28*traction/60+1e-12);({vx,vz}=n);assert.ok(Math.hypot(tx-vx,tz-vz)<=prev+1e-12);}
  assert.ok(Math.hypot(tx-vx,tz-vz)<1e-9);
 }
});
test('flight preserves heading and stops at a real closing target, landing absorbs then releases',()=>{
 const v=airVelocity(3,4,.8);assert.ok(Math.abs(Math.hypot(v.vx,v.vz)-4)<1e-12);
 assert.deepEqual(airStep({x:0,z:0,vx:3,vz:0,outside:false},{x:-1,z:0,outside:false}),{x:.05,z:0,vx:3,vz:0});
 const s=airStep({x:0,z:0,vx:3,vz:0,outside:false},{x:.81,z:0,outside:false});assert.ok(Math.abs(s.x-.01)<1e-12);
 const r=landingRecord({height:1,speed:5},100,1);assert.ok(landingPose(r,103).drop>0);assert.equal(landingPose(r,112),null);assert.equal(landingPose(r,99),null);
});
