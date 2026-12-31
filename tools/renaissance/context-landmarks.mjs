// Shared fitted landmarks on the actual actors, in millimetres.
import {Vector3,Line3} from 'three';
import {throwStage} from '../../src/performance.js';
import {supportGrip} from '../../src/grip-fit.js';
import {arcs} from '../../src/infighting.js';
import {flightLandmarks} from '../flight-landmarks.js';
import {airLandmarks} from '../aerial-landmarks.js';
import {landmarks as groundLandmarks} from '../ground-landmarks.js';

const point=bone=>bone.getWorldPosition(new Vector3());
const mm=v=>Math.round(v*1000);
const coords=v=>v.toArray().map(mm);
export function support(owner,receiver,a){
  if(a.mode!=='throw'||a.rear||a.rack)return;
  const stage=throwStage(a);
  if(stage<.32||stage>.49)return;
  const hands=[];
  // supportGrip records its center on a contact for palm orientation.
  // Never let a readout overwrite a contact on the submitted actors.
  const proxy={...owner,contacts:owner.contacts.map(c=>({...c,gripCenter:new Vector3()}))};
  for(const i of [0,1]){
    const target=new Vector3();
    if(supportGrip(target,proxy,receiver,a,i))
      hands.push(mm(target.distanceTo(point(owner.contacts[i].arm.tip))));
  }
  if(hands.length)return hands;
}
export function contactSample(card,a,b,f,event){
  if(!['hit','block'].includes(event.outcome))return null;
  if(card.kind==='inside'&&f.inside?.id===card.id){
    const arc=arcs[card.id],side=f.inside.side<0?0:1,limb=a.contacts[side];
    const tip=point(card.id==='tie_headbutt'?a.bones.head:arc.knee?limb.leg.lower:limb.arm.tip);
    const goal=event.outcome==='block'?point(b.contacts[1-side].arm.tip):arc.zone==='head'?point(b.bones.head):
      new Line3(point(b.bones.pelvis),point(b.bones.chest)).closestPointToPoint(tip,true,new Vector3());
    return {kind:'clinch',gap:mm(tip.distanceTo(goal)),tip:coords(tip),target:coords(goal)};
  }
  if(event.outcome!=='hit')return null;
  if(card.kind==='perch')return {kind:'aerial',...airLandmarks(a,b,card.id)};
  if(card.kind==='mat')return {kind:'ground',...groundLandmarks(a,b,card.id)};
  if(card.category==='flight'&&card.role!=='transfer')
    return {kind:'flight',...flightLandmarks(a,b,card.id)};
  return null;
}
