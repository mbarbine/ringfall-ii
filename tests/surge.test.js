// tests/surge.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,cleanInput} from "../src/simulation.js";
import {surgeInput,surgeHint} from "../src/surge.js";
import {rushBook} from "../src/breakneck.js";
import {blockParty} from "../src/royal-card.js";

const pair=(seed=123,rules=38)=>createMatch({rules,ids:["chad","mondo"],seed,venue:"dome",opening:"rush",closeStart:true});
const start={run:true,act:"action"};
test("at the close rail under rules 38 the same punch can land or clash with the rival's own attack",()=>{
  for(const [seed,type] of [[1,"punch"],[2,"clash"]]){
    const m=createMatch({rules:38,ids:["chad","dale"],seed,venue:"dome",format:"standard",mode:"singles",
      opening:"rail",closeStart:true,difficulty:"normal"});
    for(let t=0;t<10;t++)step(m,{0:surgeInput(m,cleanInput(t?{}:{act:"punch"}),true)});
    assert.ok(m.events.some(e=>e.slot===0 && e.type===type && e.t===9));
    assert.equal(m.players[1].hp<100,type==="punch");
  }
});
test("a single neutral bell strike reaches the royal opponent and respects manual overrides",()=>{
  for(const act of ["kick","punch","kung","smack"]){
    for(let seed=0;seed<48;seed++){
      const m=createMatch(blockParty({seed,rules:38}));
      for(let t=0;t<=65;t++)step(m,{0:surgeInput(m,cleanInput(t?{}:{act}),true)});
      assert.ok(m.players[0].hits>0,act+" seed "+seed);
    }
    for(const raw of [{guard:true},{x:1},{z:-1},{run:true}]){
      const m=createMatch(blockParty({seed:1,rules:38})),input=cleanInput({act,...raw});
      assert.equal(surgeInput(m,input,true),input);
    }
    const m=createMatch(blockParty({seed:1,rules:38})),input=cleanInput({act});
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


// Current recordings contain the player's ordinary edges and the opt-in bit.
// Collect the bounded live receipt journal as a UI subscriber would.
function authority(seed=123) {
  const m=pair(seed,39),replay=pair(seed,39),receipts=[];
  let serial=0,press=0;
  function advance(raw={},enabled=true) {
    if(raw.act && raw.pressId==null)raw={...raw,pressId:++press};
    const cmd=surgeInput(m,cleanInput(raw,m.version),enabled);
    const wire=cleanInput(JSON.parse(JSON.stringify(cmd)),m.version);
    assert.deepEqual(wire,cmd);
    step(m,[cmd,{}]);step(replay,[wire,{}]);
    for(const receipt of m.players[0].inputReceipts)if(receipt.seq>serial)receipts.push({...receipt});
    serial=m.players[0].inputReceiptSeq;
    assert.deepEqual(m,replay);
    return cmd;
  }
  return {m,replay,receipts,advance};
}
const terminal=rows=>rows.filter(r=>["started","rejected","canceled","expired"].includes(r.status));

test("current ordinary commands reproduce all twenty rush routes and preserve source buttons",()=>{
  const ids=new Set();
  for(const air of [false,true])for(const z of [0,1])
    for(const branch of ["punch","kick","grapple","fly","special"]) {
      const {m,replay,receipts,advance}=authority(),[f,p]=m.players;
      if(branch!=="special")f.hype=replay.players[0].hype=0;
      for(let t=0;t<80;t++) {
        advance(t===0?start:t===2 && air?{act:"jump"}:
          t===4?{act:branch==="special"?"fly":branch,z}:{});
        if(f.flight)ids.add(f.action);
      }
      assert.equal(f.hits,1,JSON.stringify({air,z,branch}));
      assert.ok(p.hp<100);
      const physical=branch==="special"?"fly":branch;
      const launched=terminal(receipts).find(r=>r.act===physical && rushBook[r.move]);
      assert.ok(launched,JSON.stringify({air,z,branch,receipts}));
      assert.equal(launched.pressedAt,5);
      assert.equal(launched.pressId,air?3:2);
      if(air)assert.equal(terminal(receipts).filter(r=>r.act==="jump" && r.status==="started").length,1);
    }
  assert.deepEqual(ids,new Set(Object.keys(rushBook)));
});

test("five rapid Surge hand edges keep five distinct authority starts without replacing each other",()=>{
  const {m,receipts,advance}=authority();
  for(let t=0;t<230;t++)advance(t===0?start:t>=4 && t<9?{act:"punch"}:{});
  const starts=terminal(receipts).filter(r=>r.act==="punch");
  assert.equal(starts.length,5,JSON.stringify(receipts));
  assert.ok(starts.every(r=>r.status==="started"),JSON.stringify(starts));
  assert.equal(new Set(starts.map(r=>r.actionInstance)).size,5);
  assert.deepEqual(starts.map(r=>r.pressedAt),[5,6,7,8,9]);
  assert.deepEqual(starts.map(r=>r.pressId),[2,3,4,5,6]);
  assert.equal(m.players[0].pendingPresses.length,0);
});

test("Guard, retreat, neutral transport and disabling Surge close every owned edge without a ghost launch",()=>{
  for(const cancel of [{guard:true},{x:-1},{neutral:true},"disabled"]) {
    const {m,receipts,advance}=authority();
    advance(start);advance({act:"jump"});advance({act:"punch"});advance({act:"kick"});
    advance(typeof cancel==="string"?{}:cancel,cancel!=="disabled");
    for(let t=0;t<90;t++)advance();
    assert.equal(m.players[0].hits,0,JSON.stringify(cancel));
    for(const id of [2,3,4]) {
      const rows=terminal(receipts).filter(r=>r.pressId===id);
      assert.equal(rows.length,1,JSON.stringify({cancel,id,receipts}));
      assert.equal(rows[0].status,"canceled");
    }
    assert.equal(m.players[0].pendingPresses.length,0);
    assert.equal(m.players[0].surge,undefined);
  }
});

test("a current Surge landing and its mounted beat burst retain their original presses",()=>{
  const {m,replay,receipts,advance}=authority(),[f,p]=m.players;
  p.poise=replay.players[1].poise=0;
  advance(start);advance({act:"fly"});
  for(let i=0;i<70 && !f.confirmed;i++)advance();
  assert.equal(p.mode,"down");
  const at=m.tick+1;
  advance({act:"jump"});advance({act:"punch"});advance({act:"kick"});advance({act:"punch"});
  for(let i=0;i<180;i++)advance();
  const ended=terminal(receipts).filter(r=>r.pressId>=3);
  assert.equal(ended.length,4,JSON.stringify(receipts));
  assert.equal(new Set(ended.map(r=>r.pressId)).size,4);
  assert.ok(ended.every(r=>r.status==="started"),JSON.stringify(ended));
  assert.deepEqual(ended.map(r=>r.pressedAt).toSorted((a,b)=>a-b),[at,at+1,at+2,at+3]);
  assert.equal(ended.find(r=>r.pressId===3).act,"jump");
  assert.equal(ended.find(r=>r.pressId===3).move,"mount");
});

test("only the exact boolean opt-in survives current command normalization",()=>{
  const raw={act:"punch",pressId:7,surge:true};
  assert.equal(cleanInput(raw,39).surge,true);
  for(const surge of [false,1,"true",{},[]])assert.equal(cleanInput({...raw,surge},39).surge,undefined);
  assert.equal(cleanInput(raw,38).surge,undefined);
  assert.equal(cleanInput({...raw,pressedAt:-900,requestedAct:"fly",surgeRelease:true},39).pressedAt,undefined);
});


test("each current Surge landing preserves its button and starts only its requested ground action",()=>{
  for(const [act,id] of Object.entries({punch:"elbow_drop",kick:"leg_drop",jump:"mount",fly:"senton",grapple:"hair_drag"})) {
    const {m,replay,receipts,advance}=authority(),[f,p]=m.players;
    p.poise=replay.players[1].poise=0;
    advance(start);advance({act:"fly"});
    for(let i=0;i<70 && !f.confirmed;i++)advance();
    const at=m.tick+1;
    advance({act});
    for(let i=0;i<45 && f.mode!=="mat";i++)advance();
    assert.equal(f.mode,"mat",JSON.stringify({act,receipts}));
    assert.equal(f.matPlay.id,id);
    const receipt=terminal(receipts).find(r=>r.pressId===3);
    assert.equal(receipt.status,"started");
    assert.equal(receipt.act,act);
    assert.equal(receipt.pressedAt,at);
  }
});

test("rules 39 settle both sides of a rail trade in the same contact frame",()=>{
  const m=createMatch({rules:39,ids:["chad","dale"],seed:2,venue:"dome",format:"standard",
    mode:"singles",opening:"rail",closeStart:true,difficulty:"normal"});
  for(let t=0;t<10;t++)step(m,{0:surgeInput(m,cleanInput(t?{}:{act:"punch"}),true)});
  assert.deepEqual(m.events.filter(e=>e.type==="punch" && e.t===9).map(e=>e.slot).sort(),[0,1]);
  assert.ok(m.players.every(f=>f.hp<100));
});

test("a rules 39 assisted royal opener has exactly one physical receipt and reaches contact",()=>{
  for(const act of ["kick","punch","kung","smack"]) {
    for(let seed=0;seed<48;seed++) {
      const m=createMatch(blockParty({seed,rules:39}));
      for(let t=0;t<=65;t++)step(m,{0:surgeInput(m,cleanInput(t?{}:{act,pressId:7}),true)});
      const starts=terminal(m.players[0].inputReceipts).filter(r=>r.pressId===7);
      const label=act+" seed "+seed;
      assert.equal(starts.length,1,label);
      assert.equal(starts[0].act,act,label);
      assert.equal(starts[0].pressedAt,1,label);
      assert.equal(starts[0].status,"started",label);
      assert.ok(m.players[0].hits>0,label);
    }
    for(const raw of [{guard:true},{x:1},{z:-1},{run:true},{off:true}]) {
      const m=createMatch(blockParty({seed:1,rules:39}));
      step(m,[surgeInput(m,cleanInput({act,...raw}),!raw.off),{}]);
      assert.equal(m.players[0].surge,undefined);
    }
  }
});
