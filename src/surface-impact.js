import {venues} from "./league.js";

export const surfaceImpactPolicy="floor-cues-v1";
export function strikeSurface(venue,outside) {
  return venue.ring && outside ? "concrete" : venue.floor;
}

// Stamp only a confirmed contact. Specialized moves still own damage,
// timing, fall state and prop collisions. This describes what already landed.
export function stampSurfaceImpact(m,event,receiver,kind,prop=null) {
  if(m.options?.impactPolicy!==surfaceImpactPolicy || !receiver || prop ||
     (event.outcome!=null && event.outcome!=="hit") || event.t!==m.tick)return;
  const material=strikeSurface(venues[m.options.venue],receiver.outside);
  const deck=material==="canvas"?event.deck:null;
  const x=event.x??deck?.[0]??receiver.x, z=event.z??deck?.[1]??receiver.z;
  const force=event.slamPower??event.impulse??deck?.[2]??.8;
  if(![x,z,force].every(Number.isFinite))return;
  event.surfaceImpact={kind,material,x,z,force:Math.max(.29,Math.min(force,1.75))};
}
