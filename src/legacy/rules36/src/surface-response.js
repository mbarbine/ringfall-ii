// src/surface-response.js
import {venues} from "./league.js";
import {cutsTable,tableOnFloor} from "./table.js";

// One secondary contact per stagger. Rebound consumes existing momentum.
// The original strike remains the only damage and score event.
export function surfaceStep(m,f,emit) {
  if(f.mode!=="stun" || f.outside || m.options.mode==="training")return;
  const h=f.reaction;
  if(!h || h.scenery || !(h.impulse>=.66) || m.tick-h.t>21)return;
  const key=m.options.venue,v=venues[key];
  const x=Math.sin(h.angle),z=Math.cos(h.angle);
  if(!Number.isFinite(x))return;
  if(!h.deflection && m.tick-h.t<=12) {
    const tx=x?(v.x-.52-Math.sign(x)*f.x)/Math.abs(x):Infinity;
    const tz=z?(v.z-.52-Math.sign(z)*f.z)/Math.abs(z):Infinity;
    const face=tx<tz?"x":"z";
    if(Math.min(tx,tz)<.13*h.impulse && Math.abs(face==="x"?x:z)>.36 && key!=="backstage") {
      const elastic=key==="yard"?.36:v.ring?.48:.19;
      const glance=key==="underground"?.79:.25;
      const dx=x*(face==="x"?-elastic:glance),dz=z*(face==="z"?-elastic:glance);
      h.deflection={t:m.tick,dx,dz};
      const e=emit(m,"surface",f,null,v.ring?"Off the ropes":key==="yard"?"Fence return":"Rail glance");
      Object.assign(e,{edge:[f.x,f.z],surface:key,axis:Math.atan2(dx,dz)});
    }
  }
  const d=h.deflection;
  let dx=0,dz=0;
  if(d) {
    const age=m.tick-d.t;
    if(age>=10)return;
    const w=(10-age)/55;
    dx=d.dx*w;dz=d.dz*w;
  } else if(key==="yard" && m.tick-h.t<9) {
    const slip=.018*(1-(m.tick-h.t)/9);
    dx=x*slip;dz=z*slip;
  } else return;
  const end={x:f.x+dx,z:f.z+dz};
  if(tableOnFloor(m,f) && cutsTable(m.table,f,end,.34))return;
  f.x=end.x;f.z=end.z;
}
