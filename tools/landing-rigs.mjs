// tools/landing-rigs.mjs
import {Vector3} from 'three';
import {writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {preload,fittedActor} from './grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';
import {landingSequence} from './landing-sequence.js';
import {calls} from './aerial-sequence.js';
import {pairs} from './ground-matrix.mjs';

const p=bone=>bone.getWorldPosition(new Vector3());
const mm=x=>Math.round(x*1000);
export async function landingRig(opts,{light=false,reduced=false}={}){
 const {ids,slot,test,id}=opts;
 await preload(ids);
 const actors=ids.map(fittedActor),a=actors[slot],b=actors[1-slot];
 actors.forEach(x=>x.lightRig=light);
 let prev,impact,ready;
 const min={sole:Infinity,knee:Infinity,wrist:Infinity,heads:Infinity,trunk:Infinity},max={hipStep:0,handStep:0};
 const when={};
 try{
  const run=landingSequence({...opts,observe(m,f,g){
   const t=m.tick;
   if(ready&&t>ready+3)return;
   const before=JSON.stringify(m);
   poseCard(actors,m,false,reduced);
   assert.equal(JSON.stringify(m),before);
   if(t<32)return;
   if(m.events.some(e=>e.t===t&&e.outcome))impact??=t;
   if(impact&&f.mode==='ready')ready??=t;
   const hip=p(a.bones.pelvis),chest=p(a.bones.chest),head=p(a.bones.head);
   const hands=a.contacts.map(c=>p(c.arm.tip)),floor=a.root.position.y;
   const low=(k,v)=>{if(mm(v)<min[k]){when[k]=t;min[k]=mm(v)}};
   const high=(k,v)=>{if(mm(v)>max[k]){when[k]=t;max[k]=mm(v)}};
   if(prev&&t>=impact){
    high('hipStep',hip.distanceTo(prev.hip));
    high('handStep',Math.max(...hands.map((v,i)=>v.distanceTo(prev.hands[i]))));
   }
   if(t>=impact||t>=40&&f.mode==='attack'){
    low('heads',head.distanceTo(p(b.bones.head)));
    low('trunk',Math.min(hip.y-.09,chest.y-.11,head.y-.1)-floor);
    low('sole',Math.min(...a.contacts.map(c=>p(c.leg.tip).y-c.ankle.y))-floor);
    low('knee',Math.min(...a.contacts.map(c=>p(c.leg.lower).y))-floor);
    low('wrist',Math.min(...hands.map(x=>x.y))-floor);
   }
   prev={hip,hands};
  }});
  assert.ok(impact&&run.ready===ready&&run.done&&[...Object.values(min),...Object.values(max)].every(Number.isFinite));
  return {id,test,ids,slot,impact,ready,...min,...max,when};
 }finally{actors.forEach(a=>a.release())}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=[],all=process.argv.includes('--roster');
 const cards=all?pairs:[['chad','dale'],['chelsea','wrecking_ball']];
 for(const ids of cards)for(const slot of [0,1])for(const id of Object.keys(calls))for(const test of ['clean','guard','evade','counter','concrete']){
  const row=await landingRig({ids,slot,id,test});
  rows.push(row);
  if(!all&&slot===0&&ids[0]==='chad')console.log(id,test,...['sole','knee','wrist','heads','trunk','hipStep','handStep'].map(k=>row[k]+'@'+(row.when[k]-row.impact)));
  if(all&&rows.length%40===0)console.log(rows.length);
 }
 const dir='docs/evidence/rendered/landings';
 mkdirSync(dir,{recursive:true});
 writeFileSync(dir+'/'+(all?'rigs':'probe')+'.json',JSON.stringify(rows)+'\n');
}
