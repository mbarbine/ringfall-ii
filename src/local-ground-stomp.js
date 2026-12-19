// src/local-ground-stomp.js
// Only the explicit local Open Rules stepper may opt into this move.
export const standingStomp=Object.freeze({name:"Standing body stomp",cost:14,contact:24,end:49,damage:12,reach:.68});
export function localStompChoice(m,f,p,input,opt,enabled){
 if(!enabled||m.version!==39||m.phase!=="live"||m.result||!p||!opt?.body||
    f.mode!=="ready"||p.mode!=="down"||f.outside!==p.outside||
    input.act!=="slam"||input.guard||input.run||input.neutral||f.stamina<standingStomp.cost)return;
 const d=Math.hypot(f.x-opt.body.x,f.z-opt.body.z);
 if(Number.isFinite(d)&&d>=.40&&d<=1.55)return "standing_stomp";
}
const smooth=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)};
export function stompPose(t,contact=standingStomp.contact,end=standingStomp.end){
 if(!Number.isFinite(t)||!Number.isFinite(contact)||!Number.isFinite(end)||contact<16||end<contact+12)
   return {lift:0,reach:0,load:0,fit:0};
 const chamber=smooth((t-6)/(contact-12));
 const drive=smooth((t-contact+6)/6);
 const recover=smooth((t-contact-2)/(end-contact-7));
 const load=chamber*(1-recover);
 return {lift:(.50*chamber-.34*drive)*(1-recover),
   reach:drive*(1-recover),load,fit:smooth((t-contact+4)/4)*(1-smooth((t-contact)/5))};
}
