// src/release-weight.js
// A preparatory dip, a driving shoulder and the follow-through after the
// receiver lands. No translation of the planted feet or the contact target.
import {throwStage} from './performance.js';
const smooth=t=>{const v=Math.min(1,Math.max(0,t));return v*v*(3-2*v)};
const pulse=(t,a,b,c)=>smooth((t-a)/(b-a))*(1-smooth((t-b)/(c-b)));
export function releaseWeight(f,m){
 if(f.eliminated||f.guard||f.rack||f.releaseMove?.escape||f.outside||f.wire)return;
 if(f.mode==='throw' && f.action!=='powerbomb' && f.duration>0){
   const u=throwStage(f);
   const gather=pulse(u,0,.13,.34),drive=pulse(u,.5,.77,1);
   const arch=/suplex|german|bridge/.test(f.action);
   const turn=/whirl|spin|toss|cutter/.test(f.action);
   const side=f.dragSide===-1?-1:1;
   return {pitch:.108*gather+(arch?-.084:.075)*drive,yaw:side*(turn ? .135 : .038)*drive,
     brace:-.105*gather-.064*drive,roll:side*(turn ? .066 : .025)*drive};
 }
 if(f.mode!=='ready'||f.speed>.55||f.launch||f.salute||f.reaction&&m.tick-f.reaction.t<12)return;
 const event=m.events.findLast(e=>e.type==='throw'&&e.attacker===f.slot&&e.outcome==='hit'&&
   e.move!=='powerbomb'&&e.t>=f.actionStartedAt-1&&e.t<=m.tick&&m.tick-e.t<20);
 if(!event)return;
 const t=m.tick-event.t,force=Math.min(1.35,Math.max(.35,event.landingForce??event.impulse??.8));
 const settle=force*(pulse(t,0,4,13)-.22*pulse(t,9,14,20));
 const side=event.side===-1?-1:1;
 return {pitch:.145*settle,yaw:-side*.075*settle,brace:-.12*settle,roll:side*.042*settle};
}
export function sellRelease(actor,f,m){
 const beat=releaseWeight(f,m);
 if(!beat)return;
 const {abdomen,chest,head}=actor.bones;
 abdomen?.rotateX(beat.pitch*.36);
 chest?.rotateX(beat.pitch*.64);
 chest?.rotateY(beat.yaw);
 chest?.rotateZ(beat.roll);
 head?.rotateX(beat.brace);
 actor.root.updateMatrixWorld(true);
}
