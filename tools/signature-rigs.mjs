// tools/signature-rigs.mjs
import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {Vector3} from 'three';
import {preload,fittedActor} from './grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';
import {throwStage} from '../src/performance.js';
import {supportGrip} from '../src/grip-fit.js';
import {signatureSequence,owners,targets} from './signature-sequence.js';

const mm=x=>Math.round(x*1000);
const point=bone=>bone.getWorldPosition(new Vector3());
export async function signatureRig(opts,{light=false,reduced=false}={}){
 const {owner,target,slot=0,test}=opts;
 await preload([owner,target]);
 const cast=[owner,target].map(fittedActor),[a,b]=cast;
 if(slot)cast.reverse();
 cast.forEach(x=>x.lightRig=light);
 let prev,impact,at,low=Infinity,peak=-Infinity,samples=0;
 const max={support:0,hip:0,hand:0,head:0,settle:0},when={};
 const high=(key,value,t)=>{if(mm(value)>max[key]){max[key]=mm(value);when[key]=t}};
 try{
  const run=signatureSequence({...opts,observe(m,f,p){
   const t=m.tick;
   if(impact&&t>impact+18)return;
   const before=JSON.stringify(m);
   poseCard(cast,m,false,reduced);
   assert.equal(JSON.stringify(m),before);
   if(m.events.some(e=>e.t===t&&(e.type==='signature'||e.type==='reversal')))impact??=t;
   const hip=point(b.bones.pelvis),head=point(b.bones.head),tips=a.contacts.map(c=>point(c.arm.tip));
   const height=mm(hip.y-b.root.position.y);
   if(f.mode==='throw'){
    at??=t;
    peak=Math.max(peak,height);
    const u=throwStage(f);
    if(!f.rear&&u>=.32&&u<=.49)for(const i of [0,1]){
     const mark=new Vector3();
     if(supportGrip(mark,a,b,f,i)){
      high('support',mark.distanceTo(tips[i]),t);
      samples++;
     }
    }
   }
   if(at&&prev){
    high('hip',hip.distanceTo(prev.hip),t);
    high('head',head.distanceTo(prev.head),t);
    high('hand',Math.max(...tips.map((v,i)=>v.distanceTo(prev.tips[i]))),t);
    low=Math.min(low,mm(head.distanceTo(point(a.bones.head))));
    if(impact)high('settle',hip.distanceTo(prev.hip),t);
   }
   prev={hip,head,tips};
  }});
  assert.ok(at&&impact&&impact===run.impact&&[low,peak,...Object.values(max)].every(Number.isFinite));
  return {id:run.id,ids:run.ids,slot,test,at,impact,samples,peak,low,...max,when};
 }finally{cast.forEach(x=>x.release())}
}

export const rigCases=['standing','front','rear','reverse','floor'];
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=[];
 for(const owner of owners)for(const target of targets(owner))for(const slot of [0,1])for(const test of rigCases){
  const row=await signatureRig({owner,target,slot,test});
  rows.push(row);
  if(process.argv.includes('--log'))console.log(JSON.stringify(row));
 }
 const dir='docs/evidence/rendered/signatures';
 mkdirSync(dir,{recursive:true});
 writeFileSync(dir+'/rigs.json',JSON.stringify(rows)+'\n');
}
