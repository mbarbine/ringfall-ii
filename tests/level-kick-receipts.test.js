// tests/level-kick-receipts.test.js
// The published card and current press ledger share real contact-based objectives.
import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {moves} from "../src/league.js";
import {holdAdvice} from "../src/chain.js";

const card={ids:["chad","mondo"],venue:"backstage",seed:7871,contract:"levels",
  format:"brawl",opening:"pocket",closeStart:true};
const closed=(f,id)=>f.inputReceipts.filter(r=>r.pressId===id &&
  ["started","rejected","canceled","expired"].includes(r.status));

test("published Full Contact and current rules win the original level card through three real kick contacts",()=>{
  for(const rules of [37,currentRules]) {
    const m=createMatch({...card,rules}),copy=createMatch(m.options);
    for(let i=0;i<100;i++)for(const game of [m,copy])
      step(game,[i<3?{act:"kick",pressId:i+1}:{},{}]);
    assert.deepEqual(m,copy);
    assert.deepEqual(m.race.seen[0],["leg","body","head"]);
    assert.equal(m.result.winner,0);assert.equal(m.players[0].kicks,3);
    assert.equal(m.events.filter(e=>e.outcome==="hit" && e.type==="kick").length,3);
    if(rules===currentRules)for(let id=1;id<=3;id++) {
      const rows=closed(m.players[0],id);
      assert.equal(rows.length,1);assert.equal(rows[0].status,"started");
      assert.equal(rows[0].act,"kick");assert.equal(rows[0].pressedAt,id);
    }
  }
});

test("explicit steering, affordable fallback and stamina refusal preserve one current Kick receipt",()=>{
  for(const rules of [37,currentRules])for(const energy of [100,7,2]) {
    const m=createMatch({...card,rules}),f=m.players[0];
    f.stamina=energy;
    step(m,[{act:"kick",z:-1,pressId:1},{}]);
    if(energy===100)assert.equal(f.action,"high_kick");
    else if(energy===7)assert.equal(moves[f.action].animationKey,"kick");
    else {
      assert.equal(f.mode,"ready");assert.equal(f.action,null);
      assert.equal(f.inputFeedback.reason,"stamina");
    }
    if(rules===currentRules) {
      const rows=closed(f,1);assert.equal(rows.length,1);assert.equal(rows[0].act,"kick");
      assert.equal(rows[0].status,energy===2?"rejected":"started");
      if(energy===2) {
        assert.equal(rows[0].required,6);assert.ok(rows[0].available<6);
      }
    }
  }
});

test("five immediate tie kicks keep five identities after the hand-settle window in either seat",()=>{
  for(const seat of [0,1]) {
    const m=createMatch({...card,rules:currentRules,contract:null}),f=m.players[seat];
    const play=cmd=>step(m,{[seat]:cmd,[1-seat]:{}});
    play({act:"grapple",pressId:1});
    const settle=f.claspAt+10;
    assert.match(holdAdvice(m,f),/Slam to finish/);
    for(let i=0;i<190;i++)play(i<5?{act:"kick",pressId:i+2}:{});
    const starts=[];
    for(let id=2;id<=6;id++) {
      const rows=closed(f,id);assert.equal(rows.length,1);assert.equal(rows[0].status,"started");
      assert.ok(rows[0].move.includes("knee"));assert.equal(rows[0].pressedAt,id);
      starts.push(rows[0]);
    }
    assert.equal(starts[0].tick,settle);
    assert.equal(new Set(starts.map(row=>row.actionInstance)).size,5);
    assert.equal(f.throws,0);assert.equal(f.pendingPresses.length,0);
  }
});
