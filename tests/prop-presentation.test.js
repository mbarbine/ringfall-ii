// tests/prop-presentation.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {Box3, Euler, Vector3} from "three";
import {settlePresentation,gripYaw,supportHeight,binSweepReach} from "../src/prop-presentation.js";
import {moves} from '../src/league.js';

test("dropped prop support uses actual rotated bounds and is seekable",()=>{
 const bounds=new Box3(new Vector3(-.4,0,-.3),new Vector3(.4,.9,.3));
 const obj={restTilt:Math.PI/2,settle:{t:30,y:1,vy:.8,angle:1,spin:2}};
 const poses=Array.from({length:651},(_,i)=>settlePresentation(obj,30+i/10,0));
 for(const p of poses){
  const e=new Euler(p.rx,p.ry,p.rz,"YXZ"),h=supportHeight(bounds,p.rx,p.ry,p.rz);
  for(const x of [-.4,.4])for(const y of [0,.9])for(const z of [-.3,.3]){
   assert.ok(new Vector3(x,y,z).applyEuler(e).y+h+p.lift>=-1e-9);
  }
 }
 assert.deepEqual(poses,Array.from({length:651},(_,i)=>settlePresentation(obj,30+(650-i)/10,0)).reverse());
 assert.equal(settlePresentation(obj,69,0).lift,0);
 assert.deepEqual(settlePresentation(obj,30,0,true),settlePresentation(obj,69,0));
});
test("held prop yaw tracks the wrist span in either facing direction",()=>{
 for(const facing of [-3,-1.4,0,.8,2.6]){
   const left={x:-Math.cos(facing),z:Math.sin(facing)},right={x:Math.cos(facing),z:-Math.sin(facing)};
   assert.ok(Math.abs(gripYaw(left,right,facing)-facing)<1e-9);
   assert.ok(Math.abs(gripYaw(right,left,facing)-facing)<1e-9);
 }
 assert.equal(gripYaw({x:0,z:0},{x:0,z:0},.7),.7);
});

test('bin low-sweep support is bounded, continuous and sampled without history',()=>{
 const f={mode:'attack',action:'env_bin_sweep',age:0,objectMove:{side:-1}},move=moves.env_bin_sweep;
 const samples=Array.from({length:53},(_,age)=>binSweepReach({...f,age},move,39));
 assert.equal(samples[0],0);assert.equal(samples[Math.ceil(move.anticipationDuration*60)],1);
 assert.equal(samples.at(-1),0);
 assert.ok(samples.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
 assert.ok(samples.slice(1).every((v,i)=>Math.abs(v-samples[i])<.084));
 assert.deepEqual(samples,Array.from({length:53},(_,i)=>binSweepReach({...f,age:52-i},move,39)).reverse());
 for(const rules of [30,31,38])assert.equal(binSweepReach({...f,age:18},move,rules),0);
 for(const id of ['env_chair_sweep','env_bin_overhead','prop_throw'])
  assert.equal(binSweepReach({...f,action:id,age:18},moves[id],39),0);
 for(const age of [NaN,Infinity,-Infinity])assert.equal(binSweepReach({...f,age},move,39),0);
 for(const key of ['anticipationDuration','recoveryDuration'])for(const value of [0,-1,NaN,Infinity])
  assert.equal(binSweepReach({...f,age:18},{...move,[key]:value},39),0);
 assert.equal(binSweepReach({mode:'attack',age:18},undefined,39),0);
 assert.equal(binSweepReach({...f,mode:'ready',age:18},move,39),0);
});

test('bin low-sweep support preserves unqualified or missing recorded directions',()=>{
 const f={mode:'attack',action:'env_bin_sweep',age:18},move=moves.env_bin_sweep;
 assert.equal(binSweepReach(f,move,39),0);
 assert.equal(binSweepReach({...f,objectMove:null},move,39),0);
 for(const side of [1,0,2,undefined,null,NaN,Infinity,-Infinity,'-1'])
  assert.equal(binSweepReach({...f,objectMove:{side}},move,39),0);
 assert.equal(binSweepReach({...f,objectMove:{side:-1}},move,39),1);
});
