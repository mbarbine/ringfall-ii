// src/motion-continuity.js
// Match the rendered jump envelope at the instant flight ownership changes.
export function jumpFlightStart(f){
 if(f.mode!=='jump')return 0;
 const age=Number.isFinite(f.age)?Math.max(0,Math.min(34,f.age)):0;
 const height=f.jumpMotion?.height;
 if(Number.isFinite(height)&&height>=0&&height<=1.45+1e-9){
  const duration=Number.isFinite(f.duration)&&f.duration>0?f.duration:34;
  const u=Math.min(1,age/duration);
  return height*4*u*(1-u);
 }
 return .72*Math.sin(Math.PI*age/34);
}
