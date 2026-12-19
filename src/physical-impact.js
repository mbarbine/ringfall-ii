// src/physical-impact.js
// Bounded presentation coefficients; authoritative collisions and outcomes are unchanged.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
import {impactSurface} from "./material-impact.js";
// Compatibility view of the single canonical material table.
export function surfaceResponse(floor,outside=false,ring=false){
  const p=impactSurface(floor,ring,outside);
  return {friction:p.tipFriction,restitution:p.restitution,maxBounce:p.maxBounce,damping:p.damping};
}
export function collisionVelocity(v,falling,profile){
 return {x:v.x*profile.friction,z:v.z*profile.friction,y:falling<0?Math.min(profile.maxBounce,-falling*profile.restitution):v.y};
}
export function recoilAccent(hit,age){
 const duration=hit.duration+(hit.settle??12);
 if(!Number.isFinite(age)||!Number.isFinite(duration)||age<0||age>=duration)return {neck:0,trunk:0,hips:0,twist:0};
 const strength=clamp(Number.isFinite(hit.impulse)?hit.impulse:.65,0,1.6);
 const tail=clamp((duration-age)/8,0,1);
 const spring=(delay,frequency,damping)=>{
  const t=(age-delay)/60;
  if(t<=0)return 0;
  // One heavy yield and a damped return, rather than several rapid
  // alternating twitches. Smoothly suppress the late reverse lobe.
  const oscillation=Math.sin(t*frequency);
  return oscillation*Math.exp(-t*damping)*tail*strength*(oscillation<0?.38:1);
 };
 const head=hit.zone==="head",leg=hit.zone==="leg",side=hit.side===-1?-1:1;
 return {neck:(head?.17:leg?.025:.055)*spring(1,23,12),
 trunk:(head?.07:leg?.085:.19)*spring(3,17,9),
 hips:(leg?.085:head?.016:.045)*spring(5,15,9),
 twist:side*(head?.14:leg?.065:.10)*spring(2,20,11)};
}
