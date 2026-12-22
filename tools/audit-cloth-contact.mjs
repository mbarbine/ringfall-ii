// tools/audit-cloth-contact.mjs
import {mkdir,writeFile} from 'node:fs/promises';
import {preload,fittedActor} from './grip-continuity.mjs';
import {gripSequence} from './grip-sequence.mjs';
import {batches} from './cloth-scenes.mjs';
import {measureCloth} from './cloth-intersections.mjs';
import {poseCard} from '../src/ensemble.js';

const dir='test-results/cloth-contact';
await mkdir(dir,{recursive:true});
const all=process.argv.includes('--all');
const rows=[];
for(const [slug,move,ids,labels] of batches){
  await preload(ids);
  const actors=ids.map(fittedActor);
  try{
    gripSequence(move,{ids,until:Math.max(...Object.keys(labels))-1,observe(i,m){
      poseCard(actors,m);
      const tick=m.tick,label=labels[tick];
      if(all||label)rows.push({shot:label?slug+'-'+label:null,slug,move,ids,tick,...measureCloth(actors)});
    }});
  }finally{for(const actor of actors)actor.release();}
}
console.table(rows.filter(x=>x.shot).map(({shot,tick,self,waist,pair})=>({shot,tick,self,waist,pair})));
if(all){
  const totals=Object.fromEntries(['self','waist','pair'].map(k=>[k,rows.reduce((sum,r)=>sum+r[k],0)]));
  console.log(rows.length,'poses',totals);
  await writeFile(dir+'/all.json',JSON.stringify(rows)+'\n');
}
await writeFile(dir+'/audit.json',JSON.stringify(rows.filter(r=>r.shot),null,2)+'\n');
