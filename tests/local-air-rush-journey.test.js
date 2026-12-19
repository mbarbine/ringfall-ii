// tests/local-air-rush-journey.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,canCover} from "../src/simulation.js";
import {venues} from "../src/league.js";
import {rushRoute,rushBook} from "../src/breakneck.js";
import {simpleCombatInput} from "../src/simple-combat-input.js";

for(const seat of [0,1])for(const [act,move] of [["kick","switchback_kick"],["punch","thunder_high_punch"]])for(const defend of ["none","guard","dodge"]){
 test(`centered aerial ${act}, seat ${seat}, defense ${defend}, deterministic resolved outcome`,()=>{
   const options={ids:["chad","mondo"],seed:123,venue:"dome",mode:"singles"};
   const m=createMatch(options),replay=createMatch(options),sign=seat?-1:1;
   for(const game of [m,replay]){
     game.players[seat].x=-1.4*sign;
     game.players[1-seat].x=1.4*sign;
   }
   const a=m.players[seat],p=m.players[1-seat],tape=[];
   const play=(raw={},reply={})=>{
     const cmd=simpleCombatInput(m,a,p,raw,venues.dome,rushRoute,canCover);
     const frame={[seat]:cmd,[1-seat]:reply};
     tape.push(structuredClone(frame));
     step(m,frame);
     return cmd;
   };
   for(let t=0;t<14;t++)play({x:sign,run:true});
   play({act:"jump",run:true,x:sign,pressId:1});
   for(let t=0;t<5;t++)play();
   assert.equal(a.mode,"jump");
   assert.ok(a.jumpRun);
   const edge={act,run:true,x:0,z:0,pressId:2};
   const cmd=play(edge,defend==="guard"?{guard:true}:{});
   assert.equal(cmd.pressId,2);
   assert.equal(cmd.act,act==="kick"?"kung":"smack");
   assert.equal(a.action,move);
   assert.ok(a.inputReceipts.some(r=>r.pressId===2&&r.status==="started"&&r.move===move));
   const before=p.hp;
   for(let t=0;t<rushBook[move][3]+24;t++){
     const reply=defend==="guard"?{guard:true}:defend==="dodge"?
       {z:1,...(t===Math.max(0,rushBook[move][2]-4)?{act:"dodge",pressId:3}:{})}:{};
     play({},reply);
   }
   const outcomes=m.events.filter(e=>e.attacker===seat&&e.move===move&&typeof e.outcome==="string");
   assert.equal(outcomes.length,1,JSON.stringify(outcomes));
   const outcome=outcomes[0].outcome;
   if(defend==="none"){assert.equal(outcome,"hit");assert.ok(p.hp<before);}
   else if(defend==="guard"){assert.equal(outcome,"block");assert.equal(a.hits,0);}
   else {assert.ok(["miss","short","evade"].includes(outcome),outcome);assert.equal(p.hp,before);}
   for(const frame of tape)step(replay,frame);
   assert.deepEqual(replay,m);
 });
}
