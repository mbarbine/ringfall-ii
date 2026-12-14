// tests/crowd-attention.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {crowdAttention,fanResponse,crowdCueLimit} from "../src/crowd.js";
import {terracePose} from "../src/terrace.js";
import {createMatch} from "../src/simulation.js";

test("crowd attention follows visible setups and ignores future replay outcomes",()=>{
  const m=createMatch({rules:25,seed:71}),original=structuredClone(m);
  m.tick=100;m.players[1].mode="carrier";
  const waiting=crowdAttention(m);
  assert.equal(waiting.anticipation,.55);
  assert.equal(waiting.x,m.players[1].x);
  m.events.push({t:120,n:1,type:"signature",slot:0,target:1});
  assert.deepEqual(crowdAttention(m),waiting,"Unplayed impacts cannot excite the crowd");
  m.players[1].mode=original.players[1].mode;
  m.events=[];m.pin={attacker:0,defender:1,age:90};
  assert.equal(crowdAttention(m).anticipation,.65);
});

test("impact reactions propagate to distant rows instead of starting in unison",()=>{
  const event={t:100,n:1,kind:"impact",power:1,x:0,z:0};
  const frame={tick:112,anticipation:0,cues:[event]};
  const near=fanResponse(frame,{x:0,z:2,row:0},0);
  const far=fanResponse(frame,{x:0,z:20,row:2},0);
  assert.ok(near.strength>0);
  assert.equal(far.strength,0);
  assert.ok(fanResponse({...frame,tick:160},{x:0,z:20,row:2},0).strength>0);
  assert.notDeepEqual(fanResponse({...frame,tick:130},{x:0,z:2,row:0},1),
    fanResponse({...frame,tick:130},{x:0,z:2,row:0},3));
});

test("individual cooldown suppresses repeated small hits and a major event can interrupt",()=>{
  const first={t:100,n:1,kind:"strike",power:.26,x:0,z:0};
  const second={...first,t:110,n:2};
  const frame={tick:125,anticipation:0,cues:[second,first]},seat={x:0,z:0,row:0};
  assert.equal(fanResponse(frame,seat,0).event,1);
  frame.cues[0]={...second,kind:"nearfall",power:1};
  assert.equal(fanResponse(frame,seat,0).event,2);
});

test("crowd computation is bounded and seeking back produces the same individual poses",()=>{
  const m=createMatch({rules:25,seed:73});m.tick=200;
  m.events=Array.from({length:1000},(_,i)=>({t:170+i%31,n:i,type:"punch",slot:0,target:1}));
  const before=structuredClone(m),frame=crowdAttention(m);
  assert.equal(frame.cues.length,crowdCueLimit);
  const seat={x:7,z:-3,row:1};
  const first=fanResponse(frame,seat,3.7);
  crowdAttention({...m,tick:100},frame);
  assert.deepEqual(fanResponse(crowdAttention(m,frame),seat,3.7),first);
  assert.deepEqual(m,before);
});

test("count, rally, missed landing and nearby hardware have distinct bounded gestures",()=>{
  const poses=[];
  for(const kind of ["count","rally","nearfall","miss","gear","flight"]) {
    const cue={kind,strength:.8,anticipation:.4,near:.8};
    const pose=terracePose(3.2,2,.35,.8,.8,0,0,false,{},cue);
    assert.ok(Object.values(pose).every(Number.isFinite));
    assert.ok(Math.abs(pose.lean)<=.42);
    assert.ok(pose.leftForward<=2.6 && pose.rightForward<=2.6);
    poses.push(pose);
    assert.deepEqual(terracePose(0,2,.35,.8,.8,0,0,true,{},cue),
      terracePose(100,2,.35,.8,.8,0,0,true,{},cue));
  }
  assert.notDeepEqual(poses[0],poses[1]);
  assert.notDeepEqual(poses[1],poses[2]);
  assert.notDeepEqual(poses[2],poses[4]);
});
