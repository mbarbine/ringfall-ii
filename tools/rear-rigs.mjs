// tools/rear-rigs.mjs
import {Vector3,Quaternion} from 'three';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from './grip-continuity.mjs';
import {rearMoves,rearSequence,scenes} from './rear-sequence.js';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const world=b=>b.getWorldPosition(new Vector3());
const mm=x=>Math.round(x*1000);
export async function measure(i,extra={},detail=false){
 const [,j,opts]=scenes[i],ids=extra.ids??opts.ids??['chad','dale'];
 await preload(ids);
 const actors=ids.map(fittedActor);
 const light=!!extra.light;
 actors.forEach(a=>a.lightRig=light);
 let prev,hit;
 const rows=[];
 try{
 const r=rearSequence(rearMoves[j],{...opts,...extra,observe(m,b,a){
  if(m.tick<18||m.tick>hit+12)return;
  if(m.events.some(e=>e.type==='throw'&&e.t===m.tick))hit=m.tick;
  poseCard(actors,m,true,light);
  const owner=actors[a.slot],other=actors[b.slot];
  const hip=world(other.bones.pelvis),crown=world(other.bones.head),base=world(owner.bones.pelvis);
  const boots=other.contacts.map(c=>world(c.leg.tip)),hands=owner.contacts.map(c=>world(c.arm.tip));
  const q=other.bones.pelvis.getWorldQuaternion(new Quaternion());
  if(prev){
   const jump=(p,k)=>mm(p.distanceTo(prev[k]));
   const maxStep=(points,k)=>Math.max(...points.map((p,i)=>mm(p.distanceTo(prev[k][i]))));
   const gap=Math.min(...hands.map(p=>mm(p.distanceTo(hip))));
   rows.push({t:m.tick,mode:a.mode,hip:jump(hip,'hip'),head:jump(crown,'crown'),base:jump(base,'base'),
    yaw:Math.round(q.angleTo(prev.q)*1800/Math.PI)/10,feet:maxStep(boots,'boots'),hands:maxStep(hands,'hands'),
    gap,height:mm(hip.y-other.root.position.y),face:mm(crown.y-other.root.position.y),
    clearance:mm(Math.min(hip.y-.09,crown.y-.10,...boots.map((p,k)=>p.y-other.contacts[k].ankle.y))-other.root.position.y)});
  }
  prev={hip,crown,boots,hands,q,base};
 }});
 const release=rows.filter(x=>x.t>=r.launch.t&&x.t<=hit+6);
 const peak=(k,set=release)=>Math.max(...set.map(x=>x[k]));
 const landing=release.find(x=>x.t===hit);
 const summary={i,ids,slot:r.slot,light,hit,seam:landing.hip,hip:peak('hip'),head:peak('head'),
  yaw:peak('yaw'),feet:peak('feet'),hands:peak('hands'),lift:peak('height'),entry:release[0].hands,
  gap:rows.find(x=>x.t===r.launch.t-1).gap,floor:Math.min(...release.map(x=>x.clearance))};
 return detail?{summary,rows}:summary;
 }finally{actors.forEach(x=>x.release())}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const data=[];
 for(const i of [0,1,2,4,5,10,11,12,13,14,15])for(const slot of [0,1])for(const light of [false,true]){
  data.push(await measure(i,{slot,light}));
 }
 writeFileSync('docs/evidence/rendered/rear/rigs.json',JSON.stringify(data)+'\n');
}