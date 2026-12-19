// Resolve floor and clearance in simulation coordinates; no renderer queries.
import {equipment} from "./environment.js";
import {sweptObjectBox} from "./object-combat.js";
import {cutsTable,tableOnFloor} from "./table.js";

export function strikeSurface(venue,outside) {
  return venue.ring && outside ? "concrete" : venue.floor;
}

export function clearStrikeFall(m,venue,f,axis,extent) {
  const edge=f.outside ? 2.6 : 0, margin=.24;
  const a={x:f.x,y:0,z:f.z};
  const b={x:f.x+extent*Math.sin(axis),y:0,z:f.z+extent*Math.cos(axis)};
  const inside=p=>Math.abs(p.x)<=venue.x+edge-margin && Math.abs(p.z)<=venue.z+edge-margin;
  if(!inside(a)||!inside(b))return false;
  const box=(x,z,rx,rz)=>({min:{x:x-rx,y:0,z:z-rz},max:{x:x+rx,y:1,z:z+rz}});
  // Endpoints can both be outside yet the torso can cross a ring corner.
  if(f.outside && sweptObjectBox(a,b,box(0,0,venue.x,venue.z),margin))return false;
  if(tableOnFloor(m,f) && cutsTable(m.table,a,b,margin))return false;
  for(const o of m.objects??[]) {
    const shape=equipment[o.kind];
    if(!shape || o.outside!==f.outside || o.owner!=null || o.flight || o.brokenAt!=null)continue;
    if(sweptObjectBox(a,b,box(o.x,o.z,shape.rx,shape.rz),margin))return false;
  }
  return true;
}

// Shared by the pose and the landing cue. This is the animation's contact
// beat, not a claim of native mesh collision.
export const strikeFallContactAge=24;
