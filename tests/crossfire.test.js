// tests/crossfire.test.js
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import test from "node:test";
import {createMatch,step} from "../src/simulation.js";
import {moves,roster} from "../src/league.js";
import {strikes,throws} from "../src/spotbook.js";
import {opening,crossfireStrikes,crossfireThrows} from "../src/crossfire.js";
import {commitStep,leadStep} from "../src/fight-sense.js";
import {hudLimit} from "../src/framing.js";

test("both seats can answer a plain block once before the reply expires",()=>{
  for(const slot of [0,1]) {
    const m=createMatch({seed:4005});
    m.players[0].x=-.49;m.players[1].x=.49;
    const a=m.players[slot],b=m.players[1-slot];
    for(let i=1;i<=50;i++) {
      step(m,{[slot]:{act:m.events[0]?.t===m.tick?"punch":null,guard:!m.events.length},
        [1-slot]:{act:i===1?"punch":null}});
      if(m.events[0]?.t===m.tick)assert.deepEqual(opening(m,a,b),{ticks:26,blocked:true});
    }
    assert.deepEqual(m.events.map(e=>e.outcome),["block","hit"]);
    assert.equal(m.events[1].attacker,slot);
    assert.equal(m.events[1].riposte,true);
    assert.equal(opening(m,a,b),undefined);
  }
});

test("a reply expires after 26 ticks and cannot stack on specialist defenses or survive a grip",()=>{
  const m=createMatch({seed:4006}),[a,b]=m.players;
  const beat={t:1,slot:1,target:0,attacker:1,defender:0,type:"miss",outcome:"short"};
  m.tick=27;m.events=[beat];
  assert.deepEqual(opening(m,a,b),{ticks:0,blocked:false});
  m.tick++;
  assert.equal(opening(m,a,b),undefined);
  m.tick=5;
  for(const key of ["inside","weave","brokenGuard","mat"]){
    m.events=[{...beat,[key]:true}];
    assert.equal(opening(m,a,b),undefined,key);
  }
  m.events=[beat,{type:"grip",slot:0,target:1,t:4}];
  assert.equal(opening(m,a,b),undefined);
  m.events=[beat];m.version=27;
  assert.equal(opening(m,a,b),undefined);
});

test("a neutral step commits once while a directional override and running stay manual",()=>{
  const m=createMatch({seed:729}),[a,b]=m.players;
  Object.assign(a,{x:-.59,z:0});Object.assign(b,{x:.59,z:0,vz:4});
  const cmd={x:0,z:0,act:"punch"};
  a.action="jab";
  const plan=leadStep(m,a,b,moves.jab);
  assert.ok(plan.angle<Math.PI/2 && plan.angle>=Math.PI/2-.145);
  assert.ok(plan.travel>0 && plan.travel<=.38);
  for(const opts of [{x:1},{z:-1},{guard:true},{run:true}]) {
    commitStep(m,a,b,{...cmd,...opts},false);
    assert.ok(!a.stepIn);
  }
  a.action=null;
  step(m,{0:cmd,1:{}});
  const locked=structuredClone(a.stepIn);
  assert.ok(locked);
  b.z=-.33;b.vz=-3;
  for(let i=0;i<5;i++){
    step(m,{0:{},1:{z:-1}});
    assert.deepEqual(a.stepIn,locked);
  }
});

test("each discipline has four distinct new strikes and a release, gated to rules 28",()=>{
  const keys=[...crossfireStrikes.flat(),...crossfireThrows.flat()].map(row=>row[0]);
  assert.equal(new Set(keys).size,20);
  for(const id of keys)assert.equal((strikes[id]??throws[id]).since,28,id);
});

test("the live camera keeps a larger top margin in short and team views",()=>{
  assert.ok(hudLimit(640,false,false)<hudLimit(1080,false,false));
  assert.ok(hudLimit(720,true,true)<hudLimit(720,true,false));
  assert.equal(hudLimit(0,false,true),.51);
});

// Recorded from the original 0.28.0 checkout, including RNG, events and both fighters.
test("rules 27 finish with the exact prior singles and Brawl state",()=>{
  for(const [format,hash] of [
    ["standard","00420c46e96d9caa71d4a4ce5de2b07eae67763b684f698ba6668e9187f1be88"],
    ["brawl","7bed9e4072ab29fbb303d57971add12ef61043bb32915030572098c2f5789c1b"]
  ]) {
    const m=createMatch({seed:98312,rules:27,format,venue:"yard",difficulty:"hard"});
    while(!m.result && m.tick<54000)step(m);
    assert.ok(m.result);
    assert.equal(createHash("sha256").update(JSON.stringify(m)).digest("hex"),hash,format);
  }
});

// Use the ordinary command path. A clean link can still be defended at any beat.
test("the neutral Punch, Punch, Kick sequence works from both seats across the roster",()=>{
  for(const format of ["standard","brawl"]) {
    let pair=0,attempts=0,bonuses=0;
    for(const f of roster)for(const p of roster) {
      if(f===p)continue;
      for(const slot of [0,1])for(const guard of [false,true]) {
        const ids=slot?[p.id,f.id]:[f.id,p.id];
        const m=createMatch({rules:28,seed:2034+pair,format,ids});
        m.players[0].x=-.55;m.players[1].x=.55;
        for(let t=0;t<96;t++) {
          const act=t===0 || t===24?"punch":t===48?"kick":undefined;
          step(m,{[slot]:{act},[1-slot]:{guard}});
        }
        const events=m.events.filter(e=>e.attacker===slot && e.outcome);
        const label=[format,f.id,p.id,slot,guard].join("/");
        const bonus=events.some(e=>e.pressure===3);
        if(guard) {
          assert.ok(events.some(e=>e.outcome==="block" || e.type==="parry"),label);
          assert.ok(!bonus,label);
        } else {
          assert.equal(events.filter(e=>e.outcome==="hit").length,3,label);
          if(format==="standard")assert.ok(bonus,label);
          if(bonus)bonuses++;
          attempts++;
        }
      }
      pair++;
    }
    console.log(format,attempts,"clean three-hit sequences and matched defenses,",bonuses,"Aftershocks");
  }
});
