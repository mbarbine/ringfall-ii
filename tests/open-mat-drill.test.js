import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step,stepMountPractice} from "../src/simulation.js";
import {openMatSeat,openMatPartner} from "../src/open-mat-drill.js";
import {freeMountCue} from "../src/free-mount.js";

function make(mode) {
  const m=createMatch({rules:39,ids:["chad","dale"],mode:"training",drill:"mat",closeStart:true});
  const player=openMatSeat(mode),[rider,defender]=m.players;
  const update=command=>{
    const original=JSON.stringify(m);
    const partner=openMatPartner(m,mode);
    assert.equal(JSON.stringify(m),original,"Partner read changed the match");
    stepMountPractice(m,{[player]:command??{},[1-player]:partner});
  };
  function until(predicate,cmd,limit=180) {
    for(let i=0;i<limit&&!predicate();i++)update(cmd);
    assert.ok(predicate(),mode+" did not reach the requested phase");
  }
  return {m,rider,defender,update,until,player};
}
const mounted=ex=>ex.rider.mode==="mat" && ex.rider.matPlay?.freestyle;
const pitched=ex=>!!ex.rider.matPlay?.freeStrike;
const contact=ex=>ex.m.events.filter(e=>e.mat&&/^mat_(left|right|body_hook)$/.test(e.move??"")&&e.outcome);

test("Defend uses the actual bottom seat; its partner attacks on observed openings and can be escaped",()=>{
  const ex=make("defend");
  assert.equal(ex.player,1);
  ex.until(()=>mounted(ex),{guard:true});
  ex.until(()=>pitched(ex),{guard:true});
  assert.match(freeMountCue(ex.m,1),/Hold Guard/);
  ex.until(()=>contact(ex).length>=2,{guard:true});
  assert.deepEqual(contact(ex).slice(0,2).map(e=>[e.attacker,e.defender,e.outcome,e.zone]),
    [[0,1,"block","head"],[0,1,"block","body"]]);
  assert.match(freeMountCue(ex.m,1),/Escape opening/);
  ex.update({act:"grapple"});
  assert.ok(ex.m.events.some(e=>e.mat&&e.type==="escape"));
  assert.notEqual(ex.rider.mode,"mat");
});

test("Guarding and escaping partners differ without reading the player's next action",()=>{
  for(const mode of ["passive","guard","escape"]) {
    const ex=make(mode);
    assert.equal(ex.player,0);
    ex.update({act:"punch",guard:true});
    ex.until(()=>mounted(ex));
    if(mode==="escape") {
      ex.update({act:"grapple"});
      assert.ok(ex.rider.matPlay?.freeHold);
      ex.update();
      assert.ok(ex.m.events.some(e=>e.type==="escape"&&e.mat));
      continue;
    }
    ex.update({act:"punch"});
    ex.until(()=>contact(ex).length>0);
    assert.equal(contact(ex)[0].outcome,mode==="guard"?"block":"hit");
  }
});

test("the partner policy refuses released rules, normal matches, and other drills",()=>{
  for(const opts of [{rules:38,mode:"training",drill:"mat"},{rules:39,mode:"singles"},
    {rules:39,mode:"training",drill:"apron"}]) {
    const m=createMatch({ids:["chad","dale"],...opts}),ref=createMatch({ids:["chad","dale"],...opts});
    assert.deepEqual(openMatPartner(m,"defend"),{});
    stepMountPractice(m,{0:{},1:{}});step(ref,{0:{},1:{}});
    assert.deepEqual(m,ref);
  }
});

test("the default Gym spawn still recognizes Jump as Cover but the displayed mount command pounces",()=>{
  const cover=make("passive");
  cover.update({act:"jump"});
  assert.equal(cover.rider.mode,"cover");
  const pounce=make("passive");
  assert.match(freeMountCue(pounce.m),/Guard \+ Punch/);
  pounce.update({act:"punch",guard:true});
  assert.equal(pounce.rider.action,"mount");
});
