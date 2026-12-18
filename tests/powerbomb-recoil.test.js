import test from "node:test";
import assert from "node:assert/strict";
import {powerbombRecoil,powerbombReceiverScale} from "../src/powerbomb-recoil.js";

const strike={type:"throw",move:"powerbomb",outcome:"hit",attacker:0,side:-1,t:80};
const stable={mode:"ready",slot:0,speed:0};
test("the powerbomb accent leads in, absorbs after contact, and returns to neutral on a fixed tick",()=>{
  const load={...stable,mode:"throw",action:"powerbomb",age:49,duration:50};
  assert.ok(powerbombRecoil(load,{version:39,tick:79,events:[]})>.9);
  assert.equal(powerbombRecoil({...load,releaseMove:{escape:true}},{version:39,tick:79,events:[]}),0);
  const frames=[0,5,13,19].map(age=>({version:39,tick:80+age,events:[strike]}));
  const readings=frames.map(m=>powerbombRecoil(stable,m));
  assert.equal(readings[0],1);
  assert.ok(readings[1]>.5);assert.ok(readings[2]<-.1);assert.equal(readings[3],0);
  assert.deepEqual(frames.toReversed().map(m=>powerbombRecoil(stable,m)),readings.toReversed());
  for(const f of [{...stable,guard:true},{...stable,speed:1},{...stable,mode:"grip"},{...stable,slot:1}])
    assert.equal(powerbombRecoil(f,frames[0]),0);
  assert.equal(powerbombRecoil(stable,{...frames[0],version:38}),0);
});
test("receiver settling applies only to a confirmed powerbomb, with the recorded side favored",()=>{
  assert.equal(powerbombReceiverScale(strike,-1),1.36);
  assert.equal(powerbombReceiverScale(strike,1),1.17);
  assert.equal(powerbombReceiverScale({...strike,outcome:"miss"},-1),1);
  assert.equal(powerbombReceiverScale({...strike,move:"suplex"},-1),1);
  assert.equal(powerbombReceiverScale(null,-1),1);
});
