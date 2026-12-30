// Synthetic training only. Use real alternative starts before assigning
// credit, then keep both tactical coordinates away from persistent clipping.
import {FEATURES,compilePolicy} from '../refinement-policy.js';
import {fidelity} from '../refinement-training.mjs';
import {crossFitDevelopment} from '../refinement-development.mjs';
import {hash,methods,mirrored,round} from './league.mjs';
import {pairedTrial,trialSpec} from './advantage-pair.mjs';
import {fitResidual,fitSpec} from './advantage-fit.mjs';

const {axes,limits}=trialSpec;
const width=FEATURES.length,last=FEATURES.indexOf('last-strike');
export const diversitySpec=Object.freeze({
  target:'accepted-exchange-v1',regression:fitSpec,
  retention:Object.freeze([1,.9375,.875,.75,.625]),maxChange:16,
  objective:'directional-gain-minus-saturation-drift-and-log-loss-v1'
});
const clamp=(x,b)=>Math.max(-b,Math.min(b,x));

// A matched miss can have a real cost. Unobserved alternatives, refusals
// and movement-only reads cannot become positive demonstrations.
export function directCredit(row){
  const {fork,ticks,receipts}=row;
  const absent=()=>({...row,fork:null,effect:0});
  if(!fork?.direct)return absent();
  const duration=ticks-fork.tick+1;
  const windows=receipts.map(r=>r.window);
  if(!windows.some(w=>w.blocks+w.hits[0]+w.hits[1]>0))return absent();
  const scores=windows.map((w,i)=>{
    const start=fork.starts[i],family=start==='punch'?-1:start==='kick'?1:0;
    const same=family!==0&&fork.x[last]===127*family;
    return .5*w.score+.25*w.distinct/(w.attempts+1)+.25*(1-w.quiet/duration)
      -.25*Math.min(1,w.repeats)-.125*Number(start==='grip-miss')-.0625*Number(same);
  });
  return {...row,effect:round(clamp(scores[1]-scores[0],1))};
}

// Preserve the class center and attenuate the two orthogonal contrasts.
// Quantization and trust-region clipping happen before every measurement.
export function contract(weights,anchor,kick,grip){
  if(![kick,grip].every(s=>diversitySpec.retention.includes(s)))throw Error('Unplanned attenuation');
  const result=[...weights];
  for(let i=0;i<width;i++){
    const a=weights[i],b=weights[width+i],c=weights[2*width+i];
    const k=(1-kick)*(b-a)/2,g=(1-grip)*(2*c-a-b)/6;
    for(const [j,v] of [a+k+g,b-k+g,c-2*g].entries()){
      const t=j*width+i;
      result[t]=clamp(anchor[t]+clamp(Math.round(v)-anchor[t],diversitySpec.maxChange),127)||0;
    }
  }
  return result;
}

function signals(weights,views){
  const model=compilePolicy(weights);
  try{return views.map(x=>model.infer(x));}finally{model.close();}
}

function pressure(rows,reference){
  const limitsHit=[0,0];
  let cost=0,shift=0;
  for(const [i,pair] of rows.entries())for(const [j,bias] of pair.entries()){
    const fraction=Math.abs(bias)/limits[j];
    limitsHit[j]+=Number(fraction===1);
    cost+=Math.max(0,4*fraction-3)**2;
    shift+=Math.abs(bias-reference[i][j])/limits[j];
  }
  return {limitsHit,barrier:round(cost/(2*rows.length)),meanShift:round(shift/(2*rows.length))};
}

// Compare learned outputs both with the original anchor and with the
// anchor under identical attenuation. A new temperature alone cannot win.
function alignment(rows,proposal,reference){
  let score=0,changed=0;
  for(const [i,row] of rows.entries()){
    if(!row.fork)continue;
    const axis=axes.indexOf(row.axis),shift=proposal[i][axis]-reference[i][axis];
    score+=row.effect*shift/(2*limits[axis]);
    changed+=Number(shift!==0);
  }
  return {alignment:round(score/rows.length),changed};
}

