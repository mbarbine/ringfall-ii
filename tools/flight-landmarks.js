// tools/flight-landmarks.js
import {Vector3} from 'three';
import {contactZone} from '../src/impact.js';
import {airLandmarks} from './aerial-landmarks.js';
const pos=bone=>bone.getWorldPosition(new Vector3());
const mm=n=>Math.round(1000*n);
export function flightLandmarks(a,b,id){
 const c=a.contacts[a.strikeSide<0?0:1],other=a.contacts[a.strikeSide<0?1:0];
 const zone=contactZone(id);
 const target=pos(b.bones[zone==='leg'?'leftShin':zone==='head'?'head':'chest']);
 const press=['rail_crossbody','falling_cross','rockslide_cross','canyon_press'].includes(id);
 const limb=press?a.bones.chest:id==='spear'?c.arm.upper:id==='jumping_knee'?c.leg.lower:
  id==='comet_high_elbow'?c.arm.lower:a.kickingSide?c.leg.tip:c.arm.tip;
 const tip=pos(limb),{hip,clearance}=airLandmarks(a,b,id);
 return {hip,clearance,tip:tip.toArray().map(mm),target:target.toArray().map(mm),zone,
  gap:mm(tip.distanceTo(target)),other:mm(pos(other.leg.tip).distanceTo(target))};
}
