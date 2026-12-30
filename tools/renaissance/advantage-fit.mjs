// Fit a residual in the two actual tactical coordinates. All of these
// observations come from development. No validation fixtures enter this file.
import {FEATURES,FEATURE_SCALE,WEIGHT_SCALE,validObservation,compilePolicy} from '../refinement-policy.js';
import {fidelity} from '../refinement-training.mjs';
import {mean,round,hash} from './league.mjs';
import {trialSpec} from './advantage-pair.mjs';

export const fitSpec=Object.freeze({
  estimator:'paired-ridge-v1',ridge:Object.freeze([16,4,1]),effectScale:4,
  scales:Object.freeze([1,.5,.25,.125]),maxChange:24,maxNllCost:.025
});
const width=FEATURES.length;
const clip=(v,c)=>Math.max(-c,Math.min(c,v));
const zeros=()=>Array(width).fill(0);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);

// Keep both seat orders together. An unchanged trajectory contributes
// neither a fake observation nor a vote for either direction.
function groupsOf(trials){
  if(!Array.isArray(trials)||trials.length<4||trials.length>90||trials.length%2)
    throw Error('Expected bounded reciprocal trials');
  const seeds=new Set(),groups=[];
  for(let i=0;i<trials.length;i+=2){
    const rows=trials.slice(i,i+2),{seed,axis,offset,rival}=rows[0];
    if(!Number.isSafeInteger(seed)||seeds.has(seed)||!trialSpec.axes.includes(axis)||
      rows.some((r,k)=>r.seed!==seed||r.seat!==k||r.axis!==axis||r.offset!==offset||r.rival!==rival||
        !Number.isFinite(r.effect)||Math.abs(r.effect)>1||
        (r.fork===null?r.effect!==0:!validObservation(r.fork?.x))))
      throw Error('Invalid paired training evidence');
    seeds.add(seed);
    groups.push(rows.filter(r=>r.fork).map(r=>({
      x:r.fork.x.map(v=>v/FEATURE_SCALE),axis:trialSpec.axes.indexOf(axis),
      target:clip(r.effect*fitSpec.effectScale,1)
    })));
  }
  return groups;
}

// The normal equations are positive definite with the fixed positive ridge.
// Each reciprocal fixture has at most one unit of total weight.
function estimate(groups,ridge,omit=-1){
  return trialSpec.axes.map((_,axis)=>{
    const gram=Array.from({length:width},zeros),response=zeros();
    for(const [g,rows] of groups.entries())if(g!==omit){
      for(const row of rows)if(row.axis===axis){
        for(let j=0;j<width;j++){
          const a=.5*row.x[j];
          response[j]+=a*row.target;
          for(let k=0;k<width;k++)gram[j][k]+=a*row.x[k];
        }
      }
    }
    for(let i=0;i<width;i++)gram[i][i]+=ridge;
    for(let i=0;i<width;i++){
      if(!(gram[i][i]>0))throw Error('Invalid regularized training matrix');
      for(let j=i+1;j<width;j++){
        const factor=gram[j][i]/gram[i][i];
        for(let k=i;k<width;k++)gram[j][k]-=factor*gram[i][k];
        response[j]-=factor*response[i];
      }
    }
    const beta=zeros();
    for(let i=width-1;i>=0;i--){
      for(let j=i+1;j<width;j++)response[i]-=beta[j]*gram[i][j];
      beta[i]=response[i]/gram[i][i];
    }
    if(!beta.every(Number.isFinite))throw Error('Nonfinite treatment fit');
    return beta;
  });
}

// Leave out the entire reciprocal fixture. Use the largest regularizer
// within one paired standard error of the best prediction loss.
function regularization(groups){
  const cost=(rows,coefficients)=>rows.reduce((s,{x,axis,target})=>
    s+.5*((coefficients?dot(x,coefficients[axis]):0)-target)**2,0);
  const losses=fitSpec.ridge.map(strength=>
    groups.map((rows,i)=>cost(rows,estimate(groups,strength,i))));
  const risk=losses.map(mean),best=risk.indexOf(Math.min(...risk));
  const settings=losses.map((values,j)=>{
    const diffs=values.map((loss,i)=>loss-losses[best][i]),excess=mean(diffs);
    const se=Math.sqrt(diffs.reduce((s,x)=>s+(x-excess)**2,0)/(diffs.length*(diffs.length-1)));
    return {ridge:fitSpec.ridge[j],mse:round(risk[j]),standardError:round(se),eligible:excess<=se};
  });
  return {zeroMse:round(mean(groups.map(rows=>cost(rows,null)))),settings,best,
    chosen:settings.findIndex(s=>s.eligible)};
}

// A zero-sum logit displacement [-k-g, k-g, 2g] changes kick by
// 40*k/WEIGHT_SCALE and grip by 54*g/WEIGHT_SCALE, before rounding
// and clipping in the original policy compiler.
function project(anchor,[kick,grip],scale){
  const result=[...anchor];
  for(let i=0;i<width;i++){
    const k=scale*kick[i]*trialSpec.limits[0]*WEIGHT_SCALE/40;
    const g=scale*grip[i]*trialSpec.limits[1]*WEIGHT_SCALE/54;
    for(const [j,d] of [-k-g,k-g,2*g].entries()){
      const index=j*width+i;
      result[index]=clip(anchor[index]+clip(Math.round(d),fitSpec.maxChange),127)||0;
    }
  }
  return result;
}

// This is a training diagnostic after quantization. It is not a causal
// estimate at intermediate biases. Validation plays the actual proposal.
function alignment(trials,anchor,proposal){
  const before=compilePolicy(anchor),after=compilePolicy(proposal);
  let changed=0,score=0;
  try{
    for(const {axis,fork,effect} of trials){
      if(!fork)continue;
      const i=trialSpec.axes.indexOf(axis);
      const shift=after.infer(fork.x)[i]-before.infer(fork.x)[i];
      changed+=Number(shift!==0);
      score+=effect*shift/(2*trialSpec.limits[i]);
    }
  }finally{before.close();after.close();}
  return {changed,alignment:round(score/trials.length)};
}

export function fitResidual(anchor,prior,examples,trials){
  const groups=groupsOf(trials),calibration=regularization(groups);
  const coefficients=estimate(groups,fitSpec.ridge[calibration.chosen]);
  const base=fidelity(examples,anchor,prior);
  let weights=[...anchor],scale=0;
  const candidates=fitSpec.scales.map(step=>{
    const proposal=project(anchor,coefficients,step);
    const imitation=fidelity(examples,proposal,prior),movement=alignment(trials,anchor,proposal);
    const eligible=movement.alignment>0&&imitation.nll<imitation.priorNll&&
      imitation.nll<=base.nll+fitSpec.maxNllCost;
    if(!scale&&eligible){scale=step;weights=proposal;}
    return {scale:step,model:hash(proposal),...movement,imitation,eligible};
  });
  return {weights,fit:{pairs:groups.length,calibration,candidates,scale,
    changedCoefficients:weights.filter((v,i)=>v!==anchor[i]).length}};
}
