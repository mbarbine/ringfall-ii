// src/kick-choreography.js
// Presentation-only offsets, in the original facing plane. The contact
// solver, action clock and confirmed hit event continue to own the endpoint.
const profiles=Object.freeze({
  snap:  [.035,.115,-.115,-.10,.18,-.06,.085],
  drive: [.055,.080,-.150,-.04,.12,-.12,.105],
  cut:   [.070,.040,-.065,.12,-.13,.04,.050],
  reap:  [.145,.025,-.040,.27,-.20,.08,.045],
  round: [.150,.085,-.090,.24,.08,-.07,.080],
  wheel: [.160,.120,-.055,.30,.10,-.02,.085],
  drop:  [.045,.205,-.065,.06,.29,-.04,.070],
});
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
const window=(t,a,b,c)=>smooth((t-a)/(b-a))*(1-smooth((t-b)/(c-b)));
export function kickChoreography(lane,zone,phase,out,side,reach){
  const zero={x:0,y:0,z:0,poleX:0,poleY:0,poleZ:0,recover:0};
  if(!Object.hasOwn(profiles,lane)||
     ![phase,out,side,reach].every(Number.isFinite)||reach<=0||phase<0||out>.36)return zero;
  const p=profiles[lane],sign=side<0?-1:1;
  const scale=clamp(reach/.9,.65,1.35),high=zone==="head",low=zone==="leg";
  // The preparation offsets finish before contact. A separate recovery
  // fold begins only after the fitted hit has released its landmark.
  const pre=window(phase,.02,lane==="drop"?.56:.40,1);
  const recover=window(out,.15,.23,.36);
  const height=high?1.12:low?.72:1;
  if(!pre)return {...zero,recover:p[6]*recover*scale};
  return {
    x:sign*p[0]*pre*scale,
    y:p[1]*pre*scale*height,
    z:p[2]*pre*scale,
    poleX:sign*p[3]*pre,
    poleY:p[4]*pre,
    poleZ:p[5]*pre,
    recover:p[6]*recover*scale,
  };
}
