// src/fall-clearance.js
// Conservative fitted landmark support. This is not a skinned-mesh contact solver.
export function landmarkLift(points,floor,weight,limit=.16){
 if(!Number.isFinite(floor)||!Number.isFinite(weight)||weight<=0)return 0;
 let deficit=0;
 for(const p of points)if(Number.isFinite(p.y)&&Number.isFinite(p.radius)&&p.radius>=0)
  deficit=Math.max(deficit,floor+p.radius-p.y);
 return Math.min(limit,Math.max(0,deficit))*Math.min(1,weight);
}
