// src/rope-travel-pose.js
// Distinct deterministic entry/exit staging, independent of paint history.
export function ropeTravel(u,entering,side){
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 const window=(a,b,c,d)=>smooth((u-a)/(b-a))*(1-smooth((u-c)/(d-c)));
 const dive=window(0,.33,.57,1),brace=entering?window(0,.22,.44,.76):window(.06,.29,.54,.87);
 const step=window(.54,.72,.83,1),lead=side===-1?-1:1;
 return {pitch:(entering?1.42:1.48)*dive+.10*brace,roll:lead*(.16*dive-.10*step),
   yaw:lead*.075*brace,y:(entering?.12:.09)*brace-.15*Math.sin(Math.PI*dive)+.035*step,
   z:-.62*dive+(entering?.07:-.05)*brace,reach:brace,glide:dive,step};
}
