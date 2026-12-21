// src/secondary-motion.js
import {rearControl} from "./grip-policy.js";
import {tableOnFloor,tableSize} from "./table.js";
import {venues} from "./league.js";
import {equipment} from "./environment.js";

// Integrate from the landing impulse at 120 Hz. Replaying the short contact
// instead of sharing a frame accumulator also works on a backwards seek.
export function articulatedLift(t,chain,arm,velocity,elasticity) {
  const a=chain.first,b=chain.second;
  if(!(a>0&&b>0))return NaN;
  const h=1/120,steps=Math.floor(t*120);
  let q=0,r=0,u=.66*velocity/a,v=.34*velocity/b;
  const stop=arm?1.18:.86;
  for(let i=0;i<=steps;i++){
    const dt=i===steps?t-steps*h:h;
    const torque=(r-q)*10+1.7*(v-u);
    u+=dt*(torque-5.9*Math.cos(q)/a-3.8*u-14*q);
    v+=dt*(-torque-3.91*Math.cos(r)/b-2.6*v-9*r);
    q+=dt*u;r+=dt*v;
    if(q<0){q=0;u=Math.abs(u)*elasticity;}
    if(q>stop){q=stop;u=-Math.abs(u)*.21;}
    if(r>q+stop){r=q+stop;v=Math.min(v,u);}
    if(r<-.52){r=-.52;v=Math.abs(v)*.18;}
    if(a*Math.sin(q)+b*Math.sin(r)<0) {
      r=-Math.asin(Math.min(1,a*Math.sin(q)/b));
      v=Math.abs(v)*elasticity;
    }
  }
  return Math.max(0,a*Math.sin(q)+b*Math.sin(r));
}

function project(point,x,z,rx,rz) {
  const dx=point.x-x,dz=point.z-z;
  if(Math.abs(dx)>=rx || Math.abs(dz)>=rz)return;
  if(rx-Math.abs(dx)<rz-Math.abs(dz))point.x=x+(dx<0?-rx:rx);
  else point.z=z+(dz<0?-rz:rz);
}

// Ease toward the near face before the limb enters the rail footprint.
// The carrier's position fixes the approach side even as the body crosses.
export function railContact(m,f,o,point,floor,r,owner=f.target){
  const spec=equipment.rail;
  const dx=Math.abs(point.x-o.x)-spec.rx-r;
  const side=(m.players?.[owner]?.z??f.z)<o.z?-1:1;
  const depth=spec.rz+r-side*(point.z-o.z);
  if(dx>=.4 || depth<=0 || depth>2*(spec.rz+r)+.35 || point.y>=floor+1.32)return;
  const fade=d=>{const t=Math.min(1,Math.max(0,d));return t*t*(3-2*t)};
  // A bridging receiver drops feet-first onto the near face. Start
  // guiding the boots above the rail instead of pushing them sideways
  // in the last few centimetres of descent.
  const approach=f.rear && rearControl(m)?1.07:.42;
  const weight=fade(1-dx/.4)*fade((floor+1.32-point.y)/approach)*
    fade((2*(spec.rz+r)+.35-depth)/.35);
  point.z+=side*depth*weight;
}

export function supportTip(m,f,point,floor,r) {
  const v=venues[m.options.venue];
  for(const k of ["x","z"]) {
    const limit=v[k]+(f.outside?2.6:0)-r;
    point[k]=Math.max(-limit,Math.min(limit,point[k]));
  }
  if(f.outside)project(point,0,0,v.x+r,v.z+r);
  if(m.table && tableOnFloor(m,f) && point.y<floor+tableSize.height+r)
    project(point,m.table.x,m.table.z,tableSize.width/2+r,tableSize.depth/2+r);
  for(const o of m.objects??[]){
    const spec=equipment[o.kind];
    if(!spec || spec.portable || o.brokenAt!=null || o.outside!==f.outside)continue;
    if(m.version>=39 && o.kind==="rail" && f.mode==="thrown"){
      railContact(m,f,o,point,floor,r);
    }else if(f.mode==="thrown" && f.rear && rearControl(m) && (o.kind==="pallet" || o.kind==="steps")){
      // The boot can clear the top of a low fixture. Support it from
      // below instead of snapping it between opposite side faces.
      const dx=Math.abs(point.x-o.x)-spec.rx,dz=Math.abs(point.z-o.z)-spec.rz;
      const cover=Math.min(1,Math.max(0,(r-Math.max(dx,dz))/.25));
      const top=o.kind==="steps"?.68:.16;
      const load=Math.min(1,Math.max(0,(f.duration-f.age)/9));
      point.y=Math.max(point.y,floor+r+top*cover*load);
    }else project(point,o.x,o.z,spec.rx+r,spec.rz+r);
  }
  point.y=Math.max(floor+r,point.y);
}
