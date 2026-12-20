// src/rope-contact.js
// Port of the pinned FRWF Arena.computeRopePoint envelope. Drive the
// contact patch from fitted joints. Pin the ends and allow multiple loads.
import { Vector3 } from "three";
import { latestContact } from "./contact-record.js";
const probe=new Vector3();
const samples=[["pelvis",.25],["chest",.29],["head",.19],
  ["leftUpperArm",.135],["rightUpperArm",.135],["leftShin",.134],["rightShin",.134]];
// Sample each rig once per tick and reuse the fitted bone positions
// across every rope span: a bone's world position cannot change
// between ropes in the same frame, so re-solving it per rope is pure
// waste on the exact frames — contact frames — that can least
// afford it.
const rigSamples=new WeakMap();
function boneWorld(actor,name,tick) {
  let entry=rigSamples.get(actor);
  if(!entry || entry.tick!==tick) { entry={tick,points:new Map()}; rigSamples.set(actor,entry); }
  let point=entry.points.get(name);
  if(!point) {
    const bone=actor.bones[name];
    if(!bone)return null;
    point=new Vector3();
    bone.getWorldPosition(point);
    entry.points.set(name,point);
  }
  return point;
}

export function bowRope(rope,actors,m,reduced) {
  const mesh=rope.geometry,pos=mesh.attributes.position;
  const edge=rope.position.x?"x":"z",index=edge==="x"?0:2,along=2-index;
  const plane=rope.position[edge],sign=Math.sign(plane);
  const cache=rope.userData.flex??={base:pos.array.slice(),loaded:false,spots:[]};
  const {base,spots}=cache;
  let count=0;
  if(m.version>=22)for(const f of m.players) {
    if(f.outside || f.eliminated || !actors[f.slot] ||
        ["ring-in","ring-out","over-rope","perched","caught"].includes(f.mode))continue;
    const actor=actors[f.slot];
    if(Math.abs(f[edge]-plane)>2.7)continue;
    for(const [name,r] of samples) {
      const bone=actor.bones[name];
      if(!bone)continue;
      const sample=boneWorld(actor,name,m.tick);
      if(!sample)continue;
      probe.copy(sample);
      const height=probe.y-rope.position.y+.023;
      if(Math.abs(height)>=r+.055)continue;
      const depth=sign*(plane-probe[edge]);
      if(depth>r+.08 || depth<-.63)continue;
      const slot=spots[count++]??={};
      slot.along=index?probe.x:probe.z;
      slot.push=Math.max(0,Math.min(.58,Math.sqrt(Math.max(0,(r+.05)**2-height**2))-depth));
      slot.roll=height;
    }
  }
  // The recorded rebound keeps flexing the span briefly after the
  // wrestler leaves it: one decaying spot at the recorded position,
  // deeper for a square load than a glancing touch. The record is
  // the simulation's; this only reads it.
  const contact=latestContact(m,["rebound"]);
  if(contact && m.tick-contact.t<=14 && Math.abs(contact[edge]-plane)<.6) {
    const spot=spots[count++]??={};
    spot.along=index?contact.x:contact.z;
    spot.push=.3*(1-(m.tick-contact.t)/14)*(contact.outcome==="square"?1:.45);
    spot.roll=0;
  }
  if(!count && !cache.loaded)return;
  const extent=mesh.parameters.height*.5;
  for(let i=0;i<pos.count;i++) {
    const k=3*i,x=base[k+along],pin=Math.min(1,Math.max(0,(extent-Math.abs(x))/.49));
    let shift=0,vertical=0;
    for(let n=0;n<count;n++) {
      const p=spots[n],dist=Math.abs(x-p.along);
      const envelope=Math.exp(-dist*dist*.64)*pin;
      const push=p.push*envelope;
      if(push>shift) {
        shift=push;
        const wave=reduced?0:.018*Math.sin(m.tick*.42-dist*2.2);
        vertical=(wave-.24*p.roll)*envelope;
      }
    }
    pos.array[k+index]=base[k+index]+sign*shift;
    pos.array[k+1]=base[k+1]+vertical;
  }
  cache.loaded=count>0;
  pos.needsUpdate=true;
}
