// tools/rhythm-card.mjs
// Repeat the standard-singles sample across releases. Count actual changes
// of state, never animation frames or proposed attack choices.
import { roster, venues } from "../src/league.js";
import { createMatch, step } from "../src/simulation.js";

const n=360, seed=5001, format="standard";
const stats={front:0,rear:0,locks:0,breaks:0,attacks:0,flights:0};
const starts=new Map(),finishes={};
for(let i=0;i<n;i++) {
  const ids=[0,1].map(s=>roster[(i*3+s*5)%roster.length].id);
  const m=createMatch({mode:"singles",format,ids,seed:seed+i,
    venue:Object.keys(venues)[i%5],difficulty:["normal","hard","rookie"][i%3]});
  while(!m.result && m.tick<54000) {
    const serial=m.serial, before=m.players.map(f=>[f.mode,f.rear,f.action]);
    step(m);
    for(const f of m.players) {
      const [mode,rear,id]=before[f.slot];
      if(f.mode==="grip" && (mode!=="grip" || !!rear!==!!f.rear))
        stats[f.rear?"rear":"front"]++;
      if(f.mode==="attack" && (mode!=="attack" || id!==f.action)) {
        stats.attacks++;
        if(f.flight)stats.flights++;
        starts.set(f.action,(starts.get(f.action)??0)+1);
      }
    }
    for(const e of m.events)if(e.n>serial) {
      if(e.type==="pressure")stats.locks++;
      if(e.type==="escape" && e.label==="Broke the clutch")stats.breaks++;
    }
  }
  if(!m.result)throw new Error("Unfinished match seed "+(seed+i));
  const method=m.result.method;
  finishes[method]=(finishes[method]??0)+1;
}
console.log(JSON.stringify({format,n,seed,...stats,finishes,ids:starts.size,
  common:[...starts].sort((a,b)=>b[1]-a[1]).slice(0,5)}));
