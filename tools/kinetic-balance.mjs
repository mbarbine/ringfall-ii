// Compare the same bookings across the recorded recovery policies.
// Run separately from npm test. Counts are observations, not tuning targets.
import assert from "node:assert/strict";
import {createMatch,step,HZ} from "../src/simulation.js";
import {gripPolicy} from "../src/grip-policy.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";
import {floorStrikePolicy} from "../src/strike-context.js";
import {surfaceImpactPolicy} from "../src/surface-impact.js";

const cards=[["chad","dale"],["sonny","atlas"],["chelsea","wrecking_ball"],["vex","mondo"]];
const full=process.argv.includes("--full");
const length=30*HZ;
function opening(m,stats){
  let neutral=0;
  while(m.tick<length && m.phase==="live"){
    step(m);
    stats.ticks++;
    for(const f of m.players){
      if(f.stamina<10)stats.underTen++;
      if(f.mode==="attack" && f.age===0)stats.attacks++;
    }
    neutral=m.players.every(f=>f.mode==="ready")?neutral+1:0;
    stats.longestNeutral=Math.max(stats.longestNeutral,neutral);
    for(let j=m.events.length-1;j>=0 && m.events[j].t===m.tick;j--){
      const e=m.events[j];
      if(e.outcome==="hit")stats.hits++;
      if(e.type==="block")stats.blocks++;
      if(e.type==="miss")stats.misses++;
      if(e.riposte)stats.ripostes++;
      if(e.type==="grip")stats.grips++;
    }
  }
  stats.bouts++;
}
for(const policy of [undefined,"recovery-v1","response-v2",kineticPolicy]){
  const stats={bouts:0,ticks:0,underTen:0,attacks:0,hits:0,blocks:0,misses:0,ripostes:0,grips:0,longestNeutral:0};
  const finishes=[];
  for(const pair of cards)for(const difficulty of ["rookie","normal","hard"])
    for(const seed of [17,83])for(const ids of [pair,[...pair].reverse()]){
      const m=createMatch({mode:"singles",seed,ids,difficulty,spacing:"footwork-v3",gripPolicy,
        directRoutes:"ring-v2",strikeFalls:true,impactPolicy:surfaceImpactPolicy,
        strikeContact:floorStrikePolicy,kineticPolicy:policy});
      opening(m,stats);
      if(full || difficulty==="normal" && seed===17){
        while(m.tick<m.limit && m.phase==="live")step(m);
        assert.ok(m.result,JSON.stringify(m.options));
        finishes.push({ids,difficulty,seed,tick:m.tick,method:m.result.method,winner:m.result.winner});
      }
    }
  console.log(JSON.stringify({policy:policy??"unmarked",stats,finishes}));
}
