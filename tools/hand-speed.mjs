// tools/hand-speed.mjs
// Walk in from the normal bell. No position, balance, stamina or HP resets.
import { createMatch, step, currentRules } from "../src/simulation.js";
import { roster } from "../src/league.js";
import { recipesFor } from "../src/impact.js";
import assert from "node:assert/strict";

const frames = data => {
  const sorted = data.toSorted((a,b)=>a-b);
  const at = q => sorted[Math.ceil(sorted.length*q)-1];
  return {samples:data.length,median:at(.5),p95:at(.95),max:sorted.at(-1)};
};
function attempt(rules, i, code, interval, resist=false) {
  const m=createMatch({rules, ids:[roster[i].id,roster[(i+3)%roster.length].id],seed:132+i});
  const [a,b]=m.players;
  while (b.x-a.x>1.14 && m.tick<130) step(m,[{x:1},{}]);
  const start=m.tick, starts=[], impacts=[];
  for(let t=0;t<code.length*interval+210;t++) {
    const key=t%interval===0 && code[t/interval];
    const act=key ? key==="P"?"punch":"kick":null;
    step(m,[{act},resist && t>=12?{guard:true}:{}]);
    if(a.mode==="attack" && a.age===0) starts.push(m.tick-start-1);
    for(const e of m.events)if(e.t===m.tick && e.outcome && e.attacker===0)impacts.push(e);
  }
  return {starts,impacts,first:impacts[0]?.t-start-1,
    complete:m.events.some(e=>e.type==="combo" && e.label===recipesFor(rules)[code].name)};
}
for(const rules of new Set([30,31,32,currentRules])) {
  const punch=[],kick=[],links=[],hits={},runs={};
  let blocked=0, completed=0;
  for(const i of roster.keys()) {
    for(const code of ["PPK","KPK"]) {
      const trial=attempt(rules,i,code,6);
      assert.equal(trial.starts[0],0);
      assert.ok(Number.isFinite(trial.first));
      (code==="PPK"?punch:kick).push(trial.first);
      links.push(trial.starts[1]-trial.starts[0]);
      const guarded=attempt(rules,i,code,6,true);
      if(guarded.impacts.some(e=>e.outcome==="block"))blocked++;
      assert.equal(guarded.complete,false,"guard did not stop "+code);
    }
    for(const code of Object.keys(recipesFor(rules)))for(const gap of [6,15,24,32]){
      const trial=attempt(rules,i,code,gap);
      runs[gap]=(runs[gap]??0)+Number(trial.complete);
      hits[code]=(hits[code]??0)+Number(trial.complete);
      completed+=Number(trial.complete);
    }
  }
  if(rules>=31) {
    assert.ok(frames(punch).p95<=9 && frames(kick).p95<=11,"slow approach");
    assert.ok(frames(links).p95<=22,"recovery regression");
    assert.equal(blocked,roster.length*2);
    assert.ok(completed>=1260 && Math.min(...Object.values(hits))>=82,"string regression");
  }
  console.log(JSON.stringify({rules,punch:frames(punch),kick:frames(kick),links:frames(links),blocked,
    attempts:roster.length*4*Object.keys(recipesFor(rules)).length,completed,runs,hits}));
}

// The other seat gets the actual bot. Sample a deliberately simple player's
// movement every 12 ticks. No access to CPU decisions or future events.
for(const rules of new Set([30,31,32,currentRules])) {
  const first=[],variety=new Set();
  let hits=0,taken=0,blocks=0,rounds=0;
  for(const difficulty of ["rookie","normal","hard"])for(const [i,{id}] of roster.entries()) {
    const m=createMatch({rules,difficulty,ids:[id,roster[(i+3)%roster.length].id],seed:132+i});
    const [a,b]=m.players;
    let move={},hand=0,connected=false;
    rounds++;
    for(let t=0;t<900 && !m.result;t++){
      if(t%12===0) {
        const x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z);
        move=d>1.28?{x:x/d,z:z/d}:{guard:t%108>=84};
      }
      const act=t%12===0 && a.mode==="down"?"action":
        t%12===0 && !move.guard && !move.x?["punch","punch","kick"][hand++%3]:null;
      step(m,{0:{...move,act}});
      for(const e of m.events)if(e.t===m.tick) {
        if(e.outcome==="block" && e.defender===0)blocks++;
        if(e.outcome!=="hit")continue;
        if(e.attacker===0){
          if(!connected)first.push(e.t);
          connected=true;
          hits++;variety.add(e.move);
        }else if(e.defender===0)taken++;
      }
    }
  }
  console.log(JSON.stringify({rules,rounds,seconds:15,first:frames(first),hits,taken,blocks,moves:variety.size}));
  if(rules>=31) {
    assert.ok(first.length>=66 && frames(first).median<=60,"missed opening");
    assert.ok(variety.size>=90,"assistance has narrowed the roster");
  }
}
