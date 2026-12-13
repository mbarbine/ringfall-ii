// tools/pressure-card.mjs
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {roster,venues} from "../src/league.js";

for(const format of ["standard","brawl"])for(const rules of [26,27]){
  const totals={format,rules,bouts:0,hit:0,block:0,miss:0,aftershock:0,uniquePerBout:0,seconds:0};
  for(const [i,f] of roster.entries())for(const [j,venue] of Object.keys(venues).entries()){
    const m=createMatch({rules,format,venue,difficulty:"hard",seed:4831+37*i+j,
      ids:[f.id,roster[(i+3*j+4)%roster.length].id]});
    const moves=new Set();
    let serial=0;
    while(!m.result && m.tick<54000){
      step(m);
      if(m.serial===serial)continue;
      for(const e of m.events){
        if(e.n<=serial || !e.outcome)continue;
        if(e.pressure===3)totals.aftershock++;
        if(e.outcome==="hit")moves.add(e.move);
        if(["hit","block","miss"].includes(e.outcome))totals[e.outcome]++;
      }
      serial=m.serial;
    }
    assert.ok(m.result);
    totals.bouts++;
    totals.uniquePerBout+=moves.size;
    totals.seconds+=m.tick/60;
  }
  for(const key of ["uniquePerBout","seconds"])totals[key]=+(totals[key]/totals.bouts).toFixed(2);
  console.log(JSON.stringify(totals));
}
