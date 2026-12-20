// src/paired-motion.js
// Explicit pose curves on the recorded action clock, not a motion-capture catalog.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
// Authored procedural key poses: reach, lead plant, transfer, trail plant, balance.
// Columns: tick, height, pitch, roll, forward, reach, lead knee, trail knee, arm spread.
const climbKeys=[
 [0,0,.10,0,0,0,0,0,0],
 [4,.09,.31,.08,-.06,.92,.44,.05,.12],
 [8,.44,.37,.12,-.09,1,.98,.25,.24],
 [12,.79,.25,.07,-.05,.72,.94,.76,.36],
 [16,1.04,.16,-.03,.03,.30,.91,.98,.61],
 [20,1.12,.10,0,0,0,1,1,.72]
];
// Monotone cubic ascent: intermediate support transfers keep moving,
// while the first and final keys retain zero vertical velocity.
const climbHeightSlopes=climbKeys.map((key,i)=>{
 if(i===0||i===climbKeys.length-1)return 0;
 const a=climbKeys[i-1],b=climbKeys[i+1];
 const left=(key[1]-a[1])/(key[0]-a[0]),right=(b[1]-key[1])/(b[0]-key[0]);
 return left*right>0?2*left*right/(left+right):0;
});
export function cornerClimb(age,side=1){
 const tick=clamp(Number.isFinite(age)?age:0,0,20);
 let i=1;while(i<climbKeys.length-1&&tick>climbKeys[i][0])i++;
 const a=climbKeys[i-1],b=climbKeys[i],span=b[0]-a[0],t=(tick-a[0])/span,u=smooth(t);
 const values=a.slice(1).map((v,j)=>v+(b[j+1]-v)*u);
 const [,pitch,roll,forward,reach,leadKnee,trailKnee,spread]=values;
 const height=clamp((1-u)*a[1]+u*b[1]+span*t*(1-t)*
   ((1-t)*climbHeightSlopes[i-1]-t*climbHeightSlopes[i]),a[1],b[1]);
 return {height,pitch,roll:(side===-1?-1:1)*roll,forward,reach,leadKnee,trailKnee,spread};
}
// One bounded projection of the receiver toward the carrier's reachable support
// spheres. The most overstretched hand receives more weight than a small error.
export function supportAdjustment(contacts,weight,remaining){
 let residual=0,total=0,x=0,y=0,z=0;
 for(const c of contacts){
  if(![c.x,c.y,c.z,c.reach].every(Number.isFinite)||c.reach<=0)continue;
  const d=Math.hypot(c.x,c.y,c.z),excess=Math.max(0,d-c.reach);
  residual=Math.max(residual,excess);
  if(excess<=1e-8||d<=1e-8)continue;
  const priority=excess+.025;
  x-=c.x/d*excess*priority;y-=c.y/d*excess*priority;z-=c.z/d*excess*priority;total+=priority;
 }
 if(!total||!Number.isFinite(weight)||!Number.isFinite(remaining)||remaining<=0)return {x:0,y:0,z:0,residual};
 const gain=clamp(weight)/total;
 x*=gain;y*=gain;z*=gain;
 const length=Math.hypot(x,y,z),limit=Math.min(.14,Math.max(0,remaining));
 const scale=length>limit?limit/length:1;
 return {x:x*scale,y:y*scale,z:z*scale,residual};
}

// The authority records clamp((climbAge+3)/20,.18,1), not metres.
// Decode only its unambiguous interior; a saturated lift denotes a full perch.
export function cornerTakeoffHeight(lift=1){
 if(!Number.isFinite(lift))return 1.12;
 if(lift<=.18)return 0;
 if(lift>=1)return 1.12;
 return cornerClimb(lift*20-3).height;
}
