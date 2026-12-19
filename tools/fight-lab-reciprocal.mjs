// tools/fight-lab-reciprocal.mjs
// Offline paired, reversed-seat and fresh-seed qualification. Never selects a live policy.
import {parseArgs} from "node:util";
import {pathToFileURL} from "node:url";
import {cadenceSplits,fairnessResult,cadenceThresholds} from "./fight-lab-cadence.mjs";
import {evaluateQuality,qualityCases} from "./fight-lab-quality.mjs";

// Preregistered before running the trial. These are not tuning seeds.
// Reversing the fixed pairings keeps identities, venue and seed comparable.
export const unseenOffset=94671;
const round=n=>Math.round(n*10000)/10000;
const exposure=row=>row.hits.reduce((n,h)=>n+Math.max(0,h-1),0);
const rate=row=>row.ledger.repeatFamily/Math.max(1,exposure(row));

export function reciprocalCases(rows=qualityCases()) {
  const first=rows.map(r=>({...r,seed:r.seed+unseenOffset,ids:[...r.ids]}));
  return {first,reversed:first.map(r=>({...r,ids:r.ids.toReversed()}))};
}

function evaluate(measure,rules,policy,fixtures) {
  const receipts={classic:[],[policy]:[]};
  const measureAndCollect=options=>{
    const result=measure(options);
    receipts[options.strategy].push(result);
    return result;
  };
  const quality=evaluateQuality(measureAndCollect,rules,[policy],fixtures,[policy]).reports[policy];
  return {quality,receipts};
}

export function localizeRepeats(classic,trial) {
  fairnessResult(classic,trial); // assert same paired fixtures and valid seats/winners
  const rows=classic.map((before,i)=>{
    const after=trial[i];
    return {ids:[...before.ids],venue:before.venue,seed:before.seed,format:before.format,
      baselineRepeats:before.ledger.repeatFamily,candidateRepeats:after.ledger.repeatFamily,
      baselineOpportunities:exposure(before),candidateOpportunities:exposure(after),
      delta:round(rate(after)-rate(before))};
  });
  const groups=new Map();
  for(const row of rows) {
    const v=groups.get(row.venue)??{venue:row.venue,bouts:0,baselineRepeats:0,candidateRepeats:0,
      baselineOpportunities:0,candidateOpportunities:0};
    v.bouts++;
    for(const key of ["baselineRepeats","candidateRepeats","baselineOpportunities","candidateOpportunities"])v[key]+=row[key];
    groups.set(row.venue,v);
  }
  const venues=[...groups.values()].map(row=>({...row,delta:round(row.candidateRepeats/Math.max(1,row.candidateOpportunities)-
    row.baselineRepeats/Math.max(1,row.baselineOpportunities))})).sort((a,b)=>b.delta-a.delta||a.venue.localeCompare(b.venue));
  return {regressed:rows.filter(r=>r.delta>0).length,improved:rows.filter(r=>r.delta<0).length,
    venues,worst:rows.filter(r=>r.delta>0).sort((a,b)=>b.delta-a.delta||a.seed-b.seed).slice(0,6)};
}

export function qualifyReciprocal(measure,rules,rows=qualityCases()) {
  const known=evaluate(measure,rules,"cadence",cadenceSplits(rows).mirrored);
  const localization=localizeRepeats(known.receipts.classic,known.receipts.cadence);
  const {first,reversed}=reciprocalCases(rows);
  const a=evaluate(measure,rules,"cadence-local",first),b=evaluate(measure,rules,"cadence-local",reversed);
  const fairness=fairnessResult([...a.receipts.classic,...b.receipts.classic],
    [...a.receipts["cadence-local"],...b.receipts["cadence-local"]]);
  const improves=r=>r.delta.familyRepeat<=-cadenceThresholds.minFamilyImprovement&&
    r.delta.worstLull<=cadenceThresholds.maxWorstLullIncrease;
  const gates={quality:a.quality.passed&&b.quality.passed,
    improvement:improves(a.quality)&&improves(b.quality),fairness:fairness.passed};
  return {schema:1,rules,scope:"offline-only",policy:"cadence-local",canPublish:false,standardReplay:false,
    unseenOffset,simulatedBouts:rows.length*6,known:{delta:known.quality.delta,localization},
    unseen:{first:a.quality,reversed:b.quality},fairness,gates,passed:Object.values(gates).every(Boolean)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [{measureBout},{currentRules}]=await Promise.all([import("../src/card-lab.js"),import("../src/simulation.js")]);
  const {values}=parseArgs({options:{policy:{type:"string",default:"variety"},gate:{type:"boolean"}}});
  const selected=[values.policy],cases=qualityCases();
  const swap=rows=>rows.map(row=>({...row,ids:[...row.ids].reverse()}));
  const fresh=cases.map(row=>({...row,seed:row.seed+140000}));
  const reports={development:evaluateQuality(measureBout,currentRules,selected,cases),
   reciprocal:evaluateQuality(measureBout,currentRules,selected,swap(cases)),
   fresh:evaluateQuality(measureBout,currentRules,selected,fresh),
   freshReciprocal:evaluateQuality(measureBout,currentRules,selected,swap(fresh))};
  const passed=Object.values(reports).every(report=>report.passed);
  console.log(JSON.stringify({schema:1,rules:currentRules,policy:values.policy,passed,reports,
   caveat:"Offline repeat/lull/one-sided gates only; no competitive fairness or human signoff."},null,2));
  if(values.gate&&!passed)process.exitCode=1;
}
