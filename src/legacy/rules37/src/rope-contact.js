// src/rope-contact.js
// Port of the pinned FRWF Arena.computeRopePoint envelope. Drive the
// contact patch from fitted joints. Pin the ends and allow multiple loads.
import { Vector3 } from "three";
const probe=new Vector3();
const samples=[["pelvis",.25],["chest",.29],["head",.19],
  ["leftUpperArm",.135],["rightUpperArm",.135],["leftShin",.134],["rightShin",.134]];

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
      bone.getWorldPosition(probe);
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
