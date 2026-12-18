// tools/fight-lab-quality.mjs
// Offline release diagnostic; never publishes a Fight Lab policy.
import {parseArgs} from "node:util";
import {pathToFileURL} from "node:url";

const policies=Object.freeze(["pressure","variety","counter"]);
const pairings=[
  ["chad","dale"], ["holly_claw","mondo"], ["nova","vex"], ["wrecking_ball","gil"]
];
export const thresholds=Object.freeze({
  exactRepeatIncrease:.04, familyRepeatIncrease:.06, firstContactP90Increase:1,
  worstLullIncrease:3, maxNewFlags:0, maxNewOneSided:0
});

export function qualityCases() {
  return ["dome","turkey_dome","yard","backstage","underground"].flatMap((venue,v)=>
    pairings.map((ids,i)=>({
      ids:[...ids],venue,seed:84001+31*v+i,difficulty:i%2?"normal":"hard",
      format:v>=2&&i%2?"brawl":"standard"
    })));
}

const flag=(bout,id)=>bout.issues.includes(id);
const round=n=>Math.round(n*10000)/10000;
const mean=(rows,key)=>round(rows.reduce((n,row)=>n+row[key],0)/rows.length);
const rate=(rows,key)=>{
  // The first landed contact per fighter cannot be an immediate repeat.
  const opportunities=rows.reduce((n,row)=>n+row.hits.reduce((s,h)=>s+Math.max(0,h-1),0),0);
  return rows.reduce((n,row)=>n+(key==="exact"?row.repeats:row.ledger.repeatFamily),0)/Math.max(1,opportunities);
};

function summarize(rows) {
  const first=rows.map(row=>row.firstSeconds).sort((a,b)=>a-b);
  return {
    count:rows.length,exactRepeat:round(rate(rows,"exact")),familyRepeat:round(rate(rows,"family")),
    firstContactP90:first[Math.ceil(first.length*.9)-1],worstLull:Math.max(...rows.map(row=>row.quiet)),
    longestFamilyRun:Math.max(...rows.map(row=>row.ledger.longest)),
    meanDistinct:mean(rows,"distinct"),meanChanges:mean(rows,"changes"),
    oneSided:rows.filter(row=>flag(row,"one-sided")).length,
    flagged:rows.filter(row=>row.issues.length).length,
    distinctOpenings:new Set(rows.map(row=>JSON.stringify(row.opening))).size,
    finishes:Object.fromEntries([...new Set(rows.map(row=>row.finish))].sort().map(f=>[f,rows.filter(row=>row.finish===f).length]))
  };
}

function compare(pairs) {
  const baseline=summarize(pairs.map(pair=>pair.classic));
  const candidate=summarize(pairs.map(pair=>pair.candidate));
  const newFlags=pairs.filter(({classic,candidate})=>!classic.issues.length&&candidate.issues.length);
  const newOneSided=pairs.filter(({classic,candidate})=>!flag(classic,"one-sided")&&flag(candidate,"one-sided"));
  const delta={
    exactRepeat:round(candidate.exactRepeat-baseline.exactRepeat),
    familyRepeat:round(candidate.familyRepeat-baseline.familyRepeat),
    firstContactP90:round(candidate.firstContactP90-baseline.firstContactP90),
    worstLull:round(candidate.worstLull-baseline.worstLull),
    newFlags:newFlags.length,newOneSided:newOneSided.length
  };
  const gates={
    exactRepeat:delta.exactRepeat<=thresholds.exactRepeatIncrease,
    familyRepeat:delta.familyRepeat<=thresholds.familyRepeatIncrease,
    firstContactP90:delta.firstContactP90<=thresholds.firstContactP90Increase,
    worstLull:delta.worstLull<=thresholds.worstLullIncrease,
    newFlags:delta.newFlags<=thresholds.maxNewFlags,
    newOneSided:delta.newOneSided<=thresholds.maxNewOneSided
  };
  // Keep every regression reproducible without printing the internal event buffer.
  const regressions=pairs.map(({scenario,classic,candidate})=>({
    ...scenario,addedIssues:candidate.issues.filter(issue=>!classic.issues.includes(issue)),
    cleanContactDelay:round(candidate.firstSeconds-classic.firstSeconds),
    lullIncrease:round(candidate.quiet-classic.quiet),
    familyRunIncrease:candidate.ledger.longest-classic.ledger.longest,
    winner:candidate.winner,finish:candidate.finish
  })).filter(row=>row.addedIssues.length||row.cleanContactDelay>1||row.lullIncrease>3||row.familyRunIncrease>2);
  return {baseline,candidate,delta,gates,regressions,passed:Object.values(gates).every(Boolean)};
}

function checkedBout(measure,scenario,strategy) {
  const result=measure({...scenario,ids:[...scenario.ids],strategy});
  if(result?.seed!==scenario.seed||result.rules!==scenario.rules||result.venue!==scenario.venue||
     result.strategy!==strategy||result.format!==scenario.format||result.difficulty!==scenario.difficulty||
     result.ids?.join("/")!==scenario.ids.join("/")||
     !Array.isArray(result.hits)||result.hits.length!==2||
     !result.hits.every(n=>Number.isSafeInteger(n)&&n>=0)||
     !Array.isArray(result.issues)||!Array.isArray(result.opening)||typeof result.finish!=="string"||
     ![result.firstSeconds,result.quiet,result.distinct,result.changes,result.repeats,result.ledger?.repeatFamily,
       result.ledger?.longest].every(n=>Number.isFinite(n)&&n>=0)) {
    throw Error("Invalid or mismatched Fight Lab receipt for "+JSON.stringify({...scenario,strategy}));
  }
  const opportunities=result.hits.reduce((sum,h)=>sum+Math.max(0,h-1),0);
  if(result.repeats>opportunities||result.ledger.repeatFamily>opportunities) {
    throw Error("Impossible Fight Lab repeat count for "+JSON.stringify({...scenario,strategy}));
  }
  return result;
}

export function evaluateQuality(measure,rules,selected=policies,cases=qualityCases(),allowed=policies) {
  if(typeof measure!=="function"||!Number.isSafeInteger(rules)||rules<1||
     !Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length||
     selected.some(policy=>!allowed.includes(policy))||!Array.isArray(cases)||!cases.length||cases.length>100||
     new Set(cases.map(row=>row.seed)).size!==cases.length) throw Error("Invalid Fight Lab matrix");
  const baseline=cases.map(row=>{
    const scenario={...row,rules};
    return {scenario,classic:checkedBout(measure,scenario,"classic")};
  });
  const reports=Object.fromEntries(selected.map(policy=>{
    const result=compare(baseline.map(({scenario,classic})=>({
      scenario,classic,candidate:checkedBout(measure,scenario,policy)
    })));
    return [policy,result];
  }));
  return {schema:1,rules,thresholds,cases,reports,passed:Object.values(reports).every(report=>report.passed)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {values}=parseArgs({options:{policy:{type:"string"},gate:{type:"boolean"}},strict:true});
  if(values.gate&&!values.policy)throw Error("--gate requires --policy <pressure|variety|counter>");
  const [{measureBout},{currentRules}]=await Promise.all([
    import("../src/card-lab.js"),import("../src/simulation.js")
  ]);
  const report=evaluateQuality(measureBout,currentRules,values.policy?[values.policy]:policies);
  console.log(JSON.stringify(report,null,2));
  if(values.gate&&!report.passed)process.exitCode=1;
}
