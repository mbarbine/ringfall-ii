// src/local-ground-stomp.js
// Previous public helper names remain stable; catalog owns all move definitions.
import {groundStrikes} from "./ground-strikes.js";
import {groundMoves,groundChoice} from "./ground-move-catalog.js";
export const standingStomp=groundMoves.standing_stomp;
export function localStompChoice(m,f,p,input,opt,enabled){
 const id=groundChoice(m,f,p,input,opt,enabled);
 return id==="standing_stomp"?id:undefined;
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

export function groundPose(id,t,contact,end){
 const def=groundMoves[id]??groundStrikes[id];
 if(!def)return null;
 if(id==="standing_stomp")return {...stompPose(t,contact,end),kind:"stomp",height:1,pitch:.10,bank:0};
 if(!Number.isFinite(t)||!Number.isFinite(contact)||!Number.isFinite(end)||contact<16||end<contact+12)return null;
 const prepare=smooth((t-3)/(contact-9)),drive=smooth((t-contact+7)/7);
 const recover=smooth((t-contact-3)/(end-contact-7)),load=prepare*(1-recover);
 const fit=smooth((t-contact+4)/4)*(1-smooth((t-contact-2)/7));
 // A planted heel chambers on the outside. The two hand routes sink on
 // different beats, leaving time to uncurl and push back to standing.
 if(def.kind==="heel"){
   const press=drive*(1-recover);
   return {kind:def.kind,height:1-.07*load-.10*press,pitch:.1+.19*press,
     bank:.15*load,load,reach:press,lift:.58*load-.42*press,fit};
 }
 if(def.kind==="hammer"||def.kind==="double"){
   const both=def.kind==="double";
   const swing=smooth((t-contact+9)/9)*(1-smooth((t-contact-2)/12));
   const sink=smooth((t-2)/(contact-2))*(1-recover);
   return {kind:def.kind,height:1-(both?.47:.52)*sink,
     pitch:.10+(both?.32:.56)*sink+(both?.65:.39)*swing,
     bank:both?0:.12*load-.21*swing,load,reach:swing,fit,sink};
 }
 const air=Math.sin(Math.PI*prepare)*(1-drive);
 if(def.kind==="knee")return {kind:"knee",height:1+.18*air-.52*drive*(1-recover),
   pitch:.10+.36*load,bank:.16*load,lift:.44*air+.08*load,reach:drive*(1-recover),load,fit};
 if(def.kind==="seat")return {kind:"seat",height:1-.64*load,
   pitch:.10-.28*load,bank:-.12*load,lift:.14*load,reach:drive*(1-recover),load,fit};
 return {kind:"roll",height:1+.20*air-.55*drive*(1-recover),pitch:.10+.30*load,
   bank:-1.10*load,lift:.20*air,reach:drive*(1-recover),load,fit};
}