export function fitDiversity(anchor,prior,examples,trials){
  const rows=trials.map(directCredit);
  const learned=fitResidual(anchor,prior,examples,rows);
  const views=examples.map(r=>r.x),contexts=rows.map(r=>r.fork?.x??views[0]);
  const base=signals(anchor,views),initial=signals(anchor,contexts);
  const original={...pressure(base,base),imitation:fidelity(examples,anchor,prior)};
  const candidates=[];
  let selected=null,weights=[...anchor];
  if(learned.fit.scale>0)for(const kick of diversitySpec.retention)for(const grip of diversitySpec.retention){
    const proposal=contract(learned.weights,anchor,kick,grip);
    const control=contract(anchor,anchor,kick,grip);
    const after=signals(proposal,contexts);
    const update=alignment(rows,after,signals(control,contexts)),overall=alignment(rows,after,initial);
    const metrics=pressure(signals(proposal,views),base),imitation=fidelity(examples,proposal,prior);
    const cost=Math.max(0,imitation.nll-original.imitation.nll);
    const score=round(Math.min(update.alignment,overall.alignment)-.025*metrics.barrier
      -.03*metrics.meanShift-.25*cost);
    const eligible=update.alignment>0&&overall.alignment>0&&cost<=fitSpec.maxNllCost&&
      imitation.nll<imitation.priorNll&&metrics.limitsHit.every((n,i)=>n<=original.limitsHit[i])&&
      metrics.barrier<=original.barrier;
    const candidate={kick,grip,scale:learned.fit.scale,...update,overall,...metrics,imitation,
      score,eligible,sha256:hash(proposal)};
    candidates.push(candidate);
    if(eligible&&score>(selected?.score??-.025*original.barrier)){
      selected=candidate;
      weights=proposal;
    }
  }
  const byAxis=Object.fromEntries(axes.map(axis=>{
    const all=trials.filter(r=>r.axis===axis),direct=rows.filter(r=>r.axis===axis&&r.fork);
    return [axis,{arms:2*all.length,reads:all.reduce((s,r)=>s+r.reads,0),
      divergences:all.filter(r=>r.fork).length,acceptedContrasts:all.filter(r=>r.fork?.direct).length,
      withContact:direct.length,directWithEffect:direct.filter(r=>r.effect!==0&&
        r.receipts[0].window.score!==r.receipts[1].window.score).length}];
  }));
  return {weights,byAxis,fit:{original,regression:learned.fit,scale:selected?.scale??0,
    candidates:selected?[selected]:[],evaluated:candidates.length,gridSha256:hash(candidates),
    changedCoefficients:weights.filter((v,i)=>v!==anchor[i]).length}};
}

export function developDiversity({teachers,curriculum},seed,run,check){
  const receipts=[],groups=teachers.map(card=>{
    const rows=[];
    for(const seat of [0,1])receipts.push(run(mirrored(card,seat),{examples:rows}).receipt);
    return {...card,rows};
  });
  const examples=groups.flatMap(g=>g.rows);
  const {weights:anchor,clone,crossFit}=crossFitDevelopment(groups,seed,methods);
  const trials=[],rounds=[],prior=clone.prior;
  let champion=anchor,historical=anchor;
  for(const fixtures of curriculum){
    const snapshots={champion,historical,clone:clone.weights};
    for(const pair of fixtures)for(const seat of [0,1]){
      check();
      trials.push(pairedTrial(pair,seat,snapshots,check));
    }
    const {weights,byAxis,fit}=fitDiversity(anchor,prior,examples,trials);
    rounds.push({difficulty:fixtures[0].difficulty,byAxis,fit,proposalSha256:hash(weights),
      snapshots:Object.fromEntries(Object.entries(snapshots).map(([k,v])=>[k,hash(v)]))});
    historical=champion;
    champion=weights;
  }
  const training={teacherBouts:receipts.length,examples:examples.length,trainingArms:2*trials.length,
    teachersSha256:hash(receipts),examplesSha256:hash(examples),trialsSha256:hash(trials),
    crossFit,rounds,byAxis:rounds.at(-1).byAxis,anchorSha256:hash(anchor),proposalSha256:hash(champion)};
  return {weights:champion,anchor,prior,training};
}
