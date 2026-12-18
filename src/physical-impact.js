// src/physical-impact.js
// Bounded presentation coefficients; authoritative collisions and outcomes are unchanged.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const floors=Object.freeze({
  "canvas": {
    "friction": 0.76,
    "restitution": 0.18,
    "maxBounce": 0.44,
    "damping": 5.8
  },
  "rubber": {
    "friction": 0.7,
    "restitution": 0.13,
    "maxBounce": 0.34,
    "damping": 6.2
  },
  "yardTurf": {
    "friction": 0.66,
    "restitution": 0.09,
    "maxBounce": 0.26,
    "damping": 6.5
  },
  "concrete": {
    "friction": 0.86,
    "restitution": 0.22,
    "maxBounce": 0.52,
    "damping": 5.8
  }
});
export function surfaceResponse(floor,outside=false,ring=false){
 const id=ring&&outside?"concrete":floor;
 return {...(Object.hasOwn(floors,id)?floors[id]:floors.canvas)};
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
  return t<=0?0:Math.sin(t*frequency)*Math.exp(-t*damping)*tail*strength;
 };
 const head=hit.zone==="head",leg=hit.zone==="leg",side=hit.side===-1?-1:1;
 return {neck:(head?.13:leg?.025:.055)*spring(1,27,11),
 trunk:(head?.07:leg?.065:.15)*spring(3,19,8),
 hips:(leg?.065:head?.016:.036)*spring(5,17,8),
 twist:side*(head?.11:leg?.065:.085)*spring(2,24,10)};
}
