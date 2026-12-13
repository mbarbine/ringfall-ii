// tools/show-lab.mjs
import assert from "node:assert/strict";
import { measureBout } from "../src/card-lab.js";
import { shortlist, selectShow, showRepeats, finishFamily } from "../src/show.js";
import { currentRules } from "../src/simulation.js";

const rounds=Number(process.argv[2]??18);
assert.ok(Number.isInteger(rounds)&&rounds>=2&&rounds<=100);
const history=[], finishes=new Set(), formats=new Set();
let baseline=0,selected=0,matHits=0,flags=0,avoidableCycles=0;
for(let i=0;i<rounds;i++){
  const seed=Math.imul(421+i,2654435761)>>>0;
  const field=shortlist(history,seed).map(measureBout);
  const pick=selectShow(field,history,seed);
  assert.ok(pick && pick.rules===currentRules);
  assert.notEqual(history.at(-1)?.venue,pick.venue);
  assert.ok(!history.slice(-2).some(h=>h.ids.some(id=>pick.ids.includes(id))));
  assert.ok(!history.slice(-24).some(h=>h.ids.every(id=>pick.ids.includes(id))));
  const clean=field.filter(b=>!b.issues.length);
  if(clean.some(b=>!showRepeats(b,history)) && showRepeats(pick,history))avoidableCycles++;
  assert.deepEqual(measureBout(pick),pick,"a selected seed must replay the measured result exactly");
  history.push(pick);
  finishes.add(finishFamily(pick.finish));formats.add(pick.format);
  baseline+=field[0].share;selected+=pick.share;
  matHits+=field.reduce((n,b)=>n+(b.matHits??0),0);
  flags+=pick.issues.length;
  console.log(JSON.stringify({seed:pick.seed,pair:pick.ids,venue:pick.venue,format:pick.format,finish:pick.finish,
    moves:pick.distinct,repeats:pick.share,quiet:pick.quiet,matHits:pick.matHits??0,issues:pick.issues}));
}
const summary={rounds,matHits,flags,avoidableCycles,finishFamilies:finishes.size,formats:formats.size,
  baseline:baseline/rounds,selected:selected/rounds};
console.log(JSON.stringify(summary,null,2));
assert.equal(avoidableCycles,0);
assert.ok(selected/rounds<.24 && flags<rounds);
if(rounds>=12)assert.ok(finishes.size>=3 && formats.size>=3);
