// tests/material-impact.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {impactSurface,coupledRecoil,landingContact} from "../src/material-impact.js";
import {integrateLimb} from "../src/articulated-response.js";
import {Vector3} from "three";

test("canvas, concrete, turf and rubber have bounded, distinct physical responses",()=>{
  const canvas=impactSurface("canvas");
  const hard=impactSurface("concrete");
  assert.deepEqual(impactSurface("canvas",true,true),hard);
  assert.deepEqual(impactSurface("unknown"),canvas);
  assert.ok(canvas.restitution>hard.restitution);
  assert.ok(canvas.tipFriction>hard.tipFriction);
  assert.ok(Object.isFrozen(canvas));
  const profiles=["canvas","concrete","rubber","yardTurf"].map(x=>impactSurface(x));
  for(const p of profiles){
    const frames=Array.from({length:851},(_,i)=>i/1000);
    const sample=frames.map(t=>coupledRecoil(t,1.7,p,-1));
    assert.deepEqual(sample,frames.toReversed().map(t=>coupledRecoil(t,1.7,p,-1)).reverse());
    assert.ok(sample.every(a=>Math.abs(a.torso)<=.12&&Math.abs(a.neck)<=.10&&Math.abs(a.roll)<=.11));
    assert.deepEqual(sample[0],{torso:0,neck:0,roll:0});
    assert.deepEqual(sample.at(-1),sample[0]);
    assert.ok(sample.some(a=>Math.abs(a.neck)>.001));
  }
  assert.notDeepEqual(coupledRecoil(.1,1,canvas),coupledRecoil(.1,1,hard));
});

test("landing selection ignores blocks, misses, future events and wrong targets",()=>{
  const hit={t:98,target:1,outcome:"hit",impulse:1.1};
  const events=[{t:50,defender:1,impulse:1},hit,
    {t:99,defender:1,outcome:"block",impulse:2},
    {t:99,defender:1,outcome:"miss",impulse:2},
    {t:99,defender:0,outcome:"hit",impulse:2},
    {t:101,defender:1,outcome:"hit",impulse:2}];
  assert.equal(landingContact(events,1,100,4),hit);
  assert.equal(landingContact(events,3,100,4),undefined);
  assert.equal(landingContact([{t:50,defender:1,impulse:1}],1,100,4),undefined);
});

test("material-dependent limb integration preserves floor and seeking",()=>{
  const a=new Vector3(0,.18,0),b=new Vector3(-.30,.12,.08),c=new Vector3(-.5,.07,.29);
  const base={time:.65,impulse:new Vector3(.7,.8,-.3),floor:0,first:.32,second:.30};
  const canvas=integrateLimb(a,b,c,{...base,material:impactSurface("canvas")});
  const concrete=integrateLimb(a,b,c,{...base,material:impactSurface("concrete")});
  assert.notDeepEqual(canvas.end,concrete.end);
  for(const name of ["canvas","concrete","rubber","yardTurf"]){
    const options={...base,material:impactSurface(name)};
    const sample=integrateLimb(a,b,c,options);
    assert.ok(sample.contacts>0&&sample.joint.y>=.052&&sample.end.y>=.052);
    assert.deepEqual(sample,integrateLimb(a,b,c,options));
  }
});
