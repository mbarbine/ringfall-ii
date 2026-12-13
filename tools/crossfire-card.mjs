// tools/crossfire-card.mjs
// Pair both rulesets on the original Aftershock schedule or fresh seeds.
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {roster,venues} from "../src/league.js";
import {crossfireStrikes,crossfireThrows} from "../src/crossfire.js";

const offset=Number(process.argv[2]??0);
assert.ok(Number.isSafeInteger(offset) && offset>=0 && offset<=0xffffffff-6000);
const contact=process.argv[3]==="--contact";
const pursuit=contact || process.argv[3]==="--pursuit";
const newMoves=new Set([...crossfireStrikes.flat(),...crossfireThrows.flat()].map(row=>row[0]));
const reached=new Set();
for(const format of ["standard","brawl"])for(const rules of contact?[29,30]:pursuit?[28,29]:[27,28]){
  const stats={format,rules,bouts:0,hit:0,block:0,short:0,miss:0,evade:0,repeat:0,
    aftershock:0,riposte:0,body:0,bridge:0,distinct:0,seconds:0,finishes:{}};
  if(pursuit)stats.signatures={stand:0,chases:0,hit:0,miss:0,short:0,block:0,evade:0,pursuedHits:0};
  for(const [i,f] of roster.entries())for(const [j,venue] of Object.keys(venues).entries()){
    const m=createMatch({rules,format,venue,difficulty:"hard",seed:offset+4831+37*i+j,
      ids:[f.id,roster[(i+3*j+4)%roster.length].id]});
    const moves=new Set(),last=[];
    while(!m.result && m.tick<54000){
      const before=m.serial;
      step(m);
      if(pursuit)for(const fighter of m.players) {
        if(fighter.mode==="attack" && !fighter.age && fighter.action?.startsWith("signature_"))
          stats.signatures.stand++;
        if(fighter.stepIn?.drive?.t===m.tick)stats.signatures.chases++;
      }
      if(before===m.serial)continue;
      for(const e of m.events){
        if(e.n<=before)continue;
        if(e.move==="bridge_escape")stats.bridge++;
        if(!e.outcome)continue;
        assert.ok(Object.hasOwn(stats,e.outcome),e.outcome);
        stats[e.outcome]++;
        if(pursuit && e.move?.startsWith("signature_")) {
          stats.signatures[e.outcome]++;
          if(e.pursued && e.outcome==="hit")stats.signatures.pursuedHits++;
        }
        if(e.outcome!=="hit")continue;
        if(e.pressure===3)stats.aftershock++;
        if(e.riposte)stats.riposte++;
        if(e.move==="mat_body_hook")stats.body++;
        if(newMoves.has(e.move) && (!pursuit || rules===(contact?30:29)))reached.add(e.move);
        if(last[e.attacker]===e.move)stats.repeat++;
        last[e.attacker]=e.move;
        moves.add(e.move);
      }
    }
    assert.ok(m.result,JSON.stringify(m.options));
    for(const p of m.players)assert.ok([p.hp,p.stamina,p.x,p.z,p.angle].every(Number.isFinite));
    stats.bouts++;
    stats.finishes[m.result.method]=(stats.finishes[m.result.method]??0)+1;
    stats.distinct+=moves.size;
    stats.seconds+=m.tick/60;
  }
  for(const key of ["distinct","seconds"])stats[key]=+(stats[key]/stats.bouts).toFixed(2);
  console.log(JSON.stringify(stats));
}
console.log(JSON.stringify({newMovesLanded:reached.size,unseen:[...newMoves].filter(id=>!reached.has(id))}));
