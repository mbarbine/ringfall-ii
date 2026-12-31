// tests/presentation-sightlines-distance.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {clearSightlines} from '../src/sightlines.js';
import {Vector3,Ray,Group,Mesh,BoxGeometry} from 'three';

// Fixed component geometry and controlled fitted-landmark positions; no native GPU.
const names=['head','chest','pelvis','leftFoot','rightFoot','leftHand','rightHand'];
const actor=position=>({bones:Object.fromEntries(names.map(name=>[name,{getWorldPosition(out){out.copy(position);out.fixtureTarget=true;return out;}}]))});
const model=(z,x=0)=>{const m=new Mesh(new BoxGeometry(.6,.6,.6));m.position.set(x,0,z);m.userData.sightline=true;return m;};
function fixture(zs,position=new Vector3(0,0,2)){
  const models=zs.map(z=>model(z)),prop=model(6);
  return {models,prop,position,eye:new Vector3(0,0,0),actors:[actor(position)],match:{version:39,options:{traversal:'climb-v4'},players:[{}],objects:[]},set:{group:new Group().add(...models),equipment:{models:{prop}}}};
}
function draw(f,tabletop=false){
  const counts={target:0,hit:0,rays:0},distance=Vector3.prototype.distanceToSquared,intersect=Ray.prototype.intersectBox;
  try{
    Vector3.prototype.distanceToSquared=function(v){counts[this.fixtureTarget?'target':'hit']++;return distance.call(this,v);};
    Ray.prototype.intersectBox=function(...args){counts.rays++;return intersect.apply(this,args);};
    clearSightlines(f.set,f.eye,f.actors,f.match,tabletop);
  }finally{Vector3.prototype.distanceToSquared=distance;Ray.prototype.intersectBox=intersect;}
  return {...counts,visible:f.models.map(m=>m.visible),prop:f.prop.visible};
}

test('behind-landmark geometry reuses one target distance per fitted landmark per draw',()=>{
  const f=fixture(Array.from({length:24},(_,i)=>4+i));
  const got=draw(f);
  assert.equal(got.rays,175);assert.equal(got.hit,175);
  assert.ok(got.visible.every(Boolean));assert.equal(got.prop,true);
  assert.equal(got.target,7,`target distance reads: ${got.target}`);
});
test('strict before-target intersection, behind-target rejection, and active props retain visibility semantics',()=>{
  const f=fixture([1,4,8]);
  let got=draw(f);assert.deepEqual(got.visible,[false,true,true]);assert.equal(got.prop,true);
  f.position.z=10;f.prop.visible=true;f.match.players[0].climb={kind:'prop'};
  got=draw(f);assert.deepEqual(got.visible,[false,false,false]);assert.equal(got.prop,true);
  delete f.match.players[0].climb;f.prop.visible=true;
  assert.equal(draw(f).prop,false);
});
test('moving eye and rig, eliminated slots, tabletop, and reused target pool invalidate frame distances',()=>{
  const f=fixture([4,8]);
  assert.deepEqual(draw(f).visible,[true,true]);
  f.position.z=6;f.prop.visible=true;
  assert.deepEqual(draw(f).visible,[false,true]);
  f.eye.z=7;f.position.z=9;f.prop.visible=true;
  assert.deepEqual(draw(f).visible,[true,false]);
  assert.deepEqual(draw(f,true).visible,[true,true]);
  f.match.players[0].eliminated=true;
  assert.deepEqual(draw(f).visible,[true,true]);
  f.match.players[0].eliminated=false;f.eye.z=0;f.position.z=2;
  assert.deepEqual(draw(f).visible,[true,true]);
});
test('box misses and eye-contained boxes require no target-distance calculation',()=>{
  const f=fixture([0]);f.set.group.add(model(4,9));f.set.equipment.models={};
  const got=draw(f);assert.deepEqual(f.set.group.children.map(m=>m.visible),[false,true]);assert.equal(got.target,0);
});
