// src/sightline.js
import {equipment} from "./environment.js";

// These actions can place the head or chest far from the authority's boot
// origin. Read the fitted rig once per draw, not once per fixture. The world
// matrix translation is the same point used by Object3D.getWorldPosition.
const lowModes=new Set(["down","grounded","mat","cover","covered","kickout","peel"]);
const landmarks=["head","chest","pelvis"];
function fittedTargets(actor){
  const points=[];
  for(const name of landmarks){
    const bone=actor?.bones?.[name];
    if(!bone)continue;
    bone.updateWorldMatrix(true,false);
    const a=bone.matrixWorld.elements;
    const x=a[12],y=a[13],z=a[14];
    if(Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(z))points.push({x,y,z});
  }
  return points;
}

function fixtureRise(o,spec,eye,x,y,z,top){
  const dx=eye.x-x,dz=eye.z-z;
  const t=((o.x-x)*dx+(o.z-z)*dz)/(dx*dx+dz*dz||1);
  if(!Number.isFinite(t) || t<.09 || t>1.06)return 0;
  const gap=Math.hypot(x+t*dx-o.x,z+t*dz-o.z);
  const cover=Math.min(1,Math.max(0,(Math.max(spec.rx,spec.rz)+.42-gap)*3));
  return cover*Math.min(2.42,(top-y)/t+y-eye.y);
}

// Raise the lens along the existing azimuth. Resolve the two body lines
// separately so a clear midpoint cannot hide a hand behind a speaker.
// The optional fitted landmarks are restricted to current exterior play by
// Arena. Earlier cameras and calls without a rig keep the original result.
export function clearLens(m,eye,focus,actors=null) {
  let rise=0,posed=null;
  for(const o of m.objects??[]) {
    if(!o || !Number.isFinite(o.x) || !Number.isFinite(o.z))continue;
    const spec=equipment[o.kind];
    if(!spec?.fixture || o.brokenAt!=null || o.owner!=null || o.flight)continue;
    const top=(spec.height??.86)+(o.outside?-.67:0)+.18;
    for(const p of m.players) {
      if(!p || p.eliminated)continue;
      const y=(p.outside?-.67:0)+(p.mode==="down"?.33:1.12);
      rise=Math.max(rise,fixtureRise(o,spec,eye,p.x,y,p.z,top));
      if(m.version>=39 && actors && lowModes.has(p.mode)) {
        posed??=new Map();
        if(!posed.has(p.slot))posed.set(p.slot,fittedTargets(actors[p.slot]));
        for(const point of posed.get(p.slot))
          rise=Math.max(rise,fixtureRise(o,spec,eye,point.x,point.y,point.z,top));
      }
    }
  }
  eye.y+=rise;
  const air=m.players.some(p=>p && !p.eliminated && (p.flight || p.airFrom || p.mode==="thrown" ||
    p.mode==="down" && p.age<17));
  if(air) {
    eye.x+=(eye.x-focus.x)*.095;
    eye.z+=(eye.z-focus.z)*.095;
    eye.y+=.28;
  }
}
