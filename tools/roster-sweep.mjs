// tools/roster-sweep.mjs
// Full singles sweep. Send CSV to stdout and keep diagnostics on stderr.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {roster, fighters, venues} from "../src/league.js";
import {createMatch, step, HZ} from "../src/simulation.js";

const {version} = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
const openingTypes = new Set(["punch","kick","lift","signature","dive-hit","press",
  "whip","block","switch","counter","grip","reversal","ankle-fall"]);
const landedTypes = new Set(["punch","kick","throw","signature","dive-hit"]);
const metrics = ["reversal","switch","whip","rope","corner-hit","dive-hit","drive","combo",
  "signature","throw","cover","near-fall","escape","submission","break","block","miss","takeoff","dive-miss",
  "fan-in","fan-aid","fan-ko","fan-out","fan-exit","leg","clinch","bleeding"];

function run(options) {
  const m = createMatch(options);
  const opening = [], moves = new Set(), count = {};
  while (!m.result && m.tick < m.limit) {
    const prior = m.serial;
    step(m);
    if (m.serial === prior) continue;
    for (const e of m.events) {
      if (e.n <= prior) continue;
      if (opening.length < 5 && openingTypes.has(e.type)) opening.push(e.label);
      if (landedTypes.has(e.type)) moves.add(e.label);
      count[e.type] = (count[e.type] ?? 0) + 1;
      if (e.outcome==="hit") {
        if (e.zone==="leg") count.leg=(count.leg??0)+1;
        if (e.move==="tie_knee" || e.move==="short_hook") count.clinch=(count.clinch??0)+1;
        if (e.mark) count.bleeding=(count.bleeding??0)+1;
      }
    }
    for (const p of m.players)
      assert.ok([p.x,p.z,p.hp,p.stamina,p.poise,p.angle].every(Number.isFinite), "Invalid state " + options.seed);
  }
  assert.ok(m.result, "Stalled seed " + options.seed);
  const {ids:[a,b],difficulty,venue,seed,rules} = m.options;
  const url = new URL("https://frwf2.ja1.io/exhibition.html");
  url.search = new URLSearchParams({a,b,venue,seed,rules});
  const winner = m.result.winner;
  return {
    seconds:m.tick/HZ, opening:opening.join(" / "), finish:m.result.method,
    // Put action-heavy matches near the top for manual review.
    rank: 2*(count["dive-hit"]??0) + (count.throw??0) + (count.switch??0) +
      (count.reversal??0) + 3*(count["near-fall"]??0),
    row:[version,rules,seed,fighters[a].name,fighters[b].name,venues[venue].name,difficulty,
      (m.tick/HZ).toFixed(2),m.result.method,winner == null ? "Draw" : fighters[m.players[winner].id].name,
      opening.join(" / "),moves.size,...metrics.map(k=>count[k]??0),difficulty==="hard"?url.href:""]
  };
}

const bouts = [];
for (const [v,venue] of Object.keys(venues).entries()) {
  for (const [i,a] of roster.entries()) for (const [j,b] of roster.entries()) {
    if (i === j) continue;
    bouts.push(run({
      ids:[a.id,b.id],venue,difficulty:["rookie","normal","hard"][(i+j+v)%3],
      seed:173411 + (v * roster.length + i) * roster.length + j
    }));
  }
}
const duration = bouts.map(b=>b.seconds).sort((a,b)=>a-b);
const percentile = p => duration[Math.floor((duration.length-1)*p)];
const short = duration.filter(t=>t < 30).length;
const openings = new Set(bouts.map(b=>b.opening)).size;
const finishes = {};
for (const b of bouts) finishes[b.finish] = (finishes[b.finish] ?? 0) + 1;
console.error({count:bouts.length,seconds:[0,.05,.5,.95,1].map(percentile),short,openings,finishes});
assert.equal(short,0,"A standard singles match ended before the opening reserve expired");
assert.ok(duration.at(-1)<=300,"A bout ran past the bell");
assert.ok(openings > bouts.length * .7, "Repeated five-event openings");
function csv(row) {
  return row.map(v=>{
    const value = String(v);
    return /[",\r\n]/.test(value) ? '"' + value.replaceAll('"','""') + '"' : value;
  }).join(",") + "\r\n";
}
process.stdout.write("\uFEFF" + csv(["Release","Rules","Seed","Fighter A","Fighter B","Arena","CPU",
  "Game seconds","Finish","Winner","Opening sequence (first five selected events)","Distinct landed move labels",
  ...metrics.map(e=>e+" events"),"Replay URL (Hard only)"]));
bouts.sort((a,b)=>b.rank-a.rank || a.seconds-b.seconds);
for (const b of bouts) process.stdout.write(csv(b.row));
