import {createMatch,step} from '../src/simulation.js';
import original from './standing-strike-audit-cases.json' with {type:'json'};
import next50 from './standing-strike-audit-next50.json' with {type:'json'};
import next24 from './standing-strike-audit-next24.json' with {type:'json'};
import batch4 from './standing-strike-audit-batch4.json' with {type:'json'};
export const standingStrikeBatches=Object.freeze({original,next50,next24,batch4});

export const strikeCases=Object.entries(standingStrikeBatches).flatMap(([batch,cases])=>
 Object.entries(cases).flatMap(([move,list])=>list.map(
  ([seed,tick,slot,zone,mode])=>({batch,move,seed,tick,slot,zone,mode}))));
export const strikeCaseKey=c=>c.move+':'+c.slot;
export function firstStrikeCases(batch,requested=[]){
 if(!Object.hasOwn(standingStrikeBatches,batch))throw new RangeError('Unknown standing-strike batch: '+batch);
 const map=new Map();
 for(const c of strikeCases)if(c.batch===batch&&!map.has(c.move))map.set(c.move,c);
 const wanted=new Set(requested);
 for(const id of wanted)if(!map.has(id))throw new RangeError('Move not in batch: '+id);
 return [...map.values()].filter(c=>!wanted.size||wanted.has(c.move));
}

// Sample live authority from fixed CPU bouts. A window contains the full
// approach/hit/recoil contiguous clock, not a fabricated attack snapshot.
export function strikeWindows(fixtures=strikeCases){
 const results=new Map();
 for(const seed of new Set(fixtures.map(c=>c.seed))){
  const group=fixtures.filter(c=>c.seed===seed);
  const m=createMatch({mode:'singles',ids:['chad','dale'],seed,venue:'dome',spacing:'footwork-v3'});
  const byTick=new Map(),last=Math.max(...group.map(c=>c.tick+18));
  for(const c of group){
   const frames=new Map();results.set(strikeCaseKey(c),frames);
   for(let t=c.tick-24;t<=c.tick+18;t++){
    const jobs=byTick.get(t)??[];jobs.push(frames);byTick.set(t,jobs);
   }
  }
  while(m.tick<last&&!m.result){
   step(m);
   if(!byTick.has(m.tick))continue;
   const snapshot=structuredClone(m);
   for(const job of byTick.get(m.tick))job.set(m.tick,snapshot);
  }
 }
 return results;
}

const points=['pelvis','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
export const rigSample=actor=>Object.fromEntries(points.map(k=>[k,actor.bones[k].matrixWorld.elements.slice(12,15)]));
const distance=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
function shape(sample){
 const p=Object.values(sample);
 return p.flatMap((v,i)=>p.slice(i+1).map(q=>distance(v,q)));
}
const change=(one,two)=>Math.max(...one.map((v,i)=>Math.abs(v-two[i])));
export function articulationFrom(reference,samples){
 const a=shape(reference);
 return Math.max(0,...samples.map(s=>change(a,shape(s))));
}
