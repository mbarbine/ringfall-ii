import {createMatch,step} from '../src/simulation.js';
import named from './standing-strike-named-combos.json' with {type:'json'};
import firstPairs from './standing-strike-linked-pairs.json' with {type:'json'};
import nextPairs from './standing-strike-linked-next24.json' with {type:'json'};
import nextNamed from './standing-strike-named-next24.json' with {type:'json'};
import fourthPairs from './standing-strike-linked-batch4.json' with {type:'json'};
import fourthNamed from './standing-strike-named-batch4.json' with {type:'json'};
const pairMap={...firstPairs,...nextPairs,...fourthPairs};

export const namedChains=[
 ...named.map((c,i)=>({...c,batch:'next50',id:'named-'+(i+1)})),
 ...nextNamed.map((c,i)=>({...c,batch:'next24',id:'named-next24-'+(i+1)})),
 ...fourthNamed.map((c,i)=>({...c,batch:'batch4',id:'named-batch4-'+(i+1)})),
];
export function selectNamedChains(batch){
 if(!['next50','next24','batch4'].includes(batch))throw new RangeError('Unknown combo batch: '+batch);
 return namedChains.filter(c=>c.batch===batch);
}
export const linkedChains=[...new Map(Object.entries(pairMap).map(([move,c])=>
 [c.seed+':'+c.slot+':'+c.moves.map(v=>v.t).join('-'),c])).entries()]
 .map(([id,c])=>({...c,id:'link-'+id}));
export const chainCoveredMoves=Object.keys(pairMap);

// Sample exact replay ticks rather than approximating from move timelines.
export function chainWindows(chains){
 const result=new Map();
 for(const seed of new Set(chains.map(c=>c.seed))){
  const set=chains.filter(c=>c.seed===seed), jobs=new Map();
  const m=createMatch({mode:'singles',ids:['chad','dale'],seed,venue:'dome',spacing:'footwork-v3'});
  let end=0;
  for(const chain of set){
   const frames=new Map();
   result.set(chain.id,frames);
   for(const part of chain.moves)for(let t=part.t-22;t<=part.t+8;t++){
    const a=jobs.get(t)??new Set();a.add(frames);jobs.set(t,a);end=Math.max(end,t);
   }
  }
  while(m.tick<end&&!m.result){
   step(m);
   if(!jobs.has(m.tick))continue;
   const frame=structuredClone(m);
   for(const frames of jobs.get(m.tick))frames.set(m.tick,frame);
  }
 }
 return result;
}
