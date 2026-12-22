// src/prop-clearance.js
// A loose prop gives way before it can split a paired pose. The owner,
// durability, landing checks and all wrestler positions stay with the match.
import {sections} from "./ringside-kit.js";
import { equipment, updatePiece } from "./environment.js";
import { venues } from "./league.js";
import { tableGap } from "./table.js";

// Circumscribed floor radii of the fitted assets, including lid and chair feet.
export const looseRadius = {bin:.29,chair:.38,
  ...Object.fromEntries(Object.entries(sections).map(([id,s])=>[id,Math.hypot(s.rx,s.rz)]))};
export const loose = o => !!looseRadius[o.kind] && !o.seat && !o.flight && !o.pickup && o.owner == null && o.brokenAt == null;
const prone = new Set(["down","covered","grounded","caught","kickout","out"]);
const rays = Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)]);

// Distance to the fighter's footprint. A grounded root is at the heels.
// A carried or falling receiver must still be able to land on the prop.
function intrusion(f,x,z,r) {
  if(f.eliminated || f.mode==="carried" || f.mode==="thrown") return;
  let dx=x-f.x,dz=z-f.z;
  const flat=prone.has(f.mode);
  if(flat) {
    const ux=Math.sin(f.angle),uz=Math.cos(f.angle);
    const length=f.mode==="down" && !f.landed ? 1.76*Math.min(1,f.age/15) : 1.76;
    const along=Math.min(length,Math.max(0,-dx*ux-dz*uz));
    dx+=ux*along;
    dz+=uz*along;
  }
  // Wide stances project the support boot past the hip, particularly on
  // heavyweight rigs. Keep the contact envelope within 1.25 m pickup range.
  const clearance=r+(flat ? .33 : f.mode==="throw" ? .58 : f.speed>3 ? .6 : .51);
  const d2=dx*dx+dz*dz;
  if(d2>=clearance*clearance-1e-9)return;
  const d=Math.sqrt(d2);
  if(d<1e-6)return {x:Math.cos(f.angle),z:-Math.sin(f.angle),depth:clearance};
  return {x:dx/d,z:dz/d,depth:clearance-d};
}

function recoiling(m,o,f){
  return o.bracedBy===f.slot && o.struck!=null && m.tick-o.struck<9;
}

function open(m,o,x,z,r) {
  const v=venues[m.options.venue];
  const edge=o.outside?2.6:0;
  if(Math.abs(x)>v.x+edge-r || Math.abs(z)>v.z+edge-r)return false;
  if(o.outside && Math.abs(x)<v.x+r && Math.abs(z)<v.z+r)return false;
  if(!m.table.broken && o.outside===v.ring && tableGap(m.table,{x,z})<r)return false;
  for(const p of m.objects) {
    if(p===o || p.outside!==o.outside || p.owner!=null || p.flight || p.brokenAt!=null)continue;
    if(loose(p)) {
      if((x-p.x)**2+(z-p.z)**2<(r+looseRadius[p.kind])**2)return false;
    } else {
      const {rx,rz}=equipment[p.kind];
      if(Math.abs(x-p.x)<rx+r && Math.abs(z-p.z)<rz+r)return false;
    }
  }
  for(const f of m.players){
    if(f.outside!==o.outside)continue;
    if(recoiling(m,o,f) && (x-o.x)*(o.x-f.x)+(z-o.z)*(o.z-f.z)>0)continue;
    if(intrusion(f,x,z,r))return false;
  }
  return true;
}

// Normal contacts slide by just the penetration depth. At a wall or between
// two players search nearby tangents, keeping the answer independent of FPS.
export function clearLooseProps(m) {
  if(m.version<22 || !m.objects)return;
  for(const o of m.objects) {
    if(!loose(o))continue;
    const r=looseRadius[o.kind];
    let hit;
    for(const f of m.players) {
      if(f.outside!==o.outside)continue;
      // A committed recoil may enter boot clearance. Let the prop give
      // way over the following frames, without moving it out of reach
      // ahead of the collision or creating a one-frame teleport.
      const reaction=f.reaction;
      if(f.mode==="stun" && reaction?.brace===o.kind && m.tick-reaction.t<reaction.duration)continue;
      const next=intrusion(f,o.x,o.z,r);
      if(next && recoiling(m,o,f))
        next.depth=Math.min(next.depth,.015+.011*(m.tick-o.struck));
      if(next && (!hit || next.depth>hit.depth))hit=next;
    }
    if(!hit)continue;
    const shift=hit.depth+.008;
    let x=o.x+hit.x*shift,z=o.z+hit.z*shift;
    if(!open(m,o,x,z,r)) {
      let found=false;
      for(let length=shift;length<2.5 && !found;length+=.065) {
        for(const [u,v] of rays) {
          x=o.x+length*(u*hit.x-v*hit.z);
          z=o.z+length*(u*hit.z+v*hit.x);
          if(open(m,o,x,z,r)){found=true;break;}
        }
      }
      if(!found)continue;
    }
    updatePiece(m,o.kind,{x,z});
  }
}

// Preserve pickup, flight and break boundaries. Only a prop that was loose
// on the same surface at both endpoints can slide between room samples.
export function sampleLooseProps(a,b,k) {
  if(!a || !b || a===b)return a;
  let objects=a;
  for(let i=0;i<a.length;i++) {
    const o=a[i],next=b[i];
    if(!loose(o) || o.kind!==next?.kind || !loose(next) || o.outside!==next.outside ||
       (o.x===next.x && o.z===next.z))continue;
    if(objects===a)objects=a.slice();
    objects[i]={...o,x:o.x+(next.x-o.x)*k,z:o.z+(next.z-o.z)*k};
  }
  return objects;
}
