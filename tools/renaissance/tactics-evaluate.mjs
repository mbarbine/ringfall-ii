// The league's linear compiler cannot represent this tree. Run its actual
// discrete actor through spar(), keeping the same receipt and replay format.
import {archetypeOf} from '../../src/cpu-personalities.js';
import {fairnessResult} from '../fight-lab-cadence.mjs';
import {pairedEstimate} from '../refinement-training.mjs';
import {pairedImitation,developmentDecision} from '../refinement-development.mjs';
import {hash,mirrored,policies,leagueOpponent,pairedUtility,round,leagueVerdict} from './league.mjs';
import {actor,loss,options} from './tactics-policy.mjs';

function summarize(rows,key){
  const receipts=rows.map(r=>r[key]),bouts=receipts.length;
  const sum=k=>receipts.reduce((n,r)=>n+r[k],0);
  const wins=receipts.filter((r,i)=>r.winner===r.ids[rows[i].seat]).length;
  const draws=receipts.filter(r=>r.winner===null).length;
  const repeats=sum('repeat'),opportunities=sum('opportunities');
  return {bouts,ticks:sum('ticks'),wins,draws,losses:bouts-wins-draws,utility:round(sum('utility')/bouts),
    distinct:round(sum('distinct')/bouts),repeats,opportunities,repeatRate:round(repeats/Math.max(1,opportunities)),
    issueCount:receipts.reduce((s,m)=>s+m.issues.length,0),
    worstQuietTicks:Math.max(...receipts.map(r=>r.quiet)),
    signalCount:key==='candidate'?rows.reduce((s,r)=>s+r.heroSignals,0):0,
    heroStarts:receipts.reduce((n,r,i)=>n+r.started[rows[i].seat],0),
    heroReads:receipts.reduce((n,r,i)=>n+r.observed[rows[i].seat],0)};
}

function strata(rows,field,seed){
  return Object.fromEntries([...new Set(rows.map(field))].sort().map(name=>{
    const group=rows.filter(r=>field(r)===name);
    return [name,{pairs:group.length/2,delta:group.length>=4?pairedUtility(group,seed):null,
      changed:group.filter(r=>r.changed).length,newFlags:group.filter(r=>r.newFlags.length).length}];
  }));
}

export function assess(fixtures,model,run,{stress=false,diagnostics=false}={}){
  const agent=actor(model),rows=[],groups=[],replays=[],seed=fixtures[0].seed;
  const seen=new Set(),selected=options.map(()=>0);
  let firstChange=false,firstFlag=false;
  for(const pair of fixtures){
    const rival=leagueOpponent(pair.rival),examples=[];
    if(stress?!['clinch','kicks','responsive'].includes(pair.rival):pair.rival!=='brain-v1')
      throw Error('Unexpected tactical comparison');
    for(const seat of [0,1]){
      const card=mirrored(pair,seat),untouched=[],active=[];
      const before=run(card,{policies:policies(null,rival,seat),examples:untouched});
      const after=run(card,{policies:policies(agent,rival,seat),examples:active});
      if(!stress)examples.push(...untouched);
      const baseline=before.receipt,candidate=after.receipt;
      const changed=baseline.eventsSha256!==candidate.eventsSha256;
      const newFlags=candidate.issues.filter(flag=>!baseline.issues.includes(flag));
      const hero=after.trace.filter(t=>t[1]===seat);
      for(const [,,kick,grab] of hero){
        const i=options.findIndex(v=>v&&v[0]===kick&&v[1]===grab);
        if(i<1)throw Error('Unrecognized tactical option');
        selected[i]++;
      }
      selected[0]+=candidate.observed[seat]-hero.length;
      if(diagnostics&&(!seen.has(pair.rival)||changed&&!firstChange||newFlags.length&&!firstFlag)){
        replays.push({index:rows.length,before:before.trace,after:after.trace});
        seen.add(pair.rival);
      }
      firstChange||=changed;
      firstFlag||=newFlags.length>0;
      const sequenceChanged=untouched.length!==active.length||
        untouched.some((r,i)=>r.label!==active[i].label)||baseline.started[seat]!==candidate.started[seat];
      rows.push({seat,rival:pair.rival,opponent:archetypeOf(pair.ids[1]).key,
        baseline,candidate,changed,newFlags,heroSignals:hero.length,sequenceChanged});
    }
    if(!stress)groups.push(examples);
  }
  return {baseline:summarize(rows,'baseline'),candidate:summarize(rows,'candidate'),
    utilityDelta:pairedUtility(rows,seed),newFlags:rows.filter(r=>r.newFlags.length).length,
    changedTrajectories:rows.filter(r=>r.changed).length,optionReads:selected,
    changedSequences:rows.filter(r=>r.sequenceChanged).length,
    fairness:fairnessResult(rows.map(r=>r.baseline),rows.map(r=>r.candidate)),
    imitation:stress?null:pairedImitation(groups,model,null,seed,{fidelity:loss,pairedEstimate}),
    byOpponent:strata(rows,r=>r.opponent,seed),byRival:strata(rows,r=>r.rival,seed),
    byDifficulty:strata(rows,r=>r.baseline.difficulty,seed),byVenue:strata(rows,r=>r.baseline.venue,seed),
    receiptsSha256:hash(rows),...(diagnostics?{rows,replays}:{})};
}

function actionChecks(summary){
  return {changedAcceptedStarts:summary.changedSequences>0,
    moreThanOneActiveOption:summary.optionReads.slice(1).filter(n=>n>0).length>=2};
}

export function selectTactics(validation,panel){
  const base=developmentDecision(validation);
  const checks={...base.checks,...actionChecks(validation),
    probeComplete:panel.bouts===90&&panel.checks.allPairs===true,
    predictiveGain:panel.checks.betterPrediction===true,
    contactCalibration:panel.checks.outcomeCalibration===true,
    acceptedOptions:panel.checks.distinctOptions===true,
    neutralContrast:panel.checks.changedFromNeutral===true,
    imitationContrast:panel.checks.changedFromImitation===true};
  const advanced=base.advanced&&Object.values(checks).every(Boolean);
  return {...base,checks,advanced,selected:advanced?base.selected:'brain-v1',
    pinnedRole:advanced?base.pinnedRole:'rejected-diagnostic-only'};
}

export function verdict(selection,primary,population){
  const result=leagueVerdict(selection,primary,population);
  Object.assign(result.independent,actionChecks(primary));
  Object.assign(result.stress,actionChecks(population));
  result.allStudyChecksPassed&&=[...Object.values(result.independent),...Object.values(result.stress)].every(Boolean);
  return result;
}
