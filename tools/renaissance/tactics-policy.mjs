// Five small binary models. The actor gets only the original delayed view.
// No state, fighter identity, match seed or authority command enters it.
import {FEATURES,FEATURE_SCALE,MODEL_BYTES,validObservation} from '../refinement-policy.js';
import {hash,mean,round} from './league.mjs';

export const options=Object.freeze([null,...[
  [-20,0],[20,0],[0,18],[-20,-12],[20,-12],[0,-12]
].map(pair=>Object.freeze(pair))]);
export const spec=Object.freeze({
  version:'accepted-options-v1',options,lookahead:120,distance:64,margin:.04,
  features:FEATURES,interactions:Object.freeze(['distance*closing','distance*stamina',
    'failed-strikes*last-strike','grip-share*stamina']),
  scale:64,epochs:64,rate:.65,ridge:.032,calibration:Object.freeze([.5,1,1.5]),
  folds:3,objective:'paired-joint-log-loss-v1',maxBytes:MODEL_BYTES
});
const families=[0,1,2],range=FEATURES.indexOf('distance');
const products=spec.interactions.map(k=>k.split('*').map(v=>FEATURES.indexOf(v)));
const logit=p=>Math.log(p/(1-p));
const sigmoid=x=>1/(1+Math.exp(-Math.max(-12,Math.min(12,x))));
const dot=(a,b)=>a.reduce((s,w,i)=>s+w*b[i],0);
const clamp=v=>Math.max(-127,Math.min(127,Math.round(v)))||0;

function input(x){
  if(!validObservation(x))throw Error('Expected a delayed tactical observation');
  const z=x.map(v=>v/FEATURE_SCALE);
  return [...z,...products.map(([i,j])=>z[i]*z[j])];
}

// Label 2 is a tie, labels 0/1 are hand and leg. Independent class-specific
// outcome intercepts prevent simply preferring the easiest action overall.
function binary(rows,target,prior){
  if(!rows.length)throw Error('Insufficient accepted action coverage');
  const base=logit(prior),w=Array(rows[0].z.length).fill(0),g=[...w];
  for(let e=0;e<spec.epochs;e++){
    g.fill(0);
    for(const r of rows){
      const residual=sigmoid(base+dot(w,r.z))-target(r);
      for(let j=0;j<w.length;j++)g[j]+=residual*r.z[j];
    }
    for(let j=0;j<w.length;j++)w[j]-=spec.rate*(g[j]/rows.length+spec.ridge*w[j]);
  }
  return w.map(v=>clamp(v*spec.scale));
}

function estimate(groups){
  const encode=r=>{
    if(!families.includes(r.label)||![0,1].includes(r.success))
      throw Error('Invalid accepted-response observation');
    return {z:input(r.x),label:r.label,success:r.success};
  };
  const native=groups.flatMap(g=>g.native).map(encode);
  const contacts=native.concat(groups.flatMap(g=>g.explored).map(encode));
  const counts=families.map(k=>native.filter(r=>r.label===k));
  if(counts.some(rows=>!rows.length))throw Error('Every native family needs support');
  const p=counts.map(rows=>(rows.length+1)/(native.length+3));
  const q=counts.map(rows=>(rows.reduce((s,r)=>s+r.success,0)+1)/(rows.length+2));
  const tie=binary(native,r=>Number(r.label===2),p[2]);
  const kick=binary(native.filter(r=>r.label!==2),r=>r.label,p[1]/(p[0]+p[1]));
  const response=families.map(k=>binary(contacts.filter(r=>r.label===k),r=>r.success,q[k]));
  return {p,q,tie,kick,response};
}

