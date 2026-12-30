// Original two-person staging in metres. Independent of the private reference,
// its camera, landmarks, venue, and the baseline command tape.
export function showcaseTrack(){
  // t, base pelvis and chest, lifted pelvis and chest, left and right ankles
  const keys=[
    [0,[0,.89,-.22],[0,1.28,.02],[.19,1,.4],[.28,1.38,.28],[.4,.1,.56],[-.06,.1,.54]],
    [22,[0,.74,-.22],[0,1.07,.08],[.13,.98,.38],[.47,1.23,.27],[.2,.1,.58],[-.2,.16,.45]],
    [43,[0,1.01,-.2],[0,1.4,-.04],[0,1.46,.26],[.43,1.46,.22],[-.62,.85,.67],[-.86,1.16,.12]],
    [57,[0,1.05,-.18],[.01,1.45,-.08],[-.1,1.66,.23],[.29,1.48,.27],[-.88,2.05,.5],[-.81,1.8,-.07]],
    [72,[-.08,.98,-.2],[-.03,1.31,.05],[0,1.67,.46],[.18,1.26,.48],[-.44,2.54,.55],[.1,2.58,.19]],
    [81,[-.1,.91,-.23],[0,1.12,.09],[.06,1.3,.63],[.35,1,.77],[-.37,2.05,.86],[-.21,2.19,.37]],
    [95,[-.17,.78,-.21],[-.04,.95,.19],[.22,.25,.82],[.65,.24,.86],[-.63,.63,1.03],[-.54,.8,.48]],
    [104,[-.18,.85,-.2],[-.08,1.12,.15],[.21,.31,.82],[.63,.31,.86],[-.61,.49,1.08],[-.59,.63,.52]],
    [133,[-.17,1,-.2],[-.15,1.43,-.13],[.18,.23,.82],[.62,.25,.86],[-.75,.12,1.06],[-.75,.13,.57]]
  ];
  const pt=(x,y,z)=>({xyz:[x,y,z],basis:'authored'});
  const goal=(p,c,l,r,h,g)=>({pelvis:pt(...p),chest:pt(...c),leftFoot:pt(...l),rightFoot:pt(...r),
    leftShin:pt((l[0]+p[0])/2,(l[1]+p[1])/2+.08,l[2]+.25),
    rightShin:pt((r[0]+p[0])/2,(r[1]+p[1])/2+.08,r[2]-.21),leftHand:pt(...h),rightHand:pt(...g)});
  const blend=(a,b,u)=>a.map((x,i)=>x+(b[i]-x)*u);
  const samples=Array.from({length:134},(_,tick)=>{
    const k=keys.findIndex(r=>r[0]>=tick),a=keys[Math.max(0,k-1)],b=keys[k];
    const f=(tick-a[0])/(b[0]-a[0]||1),u=f*f*(3-2*f);
    const [p,c,q,d,l,r]=a.slice(1).map((v,i)=>blend(v,b[i+1],u));
    const release=Math.min(1,Math.max(0,(tick-80)/24));
    return {frame:Math.floor(tick/2),pts:tick/60,actors:[
      goal(p,c,[-.38,.09,-.02],[.31,.09,-.31],blend([q[0]-.17,q[1],q[2]+.09],[-.44,.86,.16],release),
        blend([d[0]+.08,d[1],d[2]],[.21,.89,.21],release)),
      goal(q,d,l,r,blend([d[0]-.16,d[1]-.39,d[2]+.2],[.56,.11,1.55],release),
        blend([d[0]+.2,d[1]-.28,d[2]-.26],[.71,.1,.19],release))]};
  });
  return {samples,marker:47.5,cut:Infinity,fps:60};
}
