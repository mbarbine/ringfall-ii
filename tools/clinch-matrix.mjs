// tools/clinch-matrix.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {calls,clinchSequence,rosterFor} from './clinch-sequence.js';
import {arcs} from '../src/infighting.js';
import {pairs} from './ground-matrix.mjs';

export function verifyClinch(r,id){
 const label=JSON.stringify(r);
 assert.equal(r.beats.length,1,label);
 const [beat]=r.beats,arc=arcs[id],[event]=r.events;
 assert.equal(beat.move,id,label);
 assert.equal(beat.reserve,0,label);
 assert.equal(beat.chain,1,label);
 assert.equal(event.move,id,label);
 assert.equal(event.link,1,label);
 assert.equal(event.t,beat.t+arc.contact,label);
 assert.ok(r.done>r.free,label);
 assert.equal(r.events.filter(e=>e.link).length,1,label);
 if(r.block){
  assert.equal(event.outcome,'block',label);
  assert.equal(event.zone,'guard',label);
  assert.equal(r.loss,0,label);
  assert.equal(r.events[1]?.type,'reversal',label);
  assert.equal(r.events.length,2,label);
 }else{
  assert.equal(event.outcome,'hit',label);
  assert.equal(event.zone,arc.zone,label);
  assert.ok(event.loss>0,label);
  assert.equal(r.free,beat.t+arc.release,label);
  assert.equal(r.reserve,0,label);
  assert.deepEqual(r.events.slice(1).map(e=>[e.type,e.move]),[
   ['lift','dockyard_powerslam'],['throw','dockyard_powerslam']
  ],label);
  assert.equal(r.events.at(-1).outcome,'hit',label);
 }
}

export function scenarios(id,slot){
 const ids=rosterFor(id);
 if(slot)ids.reverse();
 return [{},{at:2},{block:true,reply:'reverse'},{block:true,reply:'escape',delay:16}].map(opts=>{
  const r=clinchSequence(id,{ids,slot,...opts});
  verifyClinch(r,id);
  assert.equal(r.beats[0].t,opts.at?11:25);
  if(opts.block){
   assert.equal(r.free-r.events[0].t,opts.delay??1);
   assert.deepEqual(r.counter,opts.reply==='reverse'?{a:'held',b:'grip',rear:true}:{a:'stun',b:'ready',rear:false});
  }
  return r;
 });
}
export function matrix(){
 const examples=[],roster=[];
 for(const id in calls)for(const slot of [0,1])examples.push(...scenarios(id,slot));
 // The same direction can start a different move on a different wrestler.
 // Keep every selection instead of relabelling a hit as the requested ID.
 for(const ids of pairs)for(const slot of [0,1])for(const input of new Set(Object.values(calls))){
  const r=clinchSequence(Object.keys(calls).find(k=>calls[k]===input),{ids,slot});
  const [beat]=r.beats;
  verifyClinch(r,beat.move);
  roster.push({ids,slot,input,move:beat.move,t:beat.t,contact:r.events[0].t,loss:r.events[0].loss,
   release:r.free,slam:r.events.at(-1).move,recovered:r.done});
 }
 assert.deepEqual(new Set(roster.map(row=>row.move)),new Set(Object.keys(arcs)));
 return {examples,roster};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir='docs/evidence/rendered/clinch';
 mkdirSync(dir,{recursive:true});
 writeFileSync(dir+'/matrix.json',JSON.stringify(matrix())+'\n');
}
