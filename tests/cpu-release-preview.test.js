// tests/cpu-release-preview.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {bot,cleanInput,createMatch,step} from "../src/simulation.js";
import {changeLevel} from "../src/tactics.js";
import {changeLevel as legacyChangeLevel} from "../src/legacy/rules30/src/tactics.js";
import {gripThrow} from "../src/grip-intent.js";
import {moves} from "../src/league.js";
import {throwChoice} from "../src/movebook.js";

const pairs=[["chad","dale"],["wrecking_ball","gil"],["chelsea","atlas"]];
function tie(ids,seat,seed) {
  const m=createMatch({rules:39,mode:"online",ids,seed,difficulty:"hard"});
  const [a,b]=m.players;
  Object.assign(a,{x:-.55,z:0,angle:Math.PI/2});
  Object.assign(b,{x:.55,z:0,angle:-Math.PI/2});
  step(m,seat?[{},{act:"grapple",pressId:1}]:[{act:"grapple",pressId:1},{}]);
  const f=m.players[seat];
  assert.equal(f.mode,"grip");
  while(m.tick<f.gripReadyAt)step(m,[{},{}]);
  return m;
}
const controls=[[0,0],[0,-1],[1,0],[0,1],[-1,0]];

// Inspect real bot inputs on the next authority tick, then let step() create
// and sanitize those inputs itself. This catches loss of the CPU selector flag.
test("rules33 CPU release preview is the move paid and committed by bot-to-step in both seats",()=>{
  let committed=0,remapped=0;
  const identities=new Set();
  for(const ids of pairs)for(const seat of [0,1])for(let seed=1;seed<=24;seed++) {
    const m=tie(ids,seat,seed),next=structuredClone(m);
    next.tick++;
    const f=next.players[seat],p=next.players[1-seat],cmd=bot(next,f);
    if(cmd?.act!=="throw" || cmd.cpu!==true)continue;
    assert.equal(cleanInput(cmd).cpu,undefined);
    const expected=gripThrow(next,f,p,cmd),cost=moves[expected].staminaCost;
    if(expected!==throwChoice(f.id,{...cmd,act:"action"}))remapped++;
    const before=m.players[seat].stamina,throws=m.players[seat].throws;
    step(m,{[1-seat]:{}});
    const actual=m.players[seat];
    assert.equal(actual.mode,"throw",JSON.stringify({ids,seat,seed,cmd,refusal:actual.actionRefusal}));
    assert.equal(actual.action,expected);
    assert.equal(m.players[1-seat].mode,"thrown");
    assert.ok(Math.abs(before-actual.stamina-cost)<1e-9);
    assert.equal(actual.throws,throws+1);
    assert.equal(actual.recentThrows.at(-1),expected);
    identities.add(expected);committed++;
  }
  assert.ok(committed>=12,`Only ${committed} selected release paths were exercised`);
  assert.ok(remapped>0,"The actual weighted neutral mapping must be exercised");
  assert.ok(identities.size>2);
  console.log(`${committed} real bot-to-step releases, ${identities.size} moves, ${remapped} weighted remaps`);
});

test("rules33 release scoring filters actual costs, leaves unaffordable ties alone and does not mutate state",()=>{
  let refused=0,affordable=0,legacyMismatch=0;
  for(const ids of pairs)for(const seat of [0,1])for(const seed of [1,17,77]) {
    const original=tie(ids,seat,seed);
    for(const stamina of [0,14,21,35,100]) {
      const m=structuredClone(original),f=m.players[seat],p=m.players[1-seat];
      f.stamina=stamina;
      const before=structuredClone(m),cmd=changeLevel(m,f,p);
      assert.deepEqual(changeLevel(m,f,p),cmd);
      assert.deepEqual(m,before);
      const basic=controls.map(([x,z])=>gripThrow(m,f,p,{act:"throw",cpu:true,x,z}));
      const hasAffordable=basic.some(id=>moves[id].staminaCost<=stamina);
      if(!cmd.act) {
        assert.equal(hasAffordable,false);
        refused++;
      } else {
        assert.equal(cmd.act,"throw");assert.equal(cmd.cpu,true);
        assert.ok(moves[gripThrow(m,f,p,cmd)].staminaCost<=stamina);
        affordable++;
      }
      const old=legacyChangeLevel(m,f),imagined=throwChoice(f.id,old);
      const actual=gripThrow(m,f,p,{...old,act:"throw",cpu:true});
      if(imagined!==actual)legacyMismatch++;
    }
  }
  assert.ok(refused>0 && affordable>0 && legacyMismatch>0);
  console.log(`${affordable} affordable selections, ${refused} neutral waits, ${legacyMismatch} legacy preview mismatches`);
});

test("rules33 recent-release penalty applies to the resolved move rather than an obsolete button alias",()=>{
  let checked=0;
  for(const ids of pairs)for(const seat of [0,1])for(const seed of [1,17,77]) {
    const m=tie(ids,seat,seed),f=m.players[seat],p=m.players[1-seat];
    f.stamina=100;
    const first=changeLevel(m,f,p),id=gripThrow(m,f,p,first);
    const alternatives=new Set(controls.map(([x,z])=>gripThrow(m,f,p,{act:"throw",cpu:true,x,z})));
    if(alternatives.size<2)continue;
    m.events.push({type:"throw",move:id,attacker:f.slot,defender:p.slot,outcome:"hit",t:m.tick,n:++m.serial});
    const next=changeLevel(m,f,p);
    assert.notEqual(gripThrow(m,f,p,next),id,JSON.stringify({ids,seat,seed,id,next}));
    checked++;
  }
  assert.ok(checked>=6);
});

test("rules1 through30 retain their published change-level decisions and state",()=>{
  let decisions=0;
  for(let rules=1;rules<=30;rules++)for(const ids of pairs)for(const seed of [1,77]) {
    const m=createMatch({rules,ids,seed}),f=m.players[0];
    m.tick=241;f.throws=3;f.stamina=14;
    const before=structuredClone(m);
    assert.deepEqual(changeLevel(m,f,m.players[1]),legacyChangeLevel(m,f));
    assert.deepEqual(m,before);decisions++;
  }
  console.log(`${decisions} legacy selector decisions unchanged`);
});
