// src/aerial-recovery.js
// Presentation only: release paired aerial contact as the receiver rises.
const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
export function elbowRecovery(age,duration,impact,rise=0){
  if(![age,duration,impact,rise].every(Number.isFinite)||duration<=impact||impact<0)
    return {recovery:1,release:0};
  const end=duration-impact;
  const start=Math.min(24,Math.max(0,end-1));
  return {recovery:smooth((age-start)/(end-start)),release:1-smooth(rise/.22)};
}
