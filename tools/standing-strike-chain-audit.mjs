import {createMatch,step} from '../src/simulation.js';
import {standingAuditBatches,standingLinkCases} from './standing-strike-batch-index.mjs';
const pairMap=standingLinkCases;
export const namedChains=Object.entries(standingAuditBatches).flatMap(([batch,b])=>
 (b.named??[]).map((c,i)=>({...c,batch,id:batch==='next50'?'named-'+(i+1):'named-'+batch+'-'+(i+1)})));
export function selectNamedChains(batch){
 if(!Object.hasOwn(standingAuditBatches,batch)||!standingAuditBatches[batch].named)
  throw new RangeError('Unknown combo batch: '+batch);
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
