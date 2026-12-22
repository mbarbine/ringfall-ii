// tools/audit-cloth-contact.mjs
import assert from 'node:assert/strict';
import {sampleFrame} from '../src/broadcast.js';
import {meshPolicy} from '../src/support-map.js';
import {mkdir,writeFile} from 'node:fs/promises';
import {preload,fittedActor} from './grip-continuity.mjs';
import {gripSequence} from './grip-sequence.mjs';
import {batches} from './cloth-scenes.mjs';
import {measureCloth} from './cloth-intersections.mjs';
import {poseCard} from '../src/ensemble.js';

const full=process.argv.includes('--shell');
const light=process.argv.includes('--performance');
const subframes=process.argv.includes('--subframes');
const dir=(full?'test-results/cloth-shell':'test-results/cloth-contact')+(light?'-performance':'')+(subframes?'-120hz':'');
await mkdir(dir,{recursive:true});
const all=subframes||process.argv.includes('--all');
const rows=[];
for(const [slug,move,ids,labels] of batches){
  await preload(ids);
  const actors=ids.map(fittedActor);
  if(light)for(const actor of actors)actor.lightRig=true;
  try{
    let previous;
    function measure(m){
      poseCard(actors,m);
      const tick=m.tick,label=labels[tick];
      if(all||label)rows.push({shot:label?slug+'-'+label:null,slug,move,ids,tick,...measureCloth(actors)});
    }
    gripSequence(move,{ids,until:Math.max(...Object.keys(labels))-1,observe(i,m){
      // The display can sample between authority ticks. Keep the prior frame
      // immutable and include each intermediate pose in the motion history.
      const frame=full?{...m,options:{...m.options,traversal:meshPolicy}}:m;
      if(subframes&&previous)measure(sampleFrame(previous,frame,m.tick-.5));
      measure(frame);
      if(subframes)previous=structuredClone(frame);
    }});
  }finally{for(const actor of actors)actor.release();}
}
console.table(rows.filter(x=>x.shot).map(({shot,tick,self,waist,pair})=>({shot,tick,self,waist,pair})));
if(all){
  const totals=Object.fromEntries(['self','waist','pair'].map(k=>[k,rows.reduce((sum,r)=>sum+r[k],0)]));
  console.log(rows.length,'poses',totals);
  await writeFile(dir+'/all.json',JSON.stringify(rows)+'\n');
  if(full){
    const ticks=batches.reduce((n,b)=>n+Math.max(...Object.keys(b[3])),0);
    assert.equal(rows.length,subframes?2*ticks-batches.length:ticks);
    assert.deepEqual(totals,{self:0,waist:0,pair:0},'Inspect '+dir+'/all.json for the affected ticks');
  }
}
await writeFile(dir+'/audit.json',JSON.stringify(rows.filter(r=>r.shot),null,2)+'\n');
