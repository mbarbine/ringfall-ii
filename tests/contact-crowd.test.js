import test from "node:test";
import assert from "node:assert/strict";
import {contactPose} from "../src/response.js";
import {crowdAttention,fanResponse} from "../src/crowd.js";

test("head recoil leads body loading and mirrors across strike sides",()=>{
  const hit={zone:"head",accent:"snap",side:1,duration:16,impulse:1};
  const pose=(age,extras={})=>contactPose({...hit,...extras},age,39);
  assert.equal(pose(-1),null);
  assert.ok(pose(2).nod<contactPose(hit,2,38).nod);
  assert.equal(pose(2).whip,-pose(2,{side:-1}).whip);
  assert.ok(pose(7,{zone:"leg"}).sink>pose(7).sink);
  assert.ok(pose(7,{zone:"body"}).spine>pose(2,{zone:"body"}).spine);
  assert.equal(pose(29),null);
});

test("seat allegiance follows the selected impact through a follow-up and rewind",()=>{
  const frame={},read={},seat={x:0,z:1,row:0};
  const m={players:[seat,seat],events:[
    {t:10,type:"surface",slot:0,target:1},
    {t:19,type:"punch",slot:1,target:0}
  ]};
  const sample=tick=>fanResponse(crowdAttention({...m,tick},frame),seat,0,read).cue;
  assert.equal(sample(30).target,1);
  assert.equal(sample(5),null);
  assert.equal(sample(30).type,"surface");
});
