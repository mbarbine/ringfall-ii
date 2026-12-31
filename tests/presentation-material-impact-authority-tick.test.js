// tests/presentation-material-impact-authority-tick.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {landingContact,landingObstacle,impactSurface,coupledRecoil} from "../src/material-impact.js";

const hit=Object.freeze({type:"throw",attacker:0,defender:1,t:111,airTicks:48,outcome:"hit",impulse:1.1});
const board=Object.freeze({type:"break",slot:0,target:1,t:97,prop:"table",moveId:"env_table_crash"});
const invalid=[-1,110.5,Number.MAX_SAFE_INTEGER+1,-Infinity,NaN,"110",null];

for(const t of invalid){
  test(`invalid contact clock ${String(t)} cannot create or hide landing`,()=>{
    const bad={...hit,t};
    assert.equal(landingContact([bad],1,111.5,120),undefined);
    assert.equal(landingContact([hit,bad],1,111.5,4),hit);
  });
}
test("sparse records cannot interrupt recent landing lookup",()=>{
  assert.equal(landingContact([hit,null,undefined],1,111.5,4),hit);
});
test("negative obstacle receipt cannot cut off valid board contact",()=>{
  assert.equal(landingObstacle([board,{...board,t:-1},hit],hit)?.kind,"table");
});
test("sparse obstacle records cannot cut off valid board contact",()=>{
  assert.equal(landingObstacle([board,null,undefined,hit],hit)?.kind,"table");
});
test("negative throw cannot establish same-tick obstacle contact",()=>{
  assert.equal(landingObstacle([{...board,t:-1}],{...hit,t:-1}),null);
});
test("ordered authority, fractional rendering and legacy outcome stay compatible",()=>{
  const legacy={t:110,target:1,impulse:1};
  const miss={...hit,outcome:"miss"};
  const block={...hit,outcome:"block"};
  assert.equal(landingContact([legacy,miss,block],1,111.5,4),legacy);
  assert.equal(landingContact([hit],1,110.5,4),undefined);
  assert.equal(landingContact([hit],1,120,4),undefined);
  assert.equal(landingContact([{...hit,t:0}],1,.5,1)?.t,0);
  assert.equal(landingObstacle([board,hit],hit)?.kind,"table");
  assert.equal(landingObstacle([board,{type:"lift",target:1,t:98},hit],hit),null);
  assert.equal(landingObstacle([{...board,prop:"chair",t:111,moveId:"env_chair_crash"},hit],hit)?.kind,"chair");
  assert.deepEqual(coupledRecoil(0,1,impactSurface("canvas")),{torso:0,neck:0,roll:0});
});
test("96-record scan budget stays bounded",()=>{
  const events=Array.from({length:200},()=>({t:111,outcome:"miss"}));
  events[103]=hit;
  let reads=0;
  const observed=new Proxy(events,{get(target,key){if(/^\d+$/.test(String(key)))reads++;return Reflect.get(target,key);}});
  assert.equal(landingContact(observed,1,111.5,4),undefined);
  assert.equal(reads,96);
});
