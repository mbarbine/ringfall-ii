// src/strike-base.js
import {strideDrive} from "./strike-delivery.js";
import {strikes} from "./spotbook.js";
import { turningKick, runningLine, risingKnee, flyingPunch, runPose, turnPose } from "./drive-pose.js";
import { Vector3 } from "three";
import { smooth } from "./motion.js";
import { kickLane } from "./footwork.js";
import { kickRecovery } from "./kick-performance.js";
import { contactZone } from "./impact.js";

const pivotPoint=new Vector3();
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));

// Which attacks have a planned footfall, including a return from flight.
export function groundedStrike(move) {
  if (!move || !["quick","heavy"].includes(move.category)) return false;
  if (strikes[move.id])return true;
  if (turningKick(move.id) || runningLine(move.id) || risingKnee(move.id) || flyingPunch(move.id) || move.id==="spear") return true;
  return !/jump|knee|wizard|aerial|tornado|bicycle|fly|scissor|overhead|enzuigiri|dropkick|capoeira|rolling|dragon|scorpion|spin|heel_hook|hook_kick|spear|stiff_arm|rebound|headbutt/.test(move.id);
}

// The simulation already advances the root by the attacker's step. Rotate
// about the fitted pelvis, not the floor, then add only the weight transfer
// relative to that step. Otherwise a small pitch moves the whole skeleton.
export function strikeBase(actor,f,move,side,kick,range,height,rhythm) {
  const {pivot,hipBind,motion:style}=actor;
  const id=move.id, zone=contactZone(id);
  const wind=move.anticipationDuration;
  const phase=f.age/(60*wind), out=f.age/60-wind;
  const plant=smooth(phase/.62);
  const settle=1-smooth((out-.026)/(kick?.286:.216));
  const send=smooth((phase-.23)/.77)*settle;
  const load=Math.sin(Math.PI*smooth(phase/.89));
  const recover=Math.sin(Math.PI*smooth(out/(kick?.30:.235)));
  const hook=id.includes("hook")||id.endsWith("slap");
  const rising=id.endsWith("uppercut")||id==="shovel_hook";
  const low=id==="low_punch"||id==="shovel_hook";
  const fast=id==="jab"||id==="high_punch";
  const high=zone==="head";
  const cut=zone==="leg";
  const lane=kick ? kickLane(id) : null;
  const wide=lane==="round" || lane==="wheel" || lane==="drop";
  // The defender's post-hit travel is not a second invitation to advance.
  const mark=actor.impactMark;
  if (f.hit && mark?.action===id && mark.target===f.target &&
      Math.abs(actor.transition.tick-f.age-mark.start)<.5) range=mark.range;
  if (actor.turning || actor.runningStrike) {
    // Estimate the gap at touchdown. Reaching for the current gap while
    // the last stride is still in flight doubles the forward motion.
    if (actor.runningStrike && phase<1)
      range-=(f.stepIn?.travel??0)*(1-smooth(f.age/Math.ceil(60*wind)));
    const pose=actor.turning ? turnPose(id,side,phase,out,range,actor.rules) :
      runPose(id,side,phase,out,range,height,f.hit,actor.rules);
    pivot.rotation.x+=pose.pitch;
    pivot.rotation.z+=pose.roll;
    pivot.rotation.y+=pose.yaw;
    pivotPoint.copy(hipBind).applyQuaternion(pivot.quaternion);
    pivot.position.x+=hipBind.x-pivotPoint.x+pose.across;
    pivot.position.y+=hipBind.y-pivotPoint.y+pose.lift;
    pivot.position.z+=hipBind.z-pivotPoint.z+pose.forward+
      clamp(hipBind.y*Math.sin(style.lean*.52),-.052,.106);
    actor.supportYaw=pose.supportYaw;
    actor.flight=pose.flight??0;
    return pose;
  }
  const tight=smooth((1.017-range)/.30);
  const lean=style.lean*.52;
  const transfer=plant*settle;
  const travel=f.stepIn?.travel??0;
  let forward=0,lift=0,across=0,pitch=0,roll=0,turn=0;
  if(kick) {
    // Keep the trunk above the support leg during the chamber. The free
    // hip turns into the extension while the shoulders counterbalance it.
    const leanBack=high?.38:cut?.17:.248;
    pitch=-leanBack*send-.072*load;
    roll=side*((high?.255:cut?.10:.155)*send+.055*load);
    across=-side*((high?.115:.083)*transfer+.03*load);
    // Make room for a folded knee in the pocket, especially after a parry.
    const reach=high ? clamp(range-.938,-.205,.17) : clamp(range-.75,0,.105);
    forward=reach*send-.034*load;
    lift=(high?.086:cut?-.027:.026)*send-.037*load;
    turn=side*((wide?.32:.122)*load-(wide?.74:cut?.42:.32)*send-.075*recover);
    if(id==="inside_reap_kick" || id==="inside_shin_kick")turn+=side*(.28*send-.23*load);
    if(id==="switch_low_kick")turn+=side*(.44*send-.38*load);
    if(lane==="drop")lift+=.069*load;
    if(lane==="reap") {
      lift-=.071*send;
      turn+=side*(.24*load-.19*send);
    }
    if(id==="pendulum_high_kick")across+=side*.078*load;
    actor.supportYaw=-side*(wide?.86:lane==="drive"?.7:cut?.43:.55)*send;
    // Let the planted trunk follow the refolding boot, not the rival.
    if(actor.rules>=39 && !f.flight && !f.airFrom && !/knee|wizard/.test(id)) {
      const recovery=kickRecovery(lane,zone,f.age,f.duration,wind,side,.9);
      pitch+=recovery.pitch;
      roll+=recovery.roll*.45;
    }
  } else {
    const stretch=smooth((range-.82)/.4);
    const windBack=fast?.018:rising?.067:hook?.056:.032;
    const reach=clamp((range-.73)*.48,.012,hook?.15:rising?.115:.156);
    forward=(reach-.088*tight)*send-windBack*load;
    across=side*((hook?.055:rising?.049:.017)*load-(hook?.056:.022)*send);
    pitch=(rising?.06:.008)*load+((low?.132:rising?-.062:fast?.04:.061)+.046*stretch)*send;
    pitch-=.114*tight*send;
    if(actor.rules>=39 && (id==="jab" || id==="low_punch" || id==="high_punch" || id==="heavy")){
      // At boxing distance the advancing root already supplies the step.
      // Keep the shoulder over the base so the fist, not the chest, covers
      // the last part of the gap. Long lunges keep their full transfer.
      const pocket=smooth((1.18-range)/.21)*send;
      const room=id==="high_punch"?.032:id==="heavy"?.092:.122;
      forward-=room*pocket;
      pitch-=room*.39*pocket;
    }
    lift=-(rising?.116:low?.10:fast?.014:.044)*load+
      (low?-.12:rising?.052:.015)*send+clamp(height*.2,-.08,.044)*send;
    roll=side*((rising?.13:hook?.09:.027)*load-(rising?.08:hook?.11:.035)*send);
    turn=side*((fast?.044:hook?.22:.15)*load-
      (hook?.48:fast?.22:rising?.36:.31)*send-.068*recover);
  }
  // Shift the pelvis on the wind-up, turn the shoulder after the hand,
  // and unwind into the return. The contact solver still owns reach.
  const profile=strikes[id];
  if(profile?.since>=25) {
    const coil=side*profile.coil;
    if(profile.entry) {
      const prep=Math.sin(Math.PI*smooth(phase/.67));
      const cross=Math.sin(2*Math.PI*smooth(phase));
      // The knee or shoulder precedes the trunk. Keep the planted boot
      // under the centre of mass through the release.
      pitch-=.07*load;
      if(profile.entry==="flick") {
        turn-=side*.155*prep;
        forward+=.034*prep;
        roll+=side*.075*recover;
      }
      if(profile.entry==="skim") {
        lift-=.054*prep;
        across+=side*.067*prep;
        roll+=side*(.12*cross-.085*recover);
      }
      if(profile.entry==="skip") {
        lift+=.035*prep-.036*recover;
        turn+=side*(.16*prep-.14*recover);
        across-=side*.041*cross;
      }
      if(profile.entry==="stutter") {
        turn+=side*.139*cross;
        pitch-=.053*prep;
        forward+=.038*cross;
      }
      if(profile.entry==="roll") {
        across+=side*.073*prep;
        lift-=.085*prep;
        roll+=side*(.14*cross-.065*recover);
      }
      if(profile.entry==="stamp") {
        lift+=.046*prep-.054*load;
        turn+=side*(.24*prep-.12*recover);
        forward-=.044*prep;
      }
      if(profile.entry==="feint") {
        turn+=side*.19*cross;
        across-=side*.055*load;
        pitch-=.052*prep;
      }
      if(profile.entry==="check"){turn-=side*.24*prep;forward+=.042*prep;}
      if(profile.entry==="draw"){across-=side*.064*prep;turn-=.21*side*cross;}
      if(profile.entry==="dip"){lift-=.072*prep;pitch+=.08*prep;roll+=.13*side*load;}
      if(profile.entry==="switch"){across+=side*.054*cross;turn+=side*.26*cross;}
      if(profile.entry==="sail"){roll-=side*.18*load;turn+=side*.33*load;}
      if(profile.entry==="rise") {
        lift+=.10*send-.052*prep;
        pitch-=.13*send;
        turn+=side*(.22*prep-.18*send);
      }
      if(profile.entry==="chop") {
        lift+=.113*prep-.046*recover;
        pitch-=.27*prep-.08*send;
        roll+=side*.13*cross;
      }
      if(profile.entry==="wind") {
        turn+=side*(.51*prep-.32*send-.25*recover);
        roll+=side*.19*cross;
        across+=side*.091*prep;
      }
      if(profile.entry==="shovel") {
        lift-=.075*send;
        turn+=side*.33*cross;
        across-=side*.12*load;
      }
      if(profile.entry==="cut") {
        lift-=.119*send;
        roll+=side*.19*send;
        actor.supportYaw-=side*.42*send;
      }
      if(profile.entry==="hammer") {
        lift+=.091*prep-.085*recover;
        turn-=side*.37*send;
        roll-=side*(.17*prep-.21*send);
      }
      if(profile.entry==="drive") {
        across-=side*.071*load;
        turn-=side*.39*send;
        pitch-=.21*send;
        actor.supportYaw-=side*.32*send;
      }
    }
    turn+=coil*(load*.76-send*.33)-side*profile.follow*recover;
    lift+=profile.dip*(.58*load+.27*send);
    across+=side*profile.bow*.26*(load-.65*recover);
    roll-=coil*.22*load;
    pitch-=profile.arc*.17*send;
  }
  const stride=actor.rules>=39 && f.strikeKey && !actor.objectPose && strideDrive(f,Math.ceil(60*wind),kick);
  if(stride){
    forward+=stride.forward;
    lift-=stride.sink;
    turn-=side*stride.shoulder;
  }
  // A missed strike finishes around the stance instead of tipping forward.
  if(!f.hit)turn-=side*recover*(kick?.14:.115);
  pivot.rotation.x+=pitch;
  pivot.rotation.z+=roll;
  pivot.rotation.y+=turn;
  pivotPoint.copy(hipBind).applyQuaternion(pivot.quaternion);
  const stance=clamp(hipBind.y*Math.sin(lean),-.052,.106);
  pivot.position.x+=hipBind.x-pivotPoint.x+across;
  pivot.position.z+=hipBind.z-pivotPoint.z+stance+forward-
    Math.min(.085,travel*.26)*load;
  pivot.position.y+=hipBind.y-pivotPoint.y+lift;
  return {reach:Math.max(0,rhythm.reach),load,follow:recover,send,turn};
}

