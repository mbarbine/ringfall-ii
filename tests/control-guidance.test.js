// tests/control-guidance.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {guidance} from "../src/controls.js";
import {gripTicks} from "../src/chain.js";
import {arcs} from "../src/infighting.js";

const keys={KeyJ:"punch",KeyK:"kick",KeyL:"grapple",KeyE:"action",KeyU:"throw"};
const inputs=(slot,command={},reply={})=>slot?[reply,command]:[command,reply];
function pair(slot=0,options={}) {
  const m=createMatch({mode:"online",rules:39,seed:77,...options});
  const f=m.players[slot],p=m.players[1-slot];
  Object.assign(f,{x:-.55,z:0,angle:Math.PI/2});
  Object.assign(p,{x:.55,z:0,angle:-Math.PI/2});
  const play=(command={},reply={})=>step(m,inputs(slot,command,reply));
  const until=(condition,limit=180)=>{
    for(let n=0;n<limit && !condition();n++)play();
    assert.ok(condition(),"expected the real simulation transition within "+limit+" ticks");
  };
  const cue=()=>guidance(m,f,keys).cue;
  return {m,f,p,play,until,cue};
}

test("ordinary grip guidance changes from acquisition to a secured tie at the release boundary",()=>{
  for(const slot of [0,1]) {
    const {m,f,p,play,until,cue}=pair(slot);
    play({act:"grapple"});
    assert.equal(f.mode,"grip");assert.equal(p.mode,"held");
    assert.match(cue(),/^Securing grip/);
    assert.doesNotMatch(cue(),/Tie-up secured/);
    until(()=>m.tick===f.claspAt+gripTicks(m)-1);
    assert.match(cue(),/^Securing grip/);
    play();
    assert.match(cue(),/^Tie-up secured/);
    assert.match(cue(),/Punch hand · Kick knee · Throw or Action/);
    const advice=guidance(m,f,keys);
    assert.deepEqual([advice.action,advice.grab,advice.punch,advice.kick],["Throw","Release","Punch","Knee"]);
  }
});

test("each grip lesson keeps its next required action visible",()=>{
  for(const [drill,next] of [["wreckage",/Lift \/ Gear/],["switch",/Dodge to switch/],
    ["pressure",/Dodge to switch/],["corner",/Corner/],["whip",/Run \+ Grab/],
    ["throw",/Throw or Action · Then cover/]]) {
    const {m,f,play,until,cue}=pair(0,{mode:"training",drill});
    play({act:"grapple"});until(()=>m.tick===f.gripReadyAt);
    assert.equal(guidance(m,f,keys).gripLesson,true,drill);
    assert.match(cue(),/^Tie-up secured/);assert.match(cue(),next,drill);
    if(["switch","pressure"].includes(drill)) {
      play({act:"dodge"});until(()=>f.rear && f.mode==="grip" && m.tick>=(f.gripReadyAt??0));
      assert.match(cue(),/^Rear control/);
      assert.match(cue(),drill==="pressure"?/Guard \+ Action to hold/:/bridging suplex/);
    }
  }
});

test("the inside lesson keeps live hit counts and teaches the actual chain finish",()=>{
  const {m,f,play,until,cue}=pair(0,{mode:"training",drill:"inside"});
  play({act:"grapple"});until(()=>m.tick===f.gripReadyAt);
  assert.match(cue(),/Tie-up secured · Link three hits with Punch or Kick/);
  for(const [index,act] of ["punch","kick","punch"].entries()) {
    play({act,pressId:index+2});
    assert.equal(f.mode,"grip");assert.ok(f.inside);
    assert.equal(f.inside.chain,index+1);
    assert.match(cue(),new RegExp("Inside "+(index+1)+"/3"));
    assert.doesNotMatch(cue(),/Guard \+ (Punch|Kick)/);
    until(()=>f.hits===index+1);
    assert.match(cue(),new RegExp("Inside "+(index+1)+"/3"));
    if(index<2) {
      until(()=>!f.inside);
      assert.equal(f.insideLink.chain,index+1);
      assert.match(cue(),new RegExp("Inside "+(index+1)+"/3 · Punch or Kick to link"));
    }
  }
  assert.equal(f.gripLink,"inside");
  assert.match(cue(),/Inside 3\/3 · Throw or Action for the chain finish/);
  play({act:"throw",pressId:5});
  until(()=>f.mode==="throw");
  assert.equal(f.insideFinish,true);
  assert.equal(guidance(m,f,keys).tie,undefined);
  assert.doesNotMatch(cue(),/Inside [123]\/3|Link three|Tie-up secured/);
  until(()=>!!m.result);
  assert.equal(m.result.method,"Drill complete");
  assert.equal(f.hits,4);
});

test("expired and released inside links stop advertising stale chain progress",()=>{
  for(const slot of [0,1])for(const release of [false,true]) {
    const {m,f,p,play,until,cue}=pair(slot);
    play({act:"grapple"});until(()=>m.tick===f.gripReadyAt);
    play({act:"punch"});until(()=>!f.inside);
    assert.equal(f.hits,1);assert.equal(f.insideLink.chain,1);
    assert.match(cue(),/Inside 1\/3/);
    if(release) {
      play({act:"grapple"});
      assert.notEqual(f.mode,"grip");assert.notEqual(p.mode,"held");
      assert.equal(guidance(m,f,keys).tie,undefined);
    }else {
      const expires=f.insideLink.until;
      until(()=>m.tick>expires);
      assert.equal(f.mode,"grip");
      assert.match(cue(),/^Tie-up secured/);
    }
    assert.doesNotMatch(cue(),/Inside 1\/3|chain finish/);
  }
});

test("held defenders retain escape and timed counter cues during an inside strike",()=>{
  for(const slot of [0,1]) {
    const {m,f,p,play,until,cue}=pair(slot);
    play({act:"grapple"});until(()=>p.age===5);
    const advice=()=>guidance(m,p,keys);
    assert.equal(advice().cue,"Tap to escape · Guard + Grab to reverse");
    assert.deepEqual([advice().action,advice().grab],["Escape","Counter"]);
    until(()=>m.tick===f.gripReadyAt);
    assert.equal(advice().cue,"Tap to escape · Release between taps");
    assert.equal(advice().grab,"Escape");
    play({act:"punch"},{guard:true});
    assert.equal(advice().cue,"Guard the strike · Tap to escape");
    const contact=f.inside.t+arcs[f.inside.id].contact;
    while(m.tick<contact)play({},{guard:true});
    assert.equal(f.inside.outcome,"block");
    assert.equal(advice().cue,"Grab now · Guard + Grab takes control");
    assert.equal(advice().counter,true);
    assert.match(cue(),/Blocked · Punch or Kick to restart/);
    assert.doesNotMatch(cue(),/Inside [123]\/3/);
  }
});
