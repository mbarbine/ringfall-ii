// Offline grip graph. Geometry is supplied by the native fitted body
// observer. A link that fails at one instant cannot be chosen again.
import {Quaternion} from 'three';

const identity=new Quaternion(),sq=x=>x*x;
export const moveM=.25,shiftM=.06,stepRad=.32;
export const angle=(a,b)=>Math.max(...a.map((q,j)=>q.angleTo(b?.[j]??identity)));

// Rank only fully measured paths over the same ticks. Prefer keeping a
// valid original to trading a native overlap for a hidden subframe one.
export function preferRamp(original,alternate){
  if(!alternate.path)return false;
  if(!original.path)return true;
  if(alternate.path.length!==original.path.length)throw Error('Different grip timing');
  if(alternate.misses!==original.misses)return alternate.misses<original.misses;
  if(alternate.misses)return false;
  const a=alternate.overlaps,b=original.overlaps;
  for(const count of [a,b])if(!count||!Number.isSafeInteger(count.native)||count.native<0||
    count.native>original.path.length-2||!Number.isSafeInteger(count.between)||count.between<0||
    count.between>3*(original.path.length-1))throw Error('Incomplete grip sweep');
  return a.native<=b.native&&a.between<=b.between&&(a.native<b.native||a.between<b.between);
}

// One shortest path through *all* bearing ticks. A single missing hand
// invalidates the two-hand proposal. Never patch a hole by interpolating
// between two unrelated contacts.
export function supportPath(layers){
  return bestPath(layers,null);
}

function bestPath(layers,blocked,measured=null){
  if(!layers.length)return null;
  let previous=[];
  const start=layers[0][0];
  // Unknown links have an optimistic lower bound of zero. During a
  // refinement the usual distance and turn cost breaks ties only.
  const earlier=(a,b)=>a.lower<b.lower||a.lower===b.lower&&a.total<b.total;
  for(const [t,layer] of layers.entries()){
    const next=[];
    for(const p of layer){
      if(!Number.isFinite(p.cost)||p.cost<0||!p.offset?.isVector3||!(p.offset.length()<=moveM)||
          ![0,1].includes(p.i)||![0,1].includes(p.k)||p.i!==start.i||p.k!==start.k||
          !p.q?.length||p.q.length!==start.q.length||
          p.q.some(q=>!q.isQuaternion||!(Math.abs(q.lengthSq()-1)<1e-6)))
        throw Error('Invalid support candidate');
      const native=measured&&t>0&&t<layers.length-1&&p.occupied?1:0;
      let best=null;
      if(!t)best={p,total:p.cost,lower:0};
      for(const node of previous){
        if(blocked?.[t-1].get(node.p)?.has(p))continue;
        const lower=node.lower+native+(measured?.[t-1].get(node.p)?.get(p)??0);
        if(best&&lower>best.lower)continue;
        const dist=node.p.offset.distanceTo(p.offset),turn=angle(node.p.q,p.q);
        if(dist>shiftM||turn>stepRad)continue;
        const total=node.total+p.cost+10*sq(dist)+.12*sq(turn);
        if(!best||lower<best.lower||lower===best.lower&&total<best.total)best={p,total,lower,parent:node};
      }
      if(best)next.push(best);
    }
    if(!next.length)return null;
    previous=next;
  }
  let node=previous.reduce((a,b)=>earlier(b,a)?b:a);
  const path=[];
  while(node){path.push(node.p);node=node.parent;}
  return path.reverse();
}

function countOverlap(path,valid,optimistic=false){
  let native=0,between=0;
  for(let j=0;j<path.length-1;j++){
    if(j&&path[j].occupied)native++;
    const n=valid[j].get(path[j])?.get(path[j+1]);
    if(n===undefined&&!optimistic)throw Error('Incomplete transition measurement');
    between+=n??0;
  }
  return {native,between};
}

// Boolean probes apply to bearing intervals where every overlap is
// forbidden. On ramps an observer can instead return the measured number
// of occupied quarter steps, or null for an introduced crossing.
export function connectedPath(layers,accept,limit=8){
  return search(layers,accept,limit,false);
}

export function measuredRamp(layers,observe,limit=8){
  for(let j=1;j<layers.length-1;j++)
    if(layers[j].some(p=>typeof p.occupied!=='boolean'))throw Error('Missing native occupancy');
  return search(layers,observe,limit,true);
}

function search(layers,accept,limit,ramp){
  if(!Number.isSafeInteger(limit)||limit<1||limit>64||typeof accept!=='function')
    throw Error('Invalid transition search');
  let path=supportPath(layers),best=null,initial=null,attempts=0,probes=0;
  const blocked=layers.map(()=>new Map()),valid=layers.map(()=>new Map());
  while(path&&attempts<limit){
    if(initial){
      const bound=countOverlap(path,valid,true);
      if(bound.native+bound.between>=best.overlaps.native+best.overlaps.between)break;
    }
    attempts++;
    let failed=0;
    for(let j=0;j<path.length-1;j++){
      const a=path[j],b=path[j+1];
      if(valid[j].get(a)?.has(b))continue;
      const result=accept(a,b,j);
      if(ramp?result!==null&&(!Number.isInteger(result)||result<0||result>3):typeof result!=='boolean')
        throw Error('Missing link observation');
      probes++;
      if(ramp?result!==null:result){
        if(!valid[j].has(a))valid[j].set(a,new Map());
        valid[j].get(a).set(b,ramp?result:0);
      }else{
        if(!blocked[j].has(a))blocked[j].set(a,new Set());
        blocked[j].get(a).add(b);
        failed++;
      }
    }
    const candidate={path,misses:failed};
    if(ramp&&!failed){
      candidate.overlaps=countOverlap(path,valid);
      initial??=candidate.overlaps;
    }
    if(!best||failed<best.misses||ramp&&!failed&&preferRamp(best,candidate))best=candidate;
    // The initial feasible route remains available until a fully measured
    // alternative improves at least one count and worsens neither.
    if((!failed&&(!ramp||!best.overlaps.native&&!best.overlaps.between))||attempts===limit)break;
    path=bestPath(layers,blocked,initial?valid:null);
  }
  const result={...(best??{path:null,misses:null}),attempts,probes};
  if(initial){
    result.initialOverlaps=initial;
    result.linkOverlaps=best.path.slice(1).map((p,j)=>valid[j].get(best.path[j]).get(p));
  }
  return result;
}
