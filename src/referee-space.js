// src/referee-space.js
// Reserve a short visible travel lane; no opponent intent or future roll is read.
import {venues} from "./league.js";

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const finite=value=>Number.isFinite(value)?value:0;
const moving=new Set(["dive","rush","thrown","whipped"]);
const directions=Array.from({length:16},(_,i)=>[Math.sin(i*Math.PI/8),Math.cos(i*Math.PI/8)]);

function gap(x,z,f) {
  let dx=finite(f.vx)*.24,dz=finite(f.vz)*.24;
  const travel=Math.hypot(dx,dz);
  if(travel>1.35){dx*=1.35/travel;dz*=1.35/travel;}
  const span=dx*dx+dz*dz;
  const along=span?clamp(((x-f.x)*dx+(z-f.z)*dz)/span,0,1):0;
  return Math.hypot(x-f.x-dx*along,z-f.z-dz*along)-(f.flight || moving.has(f.mode)?1.06:.90);
}

export function refereeLane(m,point,out={}) {
  out.x=point.x;out.z=point.z;out.yielding=false;out.threat=null;
  if(m.version<39 || m.pin || m.result)return out;
  const active=m.players.filter(f=>!f.outside && !f.eliminated &&
    (f.flight || moving.has(f.mode) || Math.hypot(finite(f.vx),finite(f.vz))>.65));
  if(!active.length)return out;
  const danger=active.find(f=>gap(point.x,point.z,f)<0);
  if(!danger)return out;
  const venue=venues[m.options.venue];
  let best=Infinity;
  // A finite candidate set avoids history-dependent side flips on replay seeks.
  for(const radius of [.22,.44,.66,.88,1.10,1.32])for(const [dx,dz] of directions) {
    const x=clamp(point.x+dx*radius,-venue.x+.58,venue.x-.58);
    const z=clamp(point.z+dz*radius,-venue.z+.58,venue.z-.58);
    let clearance=Infinity;
    for(const f of active)clearance=Math.min(clearance,gap(x,z,f));
    const score=Math.hypot(x-point.x,z-point.z)+Math.max(0,.07-clearance)*14;
    if(score>=best)continue;
    best=score;out.x=x;out.z=z;
  }
  out.yielding=Math.hypot(out.x-point.x,out.z-point.z)>.02;
  out.threat=danger.slot;
  return out;
}
