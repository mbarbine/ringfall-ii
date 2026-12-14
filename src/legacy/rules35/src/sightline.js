// src/sightline.js
import {equipment} from "./environment.js";

// Raise the lens along the existing azimuth. Resolve the two body lines
// separately so a clear midpoint cannot hide a hand behind a speaker.
export function clearLens(m,eye,focus) {
  let rise=0;
  for(const o of m.objects??[]) {
    const spec=equipment[o.kind];
    if(!spec?.fixture || o.brokenAt!=null || o.owner!=null || o.flight)continue;
    const top=(spec.height??.86)+(o.outside?-.67:0)+.18;
    for(const p of m.players) {
      if(p.eliminated)continue;
      const x=eye.x-p.x,z=eye.z-p.z;
      const t=((o.x-p.x)*x+(o.z-p.z)*z)/(x*x+z*z||1);
      if(t<.09 || t>1.06)continue;
      const gap=Math.hypot(p.x+t*x-o.x,p.z+t*z-o.z);
      const cover=Math.min(1,Math.max(0,(Math.max(spec.rx,spec.rz)+.42-gap)*3));
      const y=(p.outside?-.67:0)+(p.mode==="down"?.33:1.12);
      rise=Math.max(rise,cover*Math.min(2.42,(top-y)/t+y-eye.y));
    }
  }
  eye.y+=rise;
  const air=m.players.some(p=>p.flight || p.airFrom || p.mode==="thrown" ||
    p.mode==="down" && p.age<17);
  if(air) {
    eye.x+=(eye.x-focus.x)*.095;
    eye.z+=(eye.z-focus.z)*.095;
    eye.y+=.28;
  }
}
