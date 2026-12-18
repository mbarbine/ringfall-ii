// Offline diagnostics only: this tool does not add or promote a tactical variant.
import {parseArgs} from "node:util";
import {pathToFileURL} from "node:url";
import {fairnessResult,cadenceThresholds} from "./fight-lab-cadence.mjs";
import {localizeRepeats} from "./fight-lab-reciprocal.mjs";
import {evaluateQuality,qualityCases} from "./fight-lab-quality.mjs";

// Chosen before running. None of these seeds are in prior trial matrices.
export const offsets=Object.freeze([137309,191071]);
const choices=new Set(["cadence","cadence-local"]);
const round=x=>Math.round(x*10000)/10000;
const boutRate=b=>b.ledger.repeatFamily/Math.max(1,b.hits.reduce((n,h)=>n+Math.max(0,h-1),0));

export function orientationCohorts(cases=qualityCases()) {
  const seedIds=new Set();
  return offsets.map(offset=>{
    const original=cases.map(row=>({...row,ids:[...row.ids],seed:row.seed+offset}));
    for(const row of original){
      if(!Number.isSafeInteger(row.seed)||seedIds.has(row.seed))throw Error("Non-unique orientation cohort seed");
      seedIds.add(row.seed);
    }
    return {offset,original,reversed:original.map(row=>({...row,ids:row.ids.toReversed()}))};
  });
}

export function orientationInteraction(original,reversed) {
  if(original.length!==reversed.length||!original.length)throw Error("Missing reciprocal receipts");
  const rows=original.map(([a,b],i)=>{
    const [c,d]=reversed[i];
    if(a.seed!==c.seed||a.venue!==c.venue||a.format!==c.format||a.difficulty!==c.difficulty||
        a.rules!==c.rules||a.ids[0]!==c.ids[1]||a.ids[1]!==c.ids[0])
      throw Error("Receipts are not reciprocal");
    const normal=round(boutRate(b)-boutRate(a)),reverse=round(boutRate(d)-boutRate(c));
    return {ids:[...a.ids],seed:a.seed,venue:a.venue,format:a.format,originalDelta:normal,reversedDelta:reverse,
      interaction:round(Math.abs(normal-reverse))};
  });
  return {improvedBoth:rows.filter(r=>r.originalDelta<0&&r.reversedDelta<0).length,
    regressedBoth:rows.filter(r=>r.originalDelta>0&&r.reversedDelta>0).length,
    discordant:rows.filter(r=>r.originalDelta*r.reversedDelta<0).length,
    largest:rows.sort((a,b)=>b.interaction-a.interaction||a.seed-b.seed).slice(0,6)};
}

function audit(measure,rules,cases,policy) {
  const receipts={classic:[],candidate:[]};
  const run=options=>{
    const result=measure(options);
    receipts[options.strategy==="classic"?"classic":"candidate"].push(result);
    return result;
  };
  const report=evaluateQuality(run,rules,[policy],cases,[policy]).reports[policy];
  return {report,receipts};
}

export function qualifyOrientation(measure,rules,cases=qualityCases(),policy="cadence-local") {
  if(!choices.has(policy))throw Error("Select an existing offline Cadence variant");
  const cohorts=orientationCohorts(cases).map(set=>{
    const a=audit(measure,rules,set.original,policy),b=audit(measure,rules,set.reversed,policy);
    const before=[...a.receipts.classic,...b.receipts.classic],after=[...a.receipts.candidate,...b.receipts.candidate];
    const fairness=fairnessResult(before,after);
    const improves=r=>r.delta.familyRepeat<=-cadenceThresholds.minFamilyImprovement&&
      r.delta.worstLull<=cadenceThresholds.maxWorstLullIncrease;
    const gates={quality:a.report.passed&&b.report.passed,
      improvement:improves(a.report)&&improves(b.report),fairness:fairness.passed};
    return {offset:set.offset,original:a.report,reversed:b.report,fairness,gates,
      localization:{original:localizeRepeats(a.receipts.classic,a.receipts.candidate),
        reversed:localizeRepeats(b.receipts.classic,b.receipts.candidate)},
      orientation:orientationInteraction(
        a.receipts.classic.map((r,i)=>[r,a.receipts.candidate[i]]),
        b.receipts.classic.map((r,i)=>[r,b.receipts.candidate[i]])),
      passed:Object.values(gates).every(Boolean)};
  });
  return {schema:1,rules,policy,scope:"offline-only",canPublish:false,standardReplay:false,
    simulatedBouts:cases.length*offsets.length*4,cohorts,
    passed:cohorts.every(c=>c.passed)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {values}=parseArgs({strict:true,options:{policy:{type:"string"},gate:{type:"boolean"},"verify-determinism":{type:"boolean"}}});
  const [{measureBout},{currentRules}]=await Promise.all([import("../src/card-lab.js"),import("../src/simulation.js")]);
  const measure=({strategy,...opts})=>measureBout(opts,{experimentalCadence:strategy!=="classic",cadenceVariant:strategy});
  const policy=values.policy??"cadence-local";
  const report=qualifyOrientation(measure,currentRules,qualityCases(),policy);
  if(values["verify-determinism"]&&JSON.stringify(qualifyOrientation(measure,currentRules,qualityCases(),policy))!==JSON.stringify(report))
    throw Error("Cadence orientation run is not deterministic");
  console.log(JSON.stringify({...report,determinism:values["verify-determinism"]?"identical":"not-run"},null,2));
  if(values.gate&&!report.passed)process.exitCode=1;
}
