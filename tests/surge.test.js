// tests/surge.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,cleanInput} from "../src/simulation.js";
import {surgeInput,surgeHint} from "../src/surge.js";
import {rushBook} from "../src/breakneck.js";
import {blockParty} from "../src/royal-card.js";

const pair=(seed=123)=>createMatch({ids:["chad","mondo"],seed,venue:"dome",opening:"rush",closeStart:true});
const start={run:true,act:"action"};
test("at the close rail the same punch can land or clash with the rival's own attack",()=>{
  for(const [seed,type] of [[1,"punch"],[2,"clash"]]){
    const m=createMatch({ids:["chad","dale"],seed,venue:"dome",format:"standard",mode:"singles",
      opening:"rail",closeStart:true,difficulty:"normal"});
    for(let t=0;t<10;t++)step(m,{0:surgeInput(m,cleanInput(t?{}:{act:"punch"}),true)});
    assert.ok(m.events.some(e=>e.slot===0 && e.type===type && e.t===9));
    assert.equal(m.players[1].hp<100,type==="punch");
  }
});
test("a single neutral bell strike reaches the royal opponent and respects manual overrides",()=>{
  for(const act of ["kick","punch","kung","smack"]){
    for(let seed=0;seed<48;seed++){
      const m=createMatch(blockParty({seed}));
      for(let t=0;t<=65;t++)step(m,{0:surgeInput(m,cleanInput(t?{}:{act}),true)});
      assert.ok(m.players[0].hits>0,act+" seed "+seed);
    }
    for(const raw of [{guard:true},{x:1},{z:-1},{run:true}]){
      const m=createMatch(blockParty({seed:1})),input=cleanInput({act,...raw});
      assert.equal(surgeInput(m,input,true),input);
    }
    const m=createMatch(blockParty({seed:1})),input=cleanInput({act});
    assert.equal(surgeInput(m,input,false),input);
    play(m);
    assert.equal(surgeInput(m,input,true),input);
  }
});

function play(m,raw={},enabled=true) {
  const cmd=surgeInput(m,cleanInput(raw),enabled);
  assert.deepEqual(cmd,cleanInput(cmd));
  step(m,[cmd,{}]);
  return cmd;
}
test("four lanes and five attacks connect using only ordinary replay inputs",()=>{
  const ids=new Set();
  for(const air of [false,true])for(const z of [0,1])
    for(const branch of ["punch","kick","grapple","fly","special"]) {
      const m=pair(),replay=pair(),[f,p]=m.players;
      if(branch!=="special")f.hype=replay.players[0].hype=0;
      for(let t=0;t<80;t++) {
        const raw=t===0?start:t===2 && air?{act:"jump"}:
          t===4?{act:branch==="special"?"fly":branch,z}:{};
        const cmd=play(m,raw);
        step(replay,[cmd,{}]);
        if(f.flight)ids.add(f.action);
      }
      assert.equal(f.hits,1,JSON.stringify({air,z,branch}));
      assert.ok(p.hp<100);
      assert.deepEqual(m,replay);
    }
  assert.deepEqual(ids,new Set(Object.keys(rushBook)));
});

test("guard, steering away and other actions cancel without swallowing ordinary inputs",()=>{
  for(const raw of [{guard:true},{x:-1},{act:"dodge"},{act:"taunt"}]) {
    const m=pair();
    play(m,start);
    const input=cleanInput(raw);
    assert.equal(surgeInput(m,input,true),input);
    assert.equal(play(m).run,false);
  }
  const m=pair(),cmd=cleanInput(start);
  assert.equal(surgeInput(m,cmd,false),cmd);
  assert.equal(surgeHint(m,false),"");
  play(m,start);
  play(m,{},false);
  assert.equal(play(m).run,false);
  for(const change of [{mode:"training"},{mode:"tag"}]) {
    Object.assign(m.options,change);
    assert.equal(surgeInput(m,cmd,true),cmd);
  }
});

test("a confirmed fall buffers one chosen mat move through recovery",()=>{
  for(const [act,id] of Object.entries({punch:"elbow_drop",kick:"leg_drop",jump:"mount",fly:"senton",grapple:"hair_drag"})) {
    const m=pair(),[f,p]=m.players;
    p.poise=0;
    play(m,start);
    play(m,{act:"fly"});
    for(let i=0;i<60 && !f.confirmed;i++)play(m);
    assert.equal(p.mode,"down");
    play(m,{act});
    assert.match(surgeHint(m,true),/queued/);
    for(let i=0;i<40 && f.mode!=="mat";i++)play(m);
    assert.equal(f.mode,"mat",act);
    assert.equal(f.matPlay.id,id);
  }
});

test("seeded neutral calls vary, respect cooldown and cannot auto-spend hype",()=>{
  const launches=new Set();
  for(let seed=1;seed<=12;seed++){
    const m=pair(seed),[f,p]=m.players;
    play(m,start);
    for(let i=0;i<45 && !f.flight;i++)play(m);
    launches.add(f.action);
    assert.equal(f.hype,75);
    for(let i=0;i<50;i++)play(m);
    Object.assign(f,{mode:"ready",x:-1.7});
    Object.assign(p,{mode:"ready",x:1.7});
    const cmd=cleanInput(start);
    assert.equal(surgeInput(m,cmd,true),cmd);
    m.tick+=120;
    assert.equal(surgeInput(m,cmd,true).act,null);
  }
  assert.equal(launches.size,3);
});

test("a roll or a guard cancels the follow-up and a late tap stays a normal command",()=>{
  for(const reason of ["wake","guard","late"]) {
    const m=pair(),[f,p]=m.players;
    p.poise=0;
    play(m,start);
    play(m,{act:"fly"});
    for(let i=0;i<60 && !f.confirmed;i++)play(m);
    assert.equal(p.mode,"down");
    if(reason==="late") {
      for(let i=0;i<30;i++)play(m);
      const kick=cleanInput({act:"kick"});
      assert.equal(surgeInput(m,kick,true),kick);
    } else {
      play(m,{act:"kick"});
      if(reason==="wake")p.wake=true;
      const cancel=cleanInput({guard:reason==="guard"});
      assert.equal(surgeInput(m,cancel,true),cancel);
      assert.doesNotMatch(surgeHint(m,true),/queued/);
    }
  }
});

test("near finishers, interrupted approaches and older rules keep normal controls",()=>{
  for(const reason of ["near","stun","older","outside","stamina"]) {
    const m=pair(),[f,p]=m.players;
    if(reason==="near")f.x=p.x-1.5;
    if(reason==="stun"){play(m,start);f.mode="stun";}
    if(reason==="older")m.version=37;
    if(reason==="outside")p.outside=!f.outside;
    if(reason==="stamina")f.stamina=10;
    const input=cleanInput(reason==="stun"?{act:"kick"}:start);
    assert.equal(surgeInput(m,input,true),input);
    assert.equal(surgeHint(m,true),"");
  }
});
