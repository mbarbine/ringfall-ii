// tools/grip-continuity.mjs
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import art from '../src/data/visuals.json' with {type:'json'};
import {gripSequence} from './grip-sequence.mjs';
import {supportGrip} from '../src/grip-fit.js';
import {throwStage} from '../src/performance.js';

const ids=['chad','dale'];
const sources=await Promise.all(ids.map(async id=>{
 const data=await readFile('public'+art.fighters[id].model);
 const model=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
 return model.scene;
}));
const mm=distance=>Math.round(distance*1000);
export function trace(name,{slot=0,light=true,stride=1}={}){
 const actors=ids.map((id,i)=>buildActor(id,sources[i]));
 actors.forEach(a=>a.lightRig=light);
 const owner=actors[slot],receiver=actors[1-slot],rows=[];
 let last;
 const pos=(actor,key)=>actor.bones[key].getWorldPosition(new Vector3());
 try{
 gripSequence(name,{slot,until:145,observe(i,m,a,b){
  if(i%stride)return;
  poseCard(actors,m);
  const tips=['leftFoot','rightFoot','leftHand','rightHand'].map(k=>pos(owner,k));
  const hips=pos(receiver,'pelvis'),head=pos(receiver,'head');
  const travel=tips.map((p,j)=>last?mm(p.distanceTo(last.tips[j])):0);
  const stage=a.mode==='throw'?throwStage(a):0;
  const support=[];
  if(!a.rack && stage>=.32 && stage<=.49){
   for(const j of [0,1]){
    const target=new Vector3();
    if(supportGrip(target,owner,receiver,a,j))support.push(mm(target.distanceTo(tips[j+2])));
   }
  }
  rows.push({tick:m.tick,mode:a.mode,receiver:b.mode,feet:travel.slice(0,2),hands:travel.slice(2),
   hipStep:last?mm(hips.distanceTo(last.hips)):0,headStep:last?mm(head.distanceTo(last.head)):0,
   height:mm(pos(owner,'pelvis').y),support});
  last={tips,hips,head};
 }});
 }finally{actors.forEach(a=>a.release())}
 return rows;
}
