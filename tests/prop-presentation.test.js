// tests/prop-presentation.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {Box3, Euler, Vector3} from "three";
import {settlePresentation,gripYaw,supportHeight} from "../src/prop-presentation.js";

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
