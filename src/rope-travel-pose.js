// src/rope-travel-pose.js
// Distinct deterministic entry/exit staging, independent of paint history.
export function ropeTravel(u,entering,side){
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 const window=(a,b,c,d)=>smooth((u-a)/(b-a))*(1-smooth((u-c)/(d-c)));
 const dive=entering?window(.07,.34,.55,.94):window(.06,.30,.57,.96);
 const brace=entering?window(0,.18,.45,.80):window(.02,.23,.57,.90);
 const step=entering?window(.48,.67,.82,1):window(.55,.72,.86,1);
 const lead=side===-1?-1:1;
 const gather=window(0,.15,.28,.48),transfer=window(.24,.48,.69,.91);
 const leadHand=window(0,.15,.43,.78);
 const trailHand=window(.10,.31,.62,.93);
 // Once the lead hand lets go, let it fold back while the trail arm
 // takes the brief load. A body glide is not a second hand plant.
 const leadRelease=window(.43,.64,.71,.91);
 const trailRelease=window(.62,.80,.88,1);
 const leadLeg=entering?window(.29,.49,.61,.84):window(.39,.56,.72,.92);
 const trailLeg=entering?window(.48,.66,.79,1):window(.51,.70,.85,1);
 return {pitch:(entering?1.39:1.44)*dive+.13*gather+.09*brace,
   roll:lead*(.17*dive-.13*step+.08*transfer),yaw:lead*(.075*brace+.16*transfer),
   y:(entering?.12:.09)*brace-.14*Math.sin(Math.PI*dive)+.055*step-.04*gather,
   z:-.60*dive+(entering?.07:-.05)*brace,reach:Math.max(brace,.7*gather),glide:dive,step,
   leadHand,trailHand,leadRelease,trailRelease,leadLeg,trailLeg};
}

export function ropeArmVector(rope,lead,upper,side,x,y,z) {
 const reach=lead?rope.leadHand:rope.trailHand;
 const release=lead?rope.leadRelease:rope.trailRelease;
 const brace=reach*.92;
 x+=(side*(lead?.28:.38)-x)*brace;
 y+=((upper?.12:.76)-y)*brace;
 z+=((upper?.95:.60)-z)*brace;
 // Fold the releasing wrist close to its own shoulder. The other hand
 // holds its original post until its separate timed release begins.
 const returnWeight=.72*release;
 x+=(side*(upper?.42:.21)-x)*returnWeight;
 y+=((upper?-.58:.54)-y)*returnWeight;
 z+=((upper?.35:.24)-z)*returnWeight;
 return [x,y,z];
}
