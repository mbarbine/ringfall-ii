// tests/show.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { fighters, unlocked } from "../src/league.js";
import { shortlist, selectShow, recordPattern, showHistory, showCard, showRepeats, finishFamily, formats } from "../src/show.js";

const card={ids:["chad","dale"],seed:42,venue:"dome",format:"standard",rules:20};
const measured=(seed,finish,extra={})=>({
  ids:["beer_bandit_bill","atlas"],venue:"yard",seed,format:"standard",rules:20,difficulty:"hard",
  distinct:22,families:11,changes:16,share:.02,quiet:4,turns:["reversal","escape"],issues:[],
  opening:["jab","front_kick","left_hook","arm_drag"],lastMove:"arm_drag",finish,winner:1,...extra,
});

test("malformed history and network cards cannot create invalid matches or unbounded storage",()=>{
  assert.equal(showCard({...card,seed:Infinity}),null);
  assert.equal(showCard({...card,ids:["chad","not-a-fighter"]}),null);
  assert.equal(showCard({...card,ids:["chad","chad"]}),null);
  assert.equal(showCard({...card,venue:"__proto__"}),null);
  assert.equal(showCard({...card,rules:9999}).rules,undefined);
  assert.deepEqual(showHistory({length:1}),[]);
  const entries=showHistory(Array.from({length:40},(_,seed)=>({...card,seed,opening:["jab",{},null,"kick",5],extra:"discard"})));
  assert.equal(entries.length,24);
  assert.deepEqual(entries[0].opening,["jab","kick"]);
  assert.equal(entries[0].extra,undefined);
  assert.deepEqual(showHistory([null,{},"bad",card]).map(h=>h.seed),[42]);
  assert.equal(showHistory([{...card,winner:1}])[0].winner,"dale");
  assert.equal(showHistory([{...card,winner:"chad"}])[0].winner,"chad");
  assert.equal(showHistory([{...card,winner:"atlas"}])[0].winner,null);
});

test("a seeded finite deck gives resting wrestlers space and never repeats a recent pairing",()=>{
  const history=[];
  for(let i=0;i<64;i++){
    const seed=Math.imul(i+41,0x9e3779b1)>>>0;
    const cards=shortlist(history,seed,6,"variety");
    assert.deepEqual(cards,shortlist(history,seed,6,"variety"));
    assert.equal(cards.length,6);
    assert.equal(new Set(cards.map(c=>c.format)).size,formats.length);
    for(const next of cards){
      assert.equal(next.strategy,"variety");
      assert.ok(next.ids.every(id=>unlocked(fighters[id])));
      assert.ok(!history.slice(-2).some(h=>h.ids.some(id=>next.ids.includes(id))));
      assert.ok(!history.slice(-24).some(h=>h.ids.every(id=>next.ids.includes(id))));
      assert.notEqual(next.venue,history.at(-1)?.venue);
    }
    history.push(cards[0]);
  }
  assert.equal(shortlist([],9,10000).length,8);
});

test("finish families catch repeating scores and alternating result cycles",()=>{
  assert.equal(finishFamily("Iron Man · 2–1"),"Iron Man");
  const history=["Pinfall","Knockout","Pinfall"].map((finish,seed)=>({...card,seed,finish,format:["standard","sprint","brawl"][seed]}));
  assert.equal(showRepeats(measured(7,"Knockout"),history),true);
  assert.equal(showRepeats(measured(8,"Submission"),history),false);
  const iron=["Iron Man · 2–1","Iron Man · 1–2"].map((finish,seed)=>({...card,seed,finish}));
  assert.equal(showRepeats(measured(9,"Iron Man · 3–1"),iron),true);
});

test("selection avoids an available outcome cycle without rewriting the match or forcing one winner",()=>{
  const history=["Pinfall","Knockout","Pinfall"].map((finish,seed)=>({...card,seed,finish,format:["standard","sprint","brawl"][seed]}));
  const bouts=[measured(101,"Knockout"),measured(102,"Submission")];
  const before=structuredClone(bouts);
  assert.equal(selectShow(bouts,history,55),bouts[1]);
  assert.deepEqual(bouts,before);
  assert.equal(selectShow([bouts[0]],history,55),bouts[0],"a natural result remains valid when all candidates share it");
  assert.equal(selectShow([{...bouts[0],ids:card.ids}],history,55),null,"pairing cooldown never falls through");
  const tied=[measured(201,"Pinfall"),measured(202,"Pinfall",{winner:0})];
  const selected=new Set(Array.from({length:40},(_,seed)=>selectShow(tied,[],seed).seed));
  assert.equal(selected.size,2,"quality ties vary with the booking seed");
  assert.equal(selectShow(tied,[],77),selectShow(tied,[],77));
});

test("booking stays weighted with older histories and tracks only the first six beats",()=>{
  const pattern=[];
  for(const e of [{type:"takeoff"},{type:"punch",outcome:"block"},{type:"grip"},
    {type:"miss"},...Array(6).fill({type:"kick",move:"step_kick",outcome:"hit"})])
    recordPattern(pattern,e);
  assert.deepEqual(pattern,["block","grip","miss","kick","kick","kick"]);
  const tied=[201,202].map(seed=>measured(seed,"Pinfall",{pattern:pattern.join("-")}));
  const picks=h=>Array.from({length:40},(_,seed)=>selectShow(tied,h,seed).seed);
  const prior=picks([card]);
  assert.equal(new Set(prior).size,2);
  assert.deepEqual(prior,picks([{...card,pattern:"other"}]));
});

test("a repeated winner across separate appearances yields to another causal result",()=>{
  const history=[
    {...card,ids:["chad","atlas"],seed:1,finish:"Pinfall",winner:"atlas"},
    {...card,ids:["dale","atlas"],seed:2,finish:"Knockout",winner:1},
    {...card,ids:["nova","britt"],seed:3,venue:"backstage",finish:"Submission",winner:"nova"},
    {...card,ids:["gil","steve"],seed:4,venue:"dome",finish:"Pinfall",winner:"steve"},
  ];
  const winner=measured(301,"Submission",{winner:"atlas",format:"ironman"});
  const rival=measured(302,"Submission",{winner:"beer_bandit_bill",format:"ironman"});
  assert.equal(showRepeats(winner,history),true);
  assert.equal(showRepeats(rival,history),false);
  assert.equal(selectShow([winner,rival],history,17),rival);
});
