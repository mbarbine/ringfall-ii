// tools/fight-card.mjs
// Exercise the actual CPU and compact room transport across a repeatable card.
import assert from "node:assert/strict";
import { moves, roster, venues } from "../src/league.js";
import { createMatch, step, HZ } from "../src/simulation.js";
import { packFrame } from "../src/broadcast.js";

const rounds = Number(process.argv[2] ?? 36);
assert.ok(Number.isInteger(rounds) && rounds > 0 && rounds <= 1000);
const specials = new Set(["tag", "royale"]);
const summary = [];
for (const label of ["standard", "ironman", "ironman-5", "brawl", "tag", "royale", "best-of-three"]) {
  let frames=0, bytes=0, ticks=0, draws=0, falls=0, holds=0, taps=0;
  let misses=0, blocks=0, covers=0, escapes=0, reversals=0, feints=0, longest=0;
  for (let round=0; round<rounds; round++) {
    const ids = Array.from({length:4}, (_,seat)=>roster[(round*3+seat*5)%roster.length].id);
    const venuesList = Object.keys(venues);
    const m = createMatch({
      ...(specials.has(label)?{mode:label}:{mode:"singles",format:label}),
      ids, seed:101+round, venue:venuesList[round%venuesList.length],
      difficulty:["normal","hard","rookie"][round%3]
    });
    const info = JSON.stringify(m.options);
    let serial=0, objects, marks, last=0;
    while (!m.result && m.tick<54000) {
      step(m);
      for (const f of m.players) {
        const move = f.mode==="attack" && moves[f.action];
        if (move && !f.hit && ["quick","heavy"].includes(move.category) &&
            f.age===1+Math.floor((move.anticipationDuration+move.activeDuration)*HZ)) misses++;
      }
      if (m.tick%4 && !m.result) continue;
      const packet=packFrame(m,serial,objects,marks);
      for (const event of packet.e) {
        if (["kick","punch","throw","block","signature","grip","cover","gear-hit","count"].includes(event.type)) {
          longest=Math.max(longest,event.t-last);
          last=event.t;
        }
        if(event.type==="feint") feints++;
        if(event.type==="cover") covers++;
        if(event.type==="block") blocks++;
        if(event.type==="reversal") reversals++;
        if(event.type==="near-fall" || event.label==="Kick-out") escapes++;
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
    longest=Math.max(longest,m.tick-last);
    if (label==="ironman-5") assert.equal(m.tick,300*HZ,info);
    if (label==="ironman") assert.equal(m.tick,120*HZ,info);
    if (m.result.winner==null) draws++;
    ticks+=m.tick;
    falls+=m.score.reduce((a,b)=>a+b,0);
  }
  summary.push({label,rounds,meanSeconds:Math.round(ticks/HZ/rounds),meanBytes:Math.round(bytes/frames),draws,falls,holds,taps,misses,blocks,feints,reversals,covers,escapes,maxQuietSec:Math.round(longest/HZ)});
}
console.table(summary);
