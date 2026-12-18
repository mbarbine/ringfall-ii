// Spectator-independent, read-only player coaching. This is a cue about
// visible movement; it must not choose an attack, grant range, or predict a hit.
const MOVE_THRESHOLD=2.65, READ_AHEAD=.32, READ_RANGE=2.75;

export function runnerRead(m,f,p,blocked=()=>false) {
  if (!(m?.version>=39) || m?.phase!=="live" || m.pin || m.lock || m.standCount ||
      m.intermission || m.result || !f || !p || f.slot===p.slot ||
      f.eliminated || p.eliminated || f.mode!=="ready" || p.mode!=="ready" ||
      f.outside!==p.outside || f.guard || f.stamina<5 ||
      !(p.runTicks>=9 || p.coast>0 || p.rebound>0))return;
  if (![f.x,f.z,f.vx,f.vz,p.x,p.z,p.vx,p.vz].every(Number.isFinite) ||
      Math.hypot(p.vx,p.vz)<MOVE_THRESHOLD)return;
  const x=p.x-f.x,z=p.z-f.z,gap=Math.hypot(x,z);
  if(gap<.65 || gap>READ_RANGE)return;
  const vx=p.vx-f.vx,vz=p.vz-f.vz;
  const along=(x*vx+z*vz)/gap, across=Math.abs(x*vz-z*vx)/gap;
  const rivalAlong=(x*p.vx+z*p.vz)/gap;
  const speed2=vx*vx+vz*vz;
  const t=speed2>0 ? Math.max(0,Math.min(READ_AHEAD,-along*gap/speed2)) : 0;
  const closest=Math.hypot(x+vx*t,z+vz*t);
  // The table or similar geometry already visible to this seat can veto
  // advice. No future authoritative state or opponent input is read.
  const point={x:p.x+p.vx*t,z:p.z+p.vz*t};
  if(blocked(point))return;
  if(along<=-1.5 && across>=1.8 && closest<=1.32)
    return {kind:"crossing",cue:"Runner crossing · Aim ahead of their path"};
  if(along<=-1.45 && closest<=1.4)
    return {kind:"closing",cue:rivalAlong>0 ? "Closing on the runner · Strike when in reach" :
      "Runner closing · Time a quick strike or Guard"};
  if(along>=1.5 && rivalAlong>.7 && gap>=1.18)
    return {kind:"retreating",cue:"Runner pulling away · Close the gap before striking"};
}
