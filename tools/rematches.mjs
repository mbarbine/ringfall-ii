// tools/rematches.mjs
import { measureBout } from "../src/card-lab.js";
import { currentRules } from "../src/simulation.js";
import { roster, venues } from "../src/league.js";

const matrix = process.argv[2] === "--venues";
const all = matrix || process.argv[2] === "--roster";
const pairs = all
  ? roster.flatMap(a => roster.filter(b => a !== b).map(b => [a.id,b.id]))
  : [["chad","dale"], ["beer_bandit_bill","atlas"], ["holly_claw","mondo"], ["nova","vex"]];
const sites = Object.keys(venues);
const size = all ? pairs.length : Number(process.argv[2] ?? 80);
const count = matrix ? size * sites.length : size;
if (!Number.isInteger(size) || size < 1 || size > 1000) throw Error("Expected 1–1000 bouts");

// Hold each pair's seed fixed across venues to isolate the effect of the arena.
for (const rules of matrix ? [17,currentRules] : new Set([12,13,14,15,16,17,currentRules])) {
  const bouts = Array.from({length:count}, (_,i) => {
    const pairing = matrix ? Math.floor(i / sites.length) : i;
    return measureBout({
      ids:pairs[pairing % pairs.length], venue:sites[i % sites.length], difficulty:"hard",
      seed:(all ? 83000 : 7190) + pairing, rules
    });
  });
  const mean = k => +(bouts.reduce((a,b) => a + b[k],0) / count).toFixed(3);
  const frequency = key => {
    const values = bouts.map(key);
    return Object.fromEntries([...new Set(values)].map(name => [name,values.filter(x => x === name).length]));
  };
  // A wrestler's first clean contact is never a repeat. Weight by contacts
  // so a short bout cannot swing the whole card's rate.
  const opportunities = bouts.flatMap(b => b.hits).reduce((n,hits) => n + Math.max(0,hits - 1),0);
  const repeats = bouts.reduce((n,b) => n + b.repeats,0);
  const flagged = bouts.filter(b => b.issues.length);
  console.log({
    rules, count, carryKinds:new Set(bouts.flatMap(b=>b.carries.landed)).size,
    carryAttempts:bouts.reduce((n,b)=>n+b.carries.attempts,0),
    carryEscapes:bouts.reduce((n,b)=>n+b.carries.escapes,0),
    carryReversals:bouts.reduce((n,b)=>n+b.carries.reversals,0),
    carryLandings:bouts.flatMap(b=>b.carries.landed).length,
    firstSeconds:mean("firstSeconds"),
    slowestStart:Math.max(...bouts.map(b=>b.firstSeconds)),
    meanMoves:mean("distinct"), meanFamilies:mean("families"),
    withHighKick:bouts.filter(b => b.highKicks).length, throwKinds:mean("throwKinds"),
    min:Math.min(...bouts.map(b => b.seconds)), max:Math.max(...bouts.map(b => b.seconds)),
    repeatShare:+(repeats / Math.max(1,opportunities)).toFixed(4),
    changes:mean("changes"), meanLongestQuiet:mean("quiet"),
    seconds:mean("seconds"), parries:mean("parries"), counters:mean("counters"),
    takeovers:bouts.filter(b => b.point).length, openings:new Set(bouts.map(x => x.opening.join("/"))).size,
    flagged:flagged.length, finish:frequency(b => b.finish),
    issues:flagged.map(b => [b.seed,b.venue,b.issues.join(", ")]), openers:frequency(b => b.opening[0])
  });
}
