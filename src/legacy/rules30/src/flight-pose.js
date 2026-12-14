// src/flight-pose.js
import {Vector3} from "three";
import {profiles} from "./breakaway.js";
import {smooth} from "./motion.js";

const hip=new Vector3(),before=new Vector3();
// Rotate about the pelvis. The ground origin remains meaningful while
// the torso folds, turns, and absorbs a landing.
function centre(actor,pitch,yaw,roll,height,reach=0) {
  const {pivot,hipBind}=actor;
  pivot.rotation.set(pitch,yaw,roll,"YXZ");
  pivot.position.copy(hipBind).sub(hip.copy(hipBind).applyQuaternion(pivot.quaternion));
  pivot.position.y+=height;
  pivot.position.z+=reach;
}
export function springPose(a,f,wind) {
  const t=smooth((f.age/(wind*60)-.04)/.84);
  if(!t || t>=1)return;
  const p=a.pivot;
  before.copy(a.hipBind).applyQuaternion(p.quaternion);
  if(f.spring.flip)p.rotateX(Math.PI*2*t);
  else p.rotateZ(f.spring.side*Math.PI*2*t);
  p.position.add(before.sub(hip.copy(a.hipBind).applyQuaternion(p.quaternion)));
  p.position.y+=.28*Math.sin(Math.PI*t);
}
export function flightPose(a,f) {
  const {wind,end,lift,sell,kick}=profiles[f.action];
  const {side,start,rise}=f.flight;
  const t=f.age/wind;
  const landing=smooth((f.age-wind)/(end-wind-6));
  const reach=smooth((t-.22)/.78)*(1-smooth((f.age-wind-1)/9));
  const load=Math.sin(Math.PI*smooth(t));
  const curl=Math.sin(Math.PI*smooth((f.age-wind-3)/(end-wind-3)));
  const turn=sell==="turn",low=sell==="trip",press=sell==="crash";
  const up=f.action==="spring_uppercut" || f.action==="backspin_sweep";
  const gather=up ? 1-smooth(t/.83) : 0;
  const drive=turn?.53:low?.38:kick?.27:.36;
  // Continue through the existing leap. A late downward punch must not
  // teleport a falling wrestler back to the apex.
  const peak=rise>17?Math.min(lift,start+.02):lift;
  const arc=start+(peak-start)*Math.sin(Math.min(1,t)*Math.PI*.5)-peak*landing;
  const height=arc-.14*curl-(low?.39*reach:0)-.47*gather;
  const pitch=(kick?-.26:press?.64:.22)*reach+.31*gather+.23*curl;
  const roll=side*((turn?.35:low?.40:.12)*reach-.11*load);
  centre(a,pitch,side*(drive*load-(turn?.88:drive)*reach),roll,height,
    (kick?.12:press?.05:.14)*reach);
  return {reach,side,kick,low,turn,press,load,curl,gather,
    tuck:Math.min(1,(arc+gather)*1.65+curl*.46), double:f.action==="runway_kick"};
}
export function airborneLimb(p,bone,side,limb) {
  const lead=p.side===side;
  const shot=(lead || p.double || p.press)?p.reach:0;
  const arm=bone==="UpperArm" || bone==="Forearm";
  const upper=bone==="UpperArm" || bone==="Thigh";
  const amount=Math.min(1,Math.max(shot,p.tuck,p.load,p.curl,p.gather,p.reach));
  let x,y,z;
  if(arm) {
    const punch=p.kick?0:shot;
    const balance=p.kick || !lead;
    x=side*(.25+(balance?.56*p.reach:0)+(p.turn?.41*p.load:0));
    y=upper?-.62+.5*punch:.74-.86*punch;
    z=.3+1.12*punch-(balance?.69*p.reach:.34*p.load);
    if(p.press){x=side*.72;y=-.09;z=.88;}
  } else {
    const kick=p.kick?shot:0;
    const knee=(lead?.68:1)*p.tuck;
    x=side*(.13+.24*p.curl+(p.turn?.44*p.load:0));
    y=upper?-1+.71*knee+.23*p.curl:-1+.46*knee;
    z=upper?.14+.84*knee+.31*p.curl:-.23-1.14*knee;
    y+=( (p.low?-.22:p.turn?.51:.04)-y)*kick;
    z+=(1.29-z)*kick;
    if(p.press){z-=.63*p.reach;y+=.35*p.reach;}
  }
  return limb.map((v,i)=>v+([x,y,z][i]-v)*amount);
}