const stepTarget=new Vector3(),socket=new Vector3();
// Plan each boot from the same step-in distance used by the room. Land the
// front foot first. Hold its world mark even if the other player recoils.
export function strikeStep(actor,foot,f,wind,start) {
  const kick=!!actor.kickingSide;
  const front=kick || actor.motion.lead===foot.side;
  const travel=f.stepIn?.travel??0;
  const angle=f.stepIn?.angle??f.angle;
  const t=f.age/wind;
  const direct=actor.rules>=39 && f.strikeKey && !actor.turning && !actor.runningStrike &&
    !actor.objectPose && !f.stepIn?.drive && !f.flight && !f.airFrom;
  const carry=direct && f.attackEntry?.kind==='run'?clamp(f.attackEntry.forward,-1,1):0;
  const touchdown=actor.turning?.43:kick?.51:actor.runningStrike?.66:.60;
  const land=touchdown-(direct?(.055+.06*carry)*smooth(travel/.36):0);
  const u=front ? smooth(t/land) :
    actor.runningStrike ? smooth((t-.185)/.71) : smooth((t-.41)/.59);
  if(start)foot.takeoff.copy(foot.placed);
  if(start || u<1 || actor.lastGround.age<wind*(front?land:1)) {
    const ahead=travel*(1-smooth(t));
    stepTarget.copy(foot.ankle);
    if(actor.turning) stepTarget.x*=.35;
    // A wide lateral base blocks the rise on a short, forward strike.
    const width=actor.turning?.28:kick?.48:f.action==="headbutt"?.62:.92;
    stepTarget.x+=foot.side*actor.motion.width*width;
    if(f.action==="headbutt")stepTarget.z+=front?.20:.014;
    else stepTarget.z+=actor.turning?.033:kick?.105:front?.251:actor.runningStrike?.007:-.092;
    actor.root.localToWorld(stepTarget);
    stepTarget.x+=Math.sin(angle)*ahead;
    stepTarget.z+=Math.cos(angle)*ahead;
    const distance=stepTarget.distanceTo(foot.takeoff);
    foot.placed.lerpVectors(foot.takeoff,stepTarget,u);
    foot.placed.y+=Math.sin(Math.PI*u)*Math.min(distance*.14,direct && kick?.012:kick?.026:front?.047:.031);
    foot.anchor.copy(foot.placed);
  }
  if(actor.browRise && f.action==="headbutt"){
    // A shorter fighter extends onto the balls of the feet. Roll about
    // the forefoot, keeping the original ground mark through recovery.
    const rise=actor.browRise*smooth((t-.5)/.5)*(1-smooth((t-1)/.8));
    foot.roll=.35*rise;
    if(u===1)foot.placed.copy(foot.anchor);
    foot.placed.y+=.17*Math.sin(foot.roll)+foot.ankle.y*(Math.cos(foot.roll)-1);
  }
  if (actor.runningStrike && (kick || flyingPunch(f.action))) {
    foot.placed.copy(foot.anchor);
    const diving=f.action==="diving_forearm";
    foot.placed.y+=(diving?.40:.32)*actor.flight;
    const tuck=kick?.33:diving?(foot.side===actor.motion.lead?.52:.69):foot.side===actor.motion.lead?.18:.34;
    foot.placed.x-=Math.sin(angle)*tuck*actor.flight;
    foot.placed.z-=Math.cos(angle)*tuck*actor.flight;
  }
}

// The projected length of the weight-bearing leg bounds pelvis height.
// Recheck after contact IK, which may have asked for another few cm.
export function groundPelvis(actor) {
  let sink=0;
  for(const foot of actor.contacts) {
    if(foot.phase==null || !foot.leg) continue;
    const {upper,first,second}=foot.leg;
    upper.getWorldPosition(socket).sub(foot.placed);
    const extent=(first+second-.002)**2-socket.x**2-socket.z**2;
    sink=Math.max(sink,socket.y-Math.sqrt(Math.max(0,extent)));
  }
  if(sink>0) {
    // A runner can still have a trailing foot a full stride behind.
    // Loading that leg on frame zero used to drop the head by 20 cm.
    const start=actor.rules>=38 && actor.runningStrike ? smooth((actor.transition.age-3)/5) : 1;
    actor.pivot.position.y-=Math.min(sink,.046+.154*start);
    actor.pivot.updateWorldMatrix(true,true);
  }
}
