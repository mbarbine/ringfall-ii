// Diagnostic only. Re-run reciprocal matches with an existing strategy.
import {roster,currentRules} from '../../src/league.js';
import {measureBout} from '../../src/card-lab.js';
import {fullMatchFixtures,summarizeFullMatches} from '../fight-lab-full-match-diversity.mjs';

function run(start,pairs,levels,strategy){
  const cards=fullMatchFixtures(roster.map(p=>p.id),start,pairs);
  const rows=cards.map((card,i)=>measureBout({...card,rules:currentRules,strategy,
    difficulty:levels[Math.floor(i/2)%levels.length]}));
  const result=summarizeFullMatches(rows);
  const totals={};
  for(const r of rows)for(const k of ['grips','escapes','turns','misses','repeatFamily'])
    totals[k]=(totals[k]??0)+r.ledger[k];
  const counts=a=>Object.fromEntries([...new Set(a)].map(k=>[k,a.filter(x=>x===k).length]));
  return {...result,start,levels,strategy,totals,openings:new Set(rows.map(r=>r.opening.join('/'))).size,
    repeatOpenings:result.paired.filter(p=>p.repeatOpening).length,
    landedCarries:counts(rows.flatMap(r=>r.carries.landed)),
    issues:counts(rows.flatMap(r=>r.issues)),canPublish:false};
}
console.log(JSON.stringify({
  baseline:run(730001,5,['normal'],'classic'),
  experiment:run(730001,5,['normal'],'variety'),
  holdout:run(740001,24,['rookie','normal','hard'],'classic'),
  holdoutExperiment:run(740001,24,['rookie','normal','hard'],'variety')
},null,2));
