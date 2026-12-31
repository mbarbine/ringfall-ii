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

function bestPath(layers,blocked){
  if(!layers.length)return null;
  let previous=[];
  const start=layers[0][0];
  for(const [t,layer] of layers.entries()){
    const next=[];
    for(const p of layer){
      if(!Number.isFinite(p.cost)||p.cost<0||!p.offset?.isVector3||!(p.offset.length()<=moveM)||
          ![0,1].includes(p.i)||![0,1].includes(p.k)||p.i!==start.i||p.k!==start.k||
          !p.q?.length||p.q.length!==start.q.length||
          p.q.some(q=>!q.isQuaternion||!(Math.abs(q.lengthSq()-1)<1e-6)))
        throw Error('Invalid support candidate');
      let best=null;
      if(!t)best={p,total:p.cost};
      for(const node of previous){
        if(blocked?.[t-1].get(node.p)?.has(p))continue;
        const dist=node.p.offset.distanceTo(p.offset),turn=angle(node.p.q,p.q);
        if(dist>shiftM||turn>stepRad)continue;
        const total=node.total+p.cost+10*sq(dist)+.12*sq(turn);
        if(!best||total<best.total)best={p,total,parent:node};
      }
      if(best)next.push(best);
    }
    if(!next.length)return null;
    previous=next;
  }
  let node=previous.reduce((a,b)=>a.total<=b.total?a:b);
  const path=[];
  while(node){path.push(node.p);node=node.parent;}
  return path.reverse();
}

// Validate one shortest path at a time. A rejected connection removes
// that edge only, preserving either endpoint for a different neighbor.
// Keeping the best incomplete proposal makes the diagnostic reproducible
// when the finite search ends. Only the independent sweep scores the result.
export function connectedPath(layers,accept,limit=8){
  if(!Number.isSafeInteger(limit)||limit<1||limit>64||typeof accept!=='function')
    throw Error('Invalid transition search');
  let path=supportPath(layers),best=path,misses=Infinity,attempts=0,probes=0;
  const blocked=layers.map(()=>new Map()),valid=layers.map(()=>new Map());
  while(path&&attempts<limit){
    attempts++;
    let failed=0;
    for(let j=0;j<path.length-1;j++){
      const a=path[j],b=path[j+1];
      if(valid[j].get(a)?.has(b))continue;
      const fits=accept(a,b,j);
      if(typeof fits!=='boolean')throw Error('Missing link observation');
      probes++;
      const cache=fits?valid[j]:blocked[j];
      if(!cache.has(a))cache.set(a,new Set());
      cache.get(a).add(b);
      if(!fits)failed++;
    }
    if(failed<misses){best=path;misses=failed;}
    if(!failed||attempts===limit)break;
    path=bestPath(layers,blocked);
  }
  return {path:best,attempts,probes,misses:best?misses:null};
}
