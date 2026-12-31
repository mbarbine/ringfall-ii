// Fit-study playback only. Sample the serialized local bind rig between
// recorded frames. Commands, event clocks and world targets stay discrete.
import {Quaternion} from 'three';

const vector=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length;

export function betweenPoses(a,b,u){
  if(!(Number.isFinite(u)&&u>0&&u<1&&a?.id&&a.id===b?.id&&same(a.bones,b.bones)&&
      a.bones.length&&same(a.morphs,b.morphs)))throw Error('Incompatible fitted frames');
  function mix(x,y,n){
    if(!vector(x,n)||!vector(y,n))throw Error('Invalid fitted coordinates');
    return x.map((v,j)=>v*(1-u)+y[j]*u);
  }
  function rotate(x,y){
    if(!vector(x,4)||!vector(y,4))throw Error('Invalid fitted orientation');
    const q=new Quaternion(...x),next=new Quaternion(...y);
    if(Math.abs(q.lengthSq()-1)>1e-6||Math.abs(next.lengthSq()-1)>1e-6)
      throw Error('Non-unit fitted orientation');
    return q.slerp(next,u).normalize().toArray();
  }
  const joint=(x,y)=>({p:mix(x?.p,y?.p,3),q:rotate(x.q,y.q)});
  return {
    id:a.id,root:joint(a.root,b.root),pivot:joint(a.pivot,b.pivot),
    bones:a.bones.map((q,j)=>rotate(q,b.bones[j])),
    morphs:a.morphs.map(({name,weights},j)=>{
      const next=b.morphs[j];
      if(name!==next.name||!same(weights,next.weights))throw Error('Incompatible morph targets');
      return {name,weights:mix(weights,next.weights,weights.length)};
    }),
  };
}

// Include the first uncorrected pose at either end to test both joins.
// The witness is deliberately sampled. A passing row cannot certify all
// intermediate times or stand in for an observed renderer frame.
export function sweepGrip({first,last,start,end},measure){
  if(![first,last,start,end].every(Number.isSafeInteger)||!(0<start&&start<first&&first<last&&last<end))
    throw Error('Invalid support sweep interval');
  const result={intervals:end-start+2,interiorPerInterval:3,loaded:0,transitions:0,
    minGapM:Infinity,maxGapM:0,minArmM:Infinity,minHandM:Infinity,
    loadedFailures:0,transitionOverlaps:0,addedOverlaps:0,occupied:[],problems:[]};
  for(let t=start-1;t<=end;t++)for(const u of [.25,.5,.75]){
    const loaded=t>=first&&t<last;
    const rows=measure(t,u);
    if(!Array.isArray(rows)||rows.length!==2)throw Error('Missing subframe hand');
    for(const [k,hand] of rows.entries()){
      const {gap,armM,handM,wristHeld,palmHeld,added,clear}=hand;
      if(![gap,armM,handM].every(v=>Number.isFinite(v)&&v>=0)||
        ![wristHeld,palmHeld,added,clear].every(v=>typeof v==='boolean'))
        throw Error('Unmeasured subframe hand');
      const overlap=!armM||!handM||wristHeld||palmHeld;
      if(loaded){
        result.loaded++;
        result.minGapM=Math.min(result.minGapM,gap);
        result.maxGapM=Math.max(result.maxGapM,gap);
        result.minArmM=Math.min(result.minArmM,armM);
        result.minHandM=Math.min(result.minHandM,handM);
        if(clear&&!overlap)continue;
        result.loadedFailures++;
      }else{
        result.transitions++;
        if(overlap){
          result.transitionOverlaps++;
          result.occupied.push({tick:t+u,side:2*k-1,armM,handM,wristHeld,palmHeld,added});
        }
        if(!added)continue;
        result.addedOverlaps++;
      }
      result.problems.push({tick:t+u,side:2*k-1,loaded,gapM:gap,handM,armM,wristHeld,palmHeld});
    }
  }
  return result;
}
