// Offline evaluation only. No match policy, replay, or Worker state is persisted.
import {parseArgs} from "node:util";
import {pathToFileURL} from "node:url";
import {evaluateQuality,qualityCases} from "./fight-lab-quality.mjs";

const HOLDOUT_OFFSET=11783;
export const cadenceThresholds=Object.freeze({
  minFamilyImprovement:.005,maxWorstLullIncrease:0,
  maxExtraHitShareSkew:.05,maxExtraWinnerShareSkew:.10
});
const round=x=>Math.round(x*10000)/10000;

export function cadenceSplits(cases=qualityCases()) {
  const holdout=cases.map(item=>({...item,ids:[...item.ids],seed:item.seed+HOLDOUT_OFFSET}));
  return {development:cases,holdout,mirrored:holdout.map(item=>({...item,ids:item.ids.toReversed()}))};
}

export function seatLedger(rows) {
  const totalHits=[0,0],wins=[0,0];let draws=0;
  if(!Array.isArray(rows)||!rows.length)throw Error("Empty cadence fairness receipt");
  for(const row of rows) {
    if(!Array.isArray(row.ids)||row.ids.length!==2||row.ids[0]===row.ids[1]||
       !Array.isArray(row.hits)||row.hits.length!==2||
       !row.hits.every(n=>Number.isSafeInteger(n)&&n>=0)||
       (row.winner!==null&&!row.ids.includes(row.winner)))throw Error("Invalid cadence fairness receipt");
    for(let i=0;i<2;i++)totalHits[i]+=row.hits[i];
    if(row.winner===null)draws++;
    else wins[row.ids.indexOf(row.winner)]++;
  }
  const share=(first,second)=>first+second===0?null:first/(first+second);
  const hitShare=share(...totalHits),winShare=share(...wins);
  return {bouts:rows.length,totalHits,wins,draws,
    seat0HitShare:hitShare===null?null:round(hitShare),
    seat0WinShare:winShare===null?null:round(winShare)};
}

export function fairnessResult(classic,trial) {
  if(classic.length!==trial.length)throw Error("Cadence fairness receipts must use identical fixtures");
  for(let i=0;i<classic.length;i++) {
    const a=classic[i],b=trial[i];
    if(a.seed!==b.seed||a.venue!==b.venue||a.ids?.join("/")!==b.ids?.join("/")||
       a.rules!==b.rules||a.format!==b.format||a.difficulty!==b.difficulty)
      throw Error("Cadence fairness receipts must use identical fixtures");
  }
  const baseline=seatLedger(classic),candidate=seatLedger(trial);
  const skew=(key)=>baseline[key]===null||candidate[key]===null?null:
    round(Math.abs(candidate[key]-.5)-Math.abs(baseline[key]-.5));
  const extraHitShareSkew=skew("seat0HitShare"),extraWinnerShareSkew=skew("seat0WinShare");
  const gates={hitShare:extraHitShareSkew!==null&&extraHitShareSkew<=cadenceThresholds.maxExtraHitShareSkew,
    winnerShare:extraWinnerShareSkew!==null&&extraWinnerShareSkew<=cadenceThresholds.maxExtraWinnerShareSkew};
  return {baseline,candidate,extraHitShareSkew,extraWinnerShareSkew,gates,passed:Object.values(gates).every(Boolean)};
}

export function qualifyCadence(measure,rules,cases=qualityCases(),policy="cadence") {
  if(!["cadence","personality"].includes(policy))throw Error("Unknown offline policy");
  const splits=cadenceSplits(cases);
  const reciprocal={classic:[],[policy]:[]};
  const reports=Object.fromEntries(Object.entries(splits).map(([name,fixtures])=>{
    const audited=options=>{
      const result=measure(options);
      if(name!=="development")reciprocal[options.strategy].push(result);
      return result;
    };
    return [name,evaluateQuality(audited,rules,[policy],fixtures,[policy]).reports[policy]];
  }));
  const fairness=fairnessResult(reciprocal.classic,reciprocal[policy]);
  const improves=r=>r.delta.familyRepeat<=-cadenceThresholds.minFamilyImprovement&&
    r.delta.worstLull<=cadenceThresholds.maxWorstLullIncrease;
  const gates={quality:Object.values(reports).every(row=>row.passed),
    improvement:improves(reports.development)&&improves(reports.holdout)&&improves(reports.mirrored),
    fairness:fairness.passed};
  return {schema:2,rules,policy,scope:"offline-only",canPublish:false,standardReplay:false,
    thresholds:cadenceThresholds,scenariosPerSplit:cases.length,simulatedBouts:cases.length*6,
    ...reports,fairness,gates,passed:Object.values(gates).every(Boolean)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {values}=parseArgs({options:{gate:{type:"boolean"},"verify-determinism":{type:"boolean"},policy:{type:"string",default:"cadence"}},strict:true});
  const [{measureBout},{currentRules}]=await Promise.all([
    import("../src/card-lab.js"),import("../src/simulation.js")
  ]);
  const measure=({strategy,...options})=>measureBout(options,{experimentalCadence:strategy!=="classic",cadenceVariant:strategy});
  const report=qualifyCadence(measure,currentRules,qualityCases(),values.policy);
  if(values["verify-determinism"]&&JSON.stringify(report)!==JSON.stringify(qualifyCadence(measure,currentRules,qualityCases(),values.policy)))
    throw Error("Cadence receipts are not deterministic");
  console.log(JSON.stringify({...report,determinism:values["verify-determinism"]?"identical":"not-run"},null,2));
  if(values.gate&&!report.passed)process.exitCode=1;
}
