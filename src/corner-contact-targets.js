// src/corner-contact-targets.js
import {cornerClimb} from './paired-motion.js';
const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
const window=(age,a,b,c,d)=>smooth((age-a)/(b-a))*(1-smooth((age-c)/(d-c)));
// Match arena-dress.js and arena.js: the two cable spans meet at each post.
// Keep the target assignment fixed in corner space, even as the rival moves.
export function cornerContactTargets(venue,f,lead){
 if(!venue?.ring||f.mode!=='perched'||f.outside||f.eliminated||
    ![venue.x,venue.z,f.x,f.z,f.age].every(Number.isFinite)||
    venue.x<=0||venue.z<=0||Math.abs(Math.abs(f.x)-venue.x)>.85||Math.abs(Math.abs(f.z)-venue.z)>.85)return [];
 const sx=Math.sign(f.x)||1,sz=Math.sign(f.z)||1;
 const age=Math.max(0,Math.min(20,f.age)),pose=cornerClimb(age,lead);
 const anchor=(side,inset,y)=>side===sx*sz?{x:sx*(venue.x-inset),y,z:sz*venue.z}:{x:sx*venue.x,y,z:sz*(venue.z-inset)};
 return [-1,1].map(side=>{
  const leading=side===lead;
  const handWeight=pose.reach*(leading?1:smooth((age-2)/4));
  // Each rung has its own plant and release window. Zero weight at the
  // change of rung prevents a planted boot teleporting between cables.
  const low=leading?window(age,2,5,7,10):window(age,4,7,9,12);
  const middle=leading?window(age,10,12,14,16):window(age,12,14,15,17);
  const top=smooth((age-(leading?16:17))/(leading?4:3));
  const [height,weight]=low>0?[.48,low]:middle>0?[.90,middle]:[1.33,top];
  return {side,hand:{...anchor(side,.76,1.33),weight:handWeight},
    foot:{...anchor(side,.53,height+.024),weight}};
 });
}
// Fade the fit before the reach limit or a large discontinuity. Never
// stretch a chain or pull its body toward a remote support target.
export function cornerFitWeight(weight,reach,distance,tipGap){
 if(![weight,reach,distance,tipGap].every(Number.isFinite)||reach<=0||weight<=0||distance<0||tipGap<0)return 0;
 return Math.min(1,weight)*(1-smooth((distance/reach-.88)/.17))*(1-smooth((tipGap-.35)/.55));
}
