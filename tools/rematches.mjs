// tools/rematches.mjs
import { measureBout } from "../src/card-lab.js";
import { currentRules } from "../src/simulation.js";
import { venues } from "../src/league.js";
const pairs=[["chad","dale"],["beer_bandit_bill","atlas"],["holly_claw","mondo"],["nova","vex"]];
const count=Number(process.argv[2]??80);
if(!Number.isInteger(count)||count<1||count>1000)throw Error("Expected 1–1000 bouts");
for (const rules of new Set([12,13,currentRules])) {
  const bouts=[];
  for(let i=0;i<count;i++) {
    bouts.push(measureBout({ids:pairs[i%4],venue:Object.keys(venues)[i%5],difficulty:"hard",seed:7190+i,rules}));
  }
  const mean=k=>+(bouts.reduce((a,b)=>a+b[k],0)/count).toFixed(3);
  const frequency=key=>Object.fromEntries([...new Set(bouts.map(key))].map(name=>[name,bouts.filter(x=>key(x)===name).length]));
  console.log({rules,count,meanMoves:mean("distinct"),meanFamilies:mean("families"),
    repeatShare:mean("share"),changes:mean("changes"),meanLongestQuiet:mean("quiet"),
    seconds:mean("seconds"),parries:mean("parries"),counters:mean("counters"),
    takeovers:bouts.filter(b=>b.point).length,openings:new Set(bouts.map(x=>x.opening.join("/"))).size,
    flagged:bouts.filter(b=>b.issues.length).length,finish:frequency(b=>b.finish),
    openers:frequency(b=>b.opening[0])});
}