// The same probabilities scored on untouched actions select the option.
// Feedback uses predicted lift relative to the native family contact rate.
export function predict(model,x,feedback=true){
  const z=input(x),{p,q,tie,kick,response,calibration:c}=model;
  const prob=(w,base,t)=>sigmoid(logit(base)+t*dot(w,z)/spec.scale);
  const g=prob(tie,p[2],c.imitation),k=prob(kick,p[1]/(p[0]+p[1]),c.imitation);
  const contact=response.map((w,i)=>prob(w,q[i],c.outcome));
  const raw=[(1-g)*(1-k),(1-g)*k,g].map((a,i)=>
    a*Math.exp(feedback?c.feedback*(contact[i]-q[i]):0));
  const mass=raw.reduce((a,b)=>a+b);
  const family=raw.map(v=>v/mass);
  const lift=family[2]-p[2],leg=family[1]/(family[0]+family[1])-p[1]/(p[0]+p[1]);
  let option=0;
  if(x[range]<=spec.distance){
    if(lift>spec.margin)option=3;
    else if(Math.abs(leg)>spec.margin)option=(leg>0?2:1)+(lift < -spec.margin?3:0);
    else if(lift < -spec.margin)option=6;
  }
  return {family,contact,option};
}

export const actor=(model,feedback=true)=>Object.freeze({
  infer:x=>options[predict(model,x,feedback).option]
});

// The ordinary league sees family labels only. The training and separate
// probe panels also carry a binary follow-up event from the real simulator.
export function loss(rows,model){
  if(!rows.length)return {samples:0,nll:null,priorNll:null,agreement:null};
  let nll=0,priorNll=0,agree=0,contact=0,priorContact=0,brier=0,priorBrier=0,n=0;
  for(const {x,label,success:y} of rows){
    if(!families.includes(label))throw Error('Unknown accepted family');
    const pred=predict(model,x),p=pred.family[label],q=pred.contact[label],base=model.q[label];
    nll-=Math.log(p);
    priorNll-=Math.log(model.p[label]);
    agree+=Number(pred.family.indexOf(Math.max(...pred.family))===label);
    if(y===undefined)continue;
    if(![0,1].includes(y))throw Error('Unexpected response label');
    n++;
    contact-=Math.log(y?q:1-q);
    priorContact-=Math.log(y?base:1-base);
    brier+=(q-y)**2;
    priorBrier+=(base-y)**2;
  }
  const samples=rows.length;
  if(n&&n!==samples)throw Error('Incomplete action outcomes');
  return {samples,nll:round(nll/samples),priorNll:round(priorNll/samples),agreement:round(agree/samples),
    ...(n?{contact:round(contact/n),priorContact:round(priorContact/n),brier:round(brier/n),
      priorBrier:round(priorBrier/n),joint:round((nll+contact)/n),priorJoint:round((priorNll+priorContact)/n)}:{})};
}

// Whole unordered encounters stay together. Exploration contributes only
// to the response heads. Held predictions use native demonstration labels.
export function fitHierarchy(groups,check=()=>{}){
  if(!Array.isArray(groups)||groups.length!==30||new Set(groups.map(g=>g.key)).size!==30||
    groups.some(g=>typeof g.key!=='string'||!g.key.length||!g.native?.length||!g.explored?.length)||
    groups.reduce((s,g)=>s+g.native.length+g.explored.length,0)>100000)
    throw Error('Expected 30 bounded distinct teaching encounters');
  const grid=[];
  for(const imitation of spec.calibration)for(const outcome of spec.calibration)
    for(const feedback of spec.calibration)grid.push({calibration:{imitation,outcome,feedback},scores:[]});
  const folds=[];
  for(let i=0;i<spec.folds;i++){
    check();
    const train=groups.filter((_,j)=>Math.floor(j/10)!==i),held=groups.slice(10*i,10*(i+1));
    const heads=estimate(train);
    folds.push({training:train.length,held:held.map(g=>g.key),headsSha256:hash(heads)});
    for(const row of grid)for(const group of held)
      row.scores.push(loss(group.native,{...heads,calibration:row.calibration}));
  }
  const scores=grid.map(({calibration,scores:rows})=>({calibration,
    joint:round(mean(rows.map(r=>r.joint))),priorJoint:round(mean(rows.map(r=>r.priorJoint)))}));
  const chosen=scores.reduce((k,r,i)=>r.joint<scores[k].joint?i:k,0);
  const model={...estimate(groups),calibration:scores[chosen].calibration};
  const bytes=Buffer.byteLength(JSON.stringify({spec,model}));
  if(bytes>spec.maxBytes)throw Error('Tactical policy exceeds the study byte limit');
  return {model,fit:{folds,scores,chosen,bytes,headsSha256:hash(model)}};
}
