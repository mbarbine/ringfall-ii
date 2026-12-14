// src/prop-flight.js
import {equipment} from "./environment.js";
import {tableOnFloor,tableSize} from "./table.js";
import {venues} from "./league.js";

// Sweep a moving prop centre against the expanded bounds of each obstacle.
// Keep the earliest contact, independent of player iteration order.
function entry(a,b,x,z,rx,rz) {
  let enter=0,leave=1;
  for(const [start,delta,r] of [[a.x-x,b.x-a.x,rx],[a.z-z,b.z-a.z,rz]]) {
    if(Math.abs(delta)<1e-8) {
      if(Math.abs(start)>r)return Infinity;
      continue;
    }
    const left=(-r-start)/delta,right=(r-start)/delta;
    enter=Math.max(enter,Math.min(left,right));
    leave=Math.min(leave,Math.max(left,right));
    if(leave<enter)return Infinity;
  }
  return enter;
}

export function sweepProp(m,o,end,source,age) {
  let first=Infinity,hit,fixture;
  const radius=o.kind==="chair"?.24:.21;
  const v=venues[m.options.venue];
  const floor=(x,z)=>v.ring && (Math.abs(x)>v.x || Math.abs(z)>v.z);
  const at=k=>({x:o.x+k*(end.x-o.x),z:o.z+k*(end.z-o.z)});
  const check=(object,rx,rz,body=false)=>{
    const k=entry(o,end,object.x,object.z,rx+radius,rz+radius);
    if(k>=first)return;
    const {x,z}=at(k);
    if(floor(x,z)!==object.outside)return;
    first=k;
    hit=body?object:null;
    fixture=body?null:object;
  };
  for(const item of m.objects) {
    const spec=equipment[item.kind];
    if(!spec || spec.portable || item.brokenAt!=null)continue;
    check(item,spec.rx,spec.rz);
  }
  if(tableOnFloor(m,o))check({...m.table,kind:"table",outside:o.outside},tableSize.width/2,tableSize.depth/2);
  if(age>3)for(const f of m.players) {
    if(f===source || f.eliminated || (m.options.mode==="tag" && f.slot%2===source.slot%2) ||
       !["ready","attack","stun","taunt","pickup"].includes(f.mode))continue;
    check(f,.29,.29,true);
  }
  const stop=at(Math.min(1,first));
  return {...stop,outside:floor(stop.x,stop.z),hit,fixture};
}
