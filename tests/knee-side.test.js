// tests/knee-side.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {Object3D,Quaternion,Vector3} from "three";
import {correctKneeSide,kneeSide} from "../src/knee-hinge.js";

// A standing leg built from the rig's bind shape: thigh and shin hang
// straight down from the hip in 0.45 m links. Rotating the thigh one
// way and the shin part-way back leaves the leg near full extension
// with the knee on one side of the hip-to-ankle line or the other.
function standingLeg(thighTurn,shinTurn){
  const pivot=new Object3D();
  const upper=new Object3D();
  upper.position.set(.15,.95,0);
  const lower=new Object3D();
  lower.position.set(0,-.45,0);
  const tip=new Object3D();
  tip.position.set(0,-.45,0);
  upper.add(lower);
  lower.add(tip);
  pivot.add(upper);
  upper.rotation.x=thighTurn;
  lower.rotation.x=shinTurn;
  const actor={pivot,rest:new Map([[tip,new Quaternion()]]),
    transition:{action:"idle",age:0},timing:null,kickingSide:null,contacts:[],bones:{}};
  const foot={side:1,leg:{upper,lower,tip,first:.45,second:.45}};
  pivot.updateWorldMatrix(true,true);
  return {actor,foot,upper,tip};
}
const place=bone=>bone.getWorldPosition(new Vector3());

test("a knee behind the hip-to-ankle line is refit to the anatomical side",()=>{
  const {actor,foot,upper,tip}=standingLeg(.55,-.35);
  const hip=place(upper),ankle=place(tip);
  const before=kneeSide(actor,foot);
  assert.ok(before!==null && before<-.03,`expected a clearly wrong-side knee, got ${before}`);
  assert.equal(correctKneeSide(actor,foot,10),true);
  const after=kneeSide(actor,foot);
  assert.ok(after!==null && after>0,`expected the knee in front of the line, got ${after}`);
  assert.ok(place(upper).distanceTo(hip)<1e-9,"the hip must not move");
  assert.ok(place(tip).distanceTo(ankle)<1e-9,"the ankle must not move");
});

test("a knee folded the right way is left exactly as posed",()=>{
  const {actor,foot,upper}=standingLeg(-.55,.35);
  const before=kneeSide(actor,foot);
  assert.ok(before!==null && before>.03,`expected a clearly right-side knee, got ${before}`);
  const knee=place(upper.children[0]);
  assert.equal(correctKneeSide(actor,foot,10),false);
  assert.ok(place(upper.children[0]).distanceTo(knee)<1e-9,"the knee must not move");
});
