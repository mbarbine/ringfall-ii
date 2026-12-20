// src/rack-clearance.js
import {projectBend} from './joint-bend.js';
// Preserve the nearest-point correction, with a deterministic lateral
// escape plane when the crown and receiver spine coincide exactly.
export function rackClearance(out,closest,spine,preferred,margin,weight,guard=0){
  const length=Math.hypot(closest.x,closest.y,closest.z);
  if(!Number.isFinite(length)||!Number.isFinite(margin)||length>=margin||margin<=0)return false;
  const w=Math.max(0,Math.min(1,weight*4));
  const correction=Math.max(guard-length,(margin-length)*w*w*(3-2*w));
  if(!(correction>0))return false;
  if(length>1e-6){
    out.set(closest.x/length*correction,closest.y/length*correction,closest.z/length*correction);
  }else{
    if(!projectBend(out,spine,preferred,{x:0,y:1,z:0})){
      const n=Math.hypot(preferred.x,preferred.y,preferred.z);
      if(!(n>1e-8)||!Number.isFinite(n))return false;
      out.set(preferred.x/n,preferred.y/n,preferred.z/n);
    }
    out.multiplyScalar(correction);
  }
  return true;
}
