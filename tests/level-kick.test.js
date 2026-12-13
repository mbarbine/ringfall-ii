// tests/level-kick.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {moves} from "../src/league.js";
import {observeDecisions} from "../src/exchange-read.js";
const card={ids:["chad","mondo"],venue:"backstage",seed:7871,contract:"levels",
  format:"brawl",opening:"pocket",closeStart:true};
const kick={act:"kick"};
test("Change Levels resolves three rapid kicks on the real Chad and Mondo card",()=>{
  for(const discipline of [undefined,0,1,2,3]) {
    const m=createMatch({...card,discipline}),copy=createMatch(m.options);
    for(let i=0;i<100;i++)for(const game of [m,copy])step(game,[i<3?kick:{},{}]);
    assert.deepEqual(m,copy);
    assert.deepEqual(m.race.seen[0],["leg","body","head"]);
    assert.equal(m.result.winner,0);
    assert.equal(m.players[0].kicks,3);
  }
});
test("a missing leg is targeted even during a combo, while a block never scores",()=>{
  for(const block of [false,true]){
    const m=createMatch(card);
    m.race.seen[0]=["body","head"];m.race.scores[0]=2;
    for(let i=0;i<32;i++)step(m,[i?{}:kick,{guard:block}]);
    assert.equal(m.race.scores[0],block?2:3);
    assert.equal(m.players[0].kicks,1);
  }
});
test("steering, low stamina and empty stamina give three different answers",()=>{
  for(const stamina of [100,7,2]){
    const m=createMatch(card),f=m.players[0];
    f.stamina=stamina;
    step(m,[{...kick,z:-1},{}]);
    if(stamina===100)assert.equal(f.action,"high_kick");
    else if(stamina===7)assert.equal(moves[f.action].animationKey,"kick");
    else assert.equal(f.inputFeedback.reason,"stamina");
  }
});
test("one Kick in a front tie starts a knee, five taps have separate starts on either side",()=>{
  for(const seat of [0,1])for(const count of [1,5]) {
    const m=createMatch({...card,contract:null}),trace=observeDecisions(m);
    const play=cmd=>step(m,seat?[{},cmd]:[cmd,{}]);
    play({act:"grapple"});
    for(let i=0;i<190;i++)play(i<count?kick:{});
    assert.equal(m.players[seat].throws,0);
    const starts=trace.filter(r=>r.act==="kick" && r.status==="started");
    assert.equal(starts.length,count);
    assert.ok(starts.every(r=>r.move.includes("knee")));
  }
});
