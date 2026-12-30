// src/trials.js
// Compare bounded CPU policies on identical fights. Only spectator bookings
// consume the winner; player inputs, damage and ranked rules stay authoritative.
export const strategies=Object.freeze(["classic","pressure","variety","counter"]);
const round=n=>Math.round(n*100)/100;
const mean=(items,key)=>items.length?round(items.reduce((n,p)=>n+p[key],0)/items.length):0;
export const merit=b=>Math.min(b.families,15)*.47+Math.min(b.changes,14)*.32+
  Math.min(b.distinct,18)*.26-24*b.share-Math.max(0,b.quiet-5)*.67-
  Math.max(0,b.firstSeconds-3)*.7-12*b.issues.length;
const valid=b=>b && [b.families,b.changes,b.distinct,b.share,b.quiet,b.firstSeconds]
  .every(Number.isFinite) && Array.isArray(b.issues) &&
  (b.ticks==null || Number.isFinite(b.ticks) && b.ticks>0 && b.ticks<=21600) &&
  (b.hits==null || Array.isArray(b.hits) && b.hits.length===2 &&
    b.hits.every(n=>Number.isInteger(n)&&n>=0) && b.hits[0]+b.hits[1]>=b.distinct &&
    b.hits[0]+b.hits[1]<=b.ticks/4);
const compare=(a,b)=>({gain:round(merit(b)-merit(a)),flags:b.issues.length-a.issues.length,
  repeat:round(b.share-a.share),quiet:round(b.quiet-a.quiet)});
const safe=p=>p.flags<=0 && p.repeat<=.06 && p.quiet<4;

export function trial(cycle,baseline,history=[],run) {
  // Existing callers measure synchronously. The scheduled path instead
  // delegates to the same incremental bout driver at each comparison.
  return trialRounds(cycle,baseline,history,function* (options){return run(options);}).next().value;
}

export function* trialRounds(cycle,baseline,history,run) {
  const prior=history[0]?.trial;
  const incumbent=strategies.includes(prior?.selected)?prior.selected:"classic";
  const alternatives=strategies.filter(p=>p!==incumbent);
  const challenger=alternatives[(cycle>>>0)%alternatives.length];
  const hypothesis={
    classic:"Check whether the original policy recovers quality lost by a previous promotion.",
    pressure:"Test whether earlier engagement reduces quiet stretches without adding repeated attacks.",
    variety:"Test whether a stronger recent-move penalty improves distinct landed exchanges.",
    counter:"Test whether reacting to committed attacks produces more two-sided exchanges."
  }[challenger];
  const pairs=[],incumbentChecks=[];
  const failures=[];
  for(const [i,b] of baseline.slice(0,8).entries()) {
    if(!valid(b)){failures.push({index:i,reason:"Invalid baseline"});continue;}
    const opts={ids:b.ids,seed:b.seed,venue:b.venue,rules:b.rules,difficulty:b.difficulty,
      format:b.format};
    let stage="incumbent";
    try {
      const a=incumbent==="classic"?b:yield* run({...opts,strategy:incumbent});
      if(!valid(a))throw Error("Invalid incumbent metrics");
      const split=i<4?"training":i<6?"holdout-a":"holdout-b";
      incumbentChecks.push({seed:b.seed,split,...compare(b,a)});
      stage="challenger";
      const c=challenger==="classic"?b:yield* run({...opts,strategy:challenger});
      if(!valid(c))throw Error("Invalid candidate metrics");
      pairs.push({seed:b.seed,ids:b.ids,venue:b.venue,
        split,
        ...compare(a,c),incumbentVsBaseline:compare(b,a)});
    } catch(error) {
      failures.push({index:i,seed:b.seed,stage,reason:String(error.message).slice(0,160)});
    }
  }
  const train=pairs.filter(p=>p.split==="training");
  const holds=["holdout-a","holdout-b"].map(name=>pairs.filter(p=>p.split===name));
  const gain=mean(train,"gain");
  const holdouts=holds.map(p=>mean(p,"gain"));
  const complete=pairs.length===8 && failures.length===0 &&
    new Set(pairs.map(p=>p.seed)).size===8;
  const regressions=incumbentChecks.filter(p=>p.split!=="training");
  const rollback=incumbent!=="classic" && (failures.some(p=>p.stage==="incumbent") ||
    (regressions.length===4 && mean(regressions,"gain")<-.5) || regressions.some(p=>!safe(p)));
  const gates={complete,training:gain>.35,
    holdouts:holds.every(p=>p.length===2 && mean(p,"gain")>0 && p.every(x=>x.gain>=0)),
    quality:pairs.every(safe)};
  const promote=Object.values(gates).every(Boolean) && !rollback;
  return {schema:1,scope:"spectator-cpu",incumbent,challenger,hypothesis,gain,
    holdout:mean(pairs.filter(p=>p.split!=="training"),"gain"),holdouts,
    selected:rollback?"classic":promote?challenger:incumbent,
    decision:rollback?"rollback":promote?"promote":"retain",gates,pairs,incumbentChecks,failures};
}
