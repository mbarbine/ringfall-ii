// tools/fight-card.mjs
// Exercise the actual CPU and compact room transport across a repeatable card.
import assert from "node:assert/strict";
import { roster, venues } from "../src/league.js";
import { createMatch, step, HZ } from "../src/simulation.js";
import { packFrame } from "../src/broadcast.js";

const rounds = Number(process.argv[2] ?? 36);
assert.ok(Number.isInteger(rounds) && rounds > 0 && rounds <= 1000);
const specials = new Set(["tag", "royale"]);
const summary = [];
for (const label of ["standard", "ironman", "brawl", "tag", "royale", "best-of-three"]) {
  let frames=0, bytes=0, ticks=0, draws=0, falls=0, holds=0, taps=0;
  for (let round=0; round<rounds; round++) {
    const ids = Array.from({length:4}, (_,seat)=>roster[(round*3+seat*5)%roster.length].id);
    const venuesList = Object.keys(venues);
    const m = createMatch({
      ...(specials.has(label)?{mode:label}:{mode:"singles",format:label}),
      ids, seed:101+round, venue:venuesList[round%venuesList.length],
      difficulty:["normal","hard","rookie"][round%3]
    });
    const info = JSON.stringify(m.options);
    let serial=0, objects, marks;
    while (!m.result && m.tick<54000) {
      step(m);
      if (m.tick%4 && !m.result) continue;
      const packet=packFrame(m,serial,objects,marks);
      for (const event of packet.e) {
        if(event.type==="pressure") holds++;
        if(event.type==="submission") taps++;
      }
      for (const f of m.players) {
        if (![f.hp,f.stamina,f.x,f.z,f.angle].every(Number.isFinite)) assert.fail(info);
      }
      bytes+=Buffer.byteLength(JSON.stringify({type:"sample",frame:packet}));
      frames++;
      serial=m.serial;
      objects=m.objects;
      marks=m.marks;
    }
    assert.ok(m.result,"Stalled booking "+info);
    if (label==="ironman") assert.equal(m.tick,120*HZ,info);
    if (m.result.winner==null) draws++;
    ticks+=m.tick;
    falls+=m.score.reduce((a,b)=>a+b,0);
  }
  summary.push({label,rounds,meanSeconds:Math.round(ticks/HZ/rounds),meanBytes:Math.round(bytes/frames),draws,falls,holds,taps});
}
console.table(summary);
