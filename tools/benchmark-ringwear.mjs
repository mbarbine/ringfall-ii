// tools/benchmark-ringwear.mjs
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
if(!process.argv[2])throw Error('Pass a baseline checkout with installed dependencies.');
const baseline=pathToFileURL(resolve(process.argv[2])+'/');
// Matched shots on both source snapshots, alternating sample order.
import {gripSequence} from './grip-sequence.mjs';
import {createMatch,step} from '../src/simulation.js';
const ids=['thomas','beer_bandit_bill'],cases=[];
const idle=[],rear=[];
const m=createMatch({venue:'dome',ids});
for(let i=0;i<100;i++){step(m,[{},{}]);idle.push(structuredClone(m));}
gripSequence('Rear hold',{ids,until:92,observe(i,m){rear.push(structuredClone(m))}});
for(const [dir,base] of [['baseline',baseline],['current',new URL('../',import.meta.url)]]){
  const load=path=>import(new URL(path,base));
  const {preload,fittedActor}=await load('tools/grip-continuity.mjs');
  const {poseCard}=await load('src/ensemble.js');
  await preload(ids);
  const actors=ids.map(fittedActor);cases.push({dir,actors,poseCard});
}
console.log('revision pose quality samples median_ms p95_ms');
for(const seq of [idle,rear]){
  for(const light of [true,false]){
    const data={baseline:[],current:[]};
    for(const {actors} of cases)for(const a of actors)a.lightRig=light;
    for(let i=0;i<4;i++)for(const match of seq){
      for(const {dir,actors,poseCard} of cases){
        const t=performance.now();poseCard(actors,match);const v=performance.now()-t;
        if(i)data[dir].push(v);
      }
      cases.reverse();
    }
    for(const [key,a] of Object.entries(data)){
      a.sort((a,b)=>a-b);
      console.log(key,seq===idle?'spar':'grapple',light?'performance':'standard',a.length,...[.5,.95].map(p=>a[Math.floor(p*a.length)].toFixed(2)));
    }
  }
}
