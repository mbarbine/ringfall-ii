// src/prop-presentation.js
// Render-only support and docking from recorded object state and fitted rig contacts.
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
export function settlePresentation(obj,tick,ground,reduced=false){
 const s=obj.settle,rest=obj.restTilt??0;
 if(!s||!Number.isFinite(s.t))return {rx:rest,ry:obj.restAngle??0,rz:0,lift:0};
 const age=clamp((tick-s.t)/60,0,.65),u=age/.65;
 const smooth=u*u*(3-2*u);
 const moving=!reduced;
 // Interpolate tilt into the recorded resting angle, not a permanent airborne tilt.
 const rx=rest+(moving?-.24*Math.sin(Math.PI*u)*(1-u):0);
 const ry=(s.angle??obj.restAngle??0)+(s.spin??0)*(reduced?.65:age);
 const rz=moving?.13*Math.sin(18*age)*(1-u)**2:0;
 const lift=moving?Math.max(0,(s.y-ground)*(1-smooth))+Math.max(0,(s.vy??0)*age-4.9*age*age)*(1-u):0;
 return {rx,ry,rz,lift};
}
export function gripYaw(left,right,facing){
 const x=right.x-left.x,z=right.z-left.z;
 if(!Number.isFinite(x)||!Number.isFinite(z)||Math.hypot(x,z)<.025)return facing;
 const yaw=Math.atan2(-z,x);
 // Keep the fitted handle aligned with the wrestler's facing hemisphere.
 const diff=Math.atan2(Math.sin(yaw-facing),Math.cos(yaw-facing));
 return facing+(Math.abs(diff)>Math.PI/2?Math.atan2(Math.sin(diff+Math.PI),Math.cos(diff+Math.PI)):diff);
}
export function supportHeight(bounds,rx,ry,rz){
 // YXZ Euler: vertical row of the rotation matrix is independent of yaw.
 const a=Math.cos(rx)*Math.sin(rz),b=Math.cos(rx)*Math.cos(rz),c=-Math.sin(rx);
 return -((a>=0?bounds.min.x:bounds.max.x)*a+(b>=0?bounds.min.y:bounds.max.y)*b+(c>=0?bounds.min.z:bounds.max.z)*c);
}
