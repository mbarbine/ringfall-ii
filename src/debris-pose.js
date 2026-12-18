// Reconstruct a broken prop from its authoritative break tick. Render only.
const clamp=n=>Math.max(0,Math.min(1,n));
const specs={
  pallet:{pieces:6,travel:.84,hang:.44,width:.45,depth:.11,wood:true},
  chair:{pieces:3,travel:.95,hang:.42,width:.19,depth:.07},
  rail:{pieces:3,travel:.63,hang:.35,width:.26,depth:.07},
  bin:{pieces:3,travel:.58,hang:.36,width:.19,depth:.09},
  fixture:{pieces:3,travel:.42,hang:.31,width:.14,depth:.075},
};
const specFor=kind=>Object.hasOwn(specs,kind)?specs[kind]:specs.fixture;
export const debrisCount=kind=>specFor(kind).pieces;
export function debrisPose(out,object,index,tick,ground=0,reduced=false) {
  const spec=specFor(object.kind);
  if(index<0 || index>=spec.pieces || !Number.isFinite(object.brokenAt) || tick<object.brokenAt)return false;
  const age=reduced?1:(tick-object.brokenAt)/60;
  const lane=Number.isFinite(object.bend)?object.bend:Math.atan2(object.x,object.z);
  const spread=(index-(spec.pieces-1)*.5)*(spec.wood?.34:.65);
  const yaw=lane+spread,hang=spec.hang*(.74+.12*(index%3));
  const time=clamp(age/hang),slide=clamp(age/(hang+.23));
  const progress=1-(1-slide)**2.2;
  const hop=4*time*(1-time)*(.12+.055*(index%3));
  const travel=spec.travel*(.50+.12*index)*progress;
  const relaxed=clamp(age/(hang+.12));
  const tumble=Math.sin(Math.PI*relaxed)*(index%2?-1:1);
  out.x=object.x+Math.sin(yaw)*travel;
  out.z=object.z+Math.cos(yaw)*travel;
  out.rx=.63*tumble;out.rz=.34*tumble;out.ry=yaw+relaxed*(index%2?-.92:.84);
  out.sx=spec.width*(.82+.10*(index%4));out.sy=spec.wood?.042:.033;out.sz=spec.depth;
  // Project the whole rotated box onto Y, including combined yaw and tilt.
  const cx=Math.cos(out.rx),sx=Math.sin(out.rx),cy=Math.cos(out.ry),sy=Math.sin(out.ry),cz=Math.cos(out.rz),sz=Math.sin(out.rz);
  const support=.5*(Math.abs(cx*sz+sx*cz*sy)*out.sx+Math.abs(cx*cz-sx*sz*sy)*out.sy+Math.abs(sx*cy)*out.sz);
  out.y=ground+support+.006+hop;
  out.wood=!!spec.wood;
  return true;
}
