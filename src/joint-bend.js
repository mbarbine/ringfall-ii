// src/joint-bend.js
// Resolve a stable perpendicular plane for an anatomical flexion limit.
// The caller owns the joint axis and chooses an anatomical fallback pole.
export function projectBend(out,axis,preferred,fallback){
  const length=Math.hypot(axis.x,axis.y,axis.z);
  if(!Number.isFinite(length)||length<1e-8)return false;
  const x=axis.x/length,y=axis.y/length,z=axis.z/length;
  function project(v){
    if(!v)return false;
    const n=Math.hypot(v.x,v.y,v.z);
    if(!Number.isFinite(n)||n<1e-8)return false;
    const dot=(v.x*x+v.y*y+v.z*z)/n;
    const a=v.x/n-dot*x,b=v.y/n-dot*y,c=v.z/n-dot*z;
    const m=Math.hypot(a,b,c);
    if(m<1e-3)return false;
    out.set(a/m,b/m,c/m);
    return true;
  }
  if(project(preferred)||project(fallback))return true;
  // Last resort: choose the least aligned cardinal axis, not a zero vector.
  const a=Math.abs(x),b=Math.abs(y),c=Math.abs(z);
  return project(a<=b&&a<=c?{x:1,y:0,z:0}:b<=c?{x:0,y:1,z:0}:{x:0,y:0,z:1});
}
