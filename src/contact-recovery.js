// src/contact-recovery.js
// Sample recovery from the recorded hit and action clock, not render history.
import {supportBoot} from "./strike-fall.js";
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const zero=()=>({x:0,y:0,z:0,roll:0,yaw:0,protect:0,brace:0});
export function recoveryStep(hit,age,side,lead,facing,duration=hit?.duration){
 if(!hit||!Number.isFinite(age)||!Number.isFinite(duration)||duration<=0||age<=0||age>=duration||
    !Number.isFinite(facing)||!Number.isFinite(hit.angle)||hit.mode==="fall")return zero();
 const support=supportBoot(hit.collapse,age,duration,side,facing);
 if(support)return support;
 const u=clamp(age/duration),strength=clamp(Number.isFinite(hit.impulse)?hit.impulse:.6,.25,1.6);
 const leg=hit.zone==="leg",body=hit.zone==="body";
 const struck=hit.side===-1?-1:1,catchSide=leg?struck:lead===-1?1:-1;
 const active=side===catchSide;
 const heavy=hit.mode==="reel"||hit.mode==="stagger";
 // A checked blow uses a short weight transfer; a reel has two separate plants.
 const delay=active?.05:heavy?.38:.24;
 const span=active?.43:heavy?.36:.42;
 const step=smooth((u-delay)/span),settle=smooth((u-.72)/.28);
 const excursion=step*(1-settle);
 const lift=Math.sin(Math.PI*step)*(1-settle);
 const size=(heavy?1:.54)*strength;
 const distance=(active?(leg?.105:body?.19:.155):heavy?.09:.045)*size*excursion;
 const cross=side*(leg?.045:body?.023:.032)*size*excursion;
 // Away from the strike, plus outward stance correction. Both endpoints
 // return to the authored support pose, so a new action can take ownership.
 const x=Math.sin(hit.angle)*distance+Math.cos(facing)*cross;
 const z=Math.cos(hit.angle)*distance-Math.sin(facing)*cross;
 const y=(active?(leg?.13:.073):.043)*size*lift;
 const brace=smooth((u-.04)/.26)*(1-smooth((u-.54)/.46))*clamp(strength,.3,1.25);
 const protect=smooth((u-.17)/.31)*(1-smooth((u-.71)/.29))*clamp(strength,.3,1.25);
 return {x,y,z,roll:(active?.22:.09)*lift*size,yaw:side*.12*excursion*size,protect,brace};
}
export function protectiveTarget(hit,side,weight){
 if(!hit||!["head","body","leg"].includes(hit.zone)||!Number.isFinite(weight)||weight<=0)return null;
 const near=side===(hit.side===-1?-1:1),head=hit.zone==="head";
 // Keep both hands on their own sides; the nearer hand covers the struck
 // region, the other hand remains available to protect the head.
 const high=head||!near;
 return {bone:high?"head":"chest",x:side*(high?.17:.205),y:high?-.13:hit.zone==="leg"?-.29:-.19,
  z:high?.22:.20,weight:clamp(weight*(near?.66:.32),0,.76)};
}
