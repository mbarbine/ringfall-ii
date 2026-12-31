import {strikeApproach} from "./strike-approach.js";
import {fitForearm} from "./forearm-roll.js";
import {correctKneeSide,fitKnee,freightHinge} from "./knee-hinge.js";
import {sparringHand} from "./sparring.js";
import {guardFoot} from "./combat-entry.js";
import {defensiveStep} from "./defensive-step.js";
import {weaveStep,weaveReturnSource,weaveReturnEligible} from "./weave-support.js";
import {pivotFootTarget} from "./pivot-support.js";
import {skidBoot} from "./kinetic-movement.js";
import {landingSupport} from "./landing-support.js";
// Contact targets and joint angles are render-only. Replays and online rooms own the match clock.
import {risingReleaseMove,risingUppercutRelease} from "./uppercut-release.js";
import {headbuttOffset} from "./headbutt-contact.js";
import {patches} from "./contact-patches.js";
import {checkedShinTarget} from "./checked-shin-target.js";
import {rearGermanWaist} from "./rear-german-waist.js";
import {guardHand} from "./guard-motion.js";
import {guideRaisedGuard,supportKickGuard,recoverGuardPole} from "./guard-pole.js";
import {posture,guardWrist} from "./fight-performance.js";
import {gripPoint,cupHand} from "./grip-fit.js";
import {jointReach,clearArmPole,segmentGap} from "./joint-constraints.js";
import {projectBend} from "./joint-bend.js";
import { rackSupport } from "./rack-pose.js";
import { bridgeShoulder, jungle } from "./hoist.js";
import { lowThrow } from "./chain.js";
import { fighters, moves, moveAt } from "./league.js";
import {bodyFlight} from "./flight-pose.js";
import { launches,flightProfile } from "./breakaway.js";
import {landingArc} from "./breakfall.js";
import {castShape} from "./fight-sense.js";
import { contactEnd, reachLimit, strikeWindow } from "./exchange.js";
import {visibleStrikeResult} from "./combat-presentation.js";
import { kickLane, traceKick, legLoad } from "./footwork.js";
import { kickChoreography } from "./kick-choreography.js";
import { rememberSolvedLeg,runningSupport,skiddingSupport } from "./strike-handoff.js";
import { seedSupportFoot } from "./support-handoff.js";
import {cornerDismountPlant} from "./corner-dismount.js";
import { athleticStep, ordinaryGait, regionalLegLoad } from "./athletic-motion.js";
import {recoveryStep,protectiveTarget} from "./contact-recovery.js";
import {supportBoot} from "./strike-fall.js";
import { flyingPunch, risingKnee } from "./drive-pose.js";
import { strikeStep, groundPelvis } from "./strike-base.js";
import { standingDetail, balanceHand, foldHeel, chamberHeight, guideKnee } from "./standing-strike-detail.js";
import { freeSwing } from "./swing.js";
import { strikeEnvelope } from "./rhythm.js";
import { contactZone } from "./impact.js";
import { choreography } from "./movebook.js";
import { throwStage, shoulderRelease } from "./performance.js";
import { throws } from "./spotbook.js";
import { Euler, Quaternion, Ray, Vector3 } from "three";

const hip = new Vector3(),
  joint = new Vector3(),
  end = new Vector3();
const direction = new Vector3(),
  bend = new Vector3(),
  knee = new Vector3();
const before = new Vector3(),
  after = new Vector3(),
  rotation = new Quaternion();
const inverse = new Quaternion(),
  world = new Quaternion();
const UP = new Vector3(0, 1, 0);
const boundedTip = new Vector3();
const floorNormal=new Vector3(),floorTangent=new Vector3();
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

export function aimAt(bone, child, position) {
  bone.getWorldPosition(joint);
  before.copy(child.getWorldPosition(end)).sub(joint).normalize();
  after.copy(position).sub(joint).normalize();
  rotation.setFromUnitVectors(before, after);
  bone.getWorldQuaternion(world).premultiply(rotation);
  bone.quaternion
    .copy(bone.parent.getWorldQuaternion(inverse).invert())
    .multiply(world);
  bone.updateWorldMatrix(false, false);
}

// A two-segment triangle puts the hand or ankle at its target without stretching the mesh.
export function solveChain(chain, target, pole, surface=null, recoveringGuard=false) {
  const { upper, lower, tip, first, second } = chain;
  upper.getWorldPosition(hip);
  direction.subVectors(target, hip);
  const reach = clamp(
    jointReach(chain,direction.length()),
    Math.abs(first - second) + 0.0001,
    first + second - 0.0001,
  );
  if (direction.lengthSq() < 1e-8) return;
  direction.normalize();
  if(surface && hip.y+direction.y*reach<surface.tip) {
    // A minimum-flex limit can lengthen a short target. Keep that bounded
    // endpoint on the floor sphere instead of extending it through the mat.
    const vertical=clamp((surface.tip-hip.y)/reach,-1,1);
    const horizontal=Math.hypot(direction.x,direction.z);
    const radius=Math.sqrt(Math.max(0,1-vertical*vertical));
    if(horizontal>1e-8) {
      direction.x*=radius/horizontal;direction.z*=radius/horizontal;
    } else {direction.x=radius;direction.z=0;}
    direction.y=vertical;
  }
  bend.copy(pole).addScaledVector(direction, -pole.dot(direction));
  if (bend.lengthSq() < 1e-6)
    bend.crossVectors(
      direction,
      Math.abs(direction.y) < 0.9 ? UP : before.set(1, 0, 0),
    );
  bend.normalize();
  const along = (first * first - second * second + reach * reach) / (2 * reach);
  const height=Math.sqrt(Math.max(0,first*first-along*along));
  clearArmPole(chain,hip,direction,bend,reach,along,height,recoveringGuard);
  if(surface && height>1e-8 && hip.y+direction.y*along+bend.y*height<surface.bend) {
    // Choose the nearest free knee swivel that clears the floor, retaining
    // both segment lengths, the ankle target and the allowed joint flexion.
    floorNormal.copy(UP).addScaledVector(direction,-direction.y);
    const vertical=floorNormal.length();
    if(vertical>1e-8) {
      floorNormal.multiplyScalar(1/vertical);
      floorTangent.crossVectors(direction,floorNormal).normalize();
      const cosine=clamp((surface.bend-hip.y-direction.y*along)/(height*vertical),-1,1);
      const sign=bend.dot(floorTangent)<0?-1:1;
      bend.copy(floorNormal).multiplyScalar(cosine)
        .addScaledVector(floorTangent,sign*Math.sqrt(Math.max(0,1-cosine*cosine)));
    }
  }
  boundedTip.copy(hip).addScaledVector(direction,reach);
  knee
    .copy(hip)
    .addScaledVector(direction, along)
    .addScaledVector(
      bend,
      height,
    );
  aimAt(upper, lower, knee);
  aimAt(lower, tip, chain.limits?boundedTip:target);
}

function bindChain(bones, side, names) {
  const [upper, lower, tip] = names.map((name) => bones[side + name]);
  if (!upper || !lower || !tip) return null;
  upper.getWorldPosition(hip);
  lower.getWorldPosition(joint);
  tip.getWorldPosition(end);
  return {
    upper,
    lower,
    tip,
    socket: hip.clone(),
    first: hip.distanceTo(joint),
    second: joint.distanceTo(end),
  };
}

export function bindContacts(bones) {
  return ["left", "right"].map((side, i) => {
    const leg = bindChain(bones, side, ["Thigh", "Shin", "Foot"]);
    const arm = bindChain(bones, side, ["UpperArm", "Forearm", "Hand"]);
    const ankle = leg?.tip.getWorldPosition(new Vector3()) ?? new Vector3();
    return {
      side: i ? 1 : -1,
      leg,
      arm,
      ankle,
      footRest: leg?.tip.getWorldQuaternion(new Quaternion()),
      anchor: new Vector3(),
      takeoff: new Vector3(),
      placed: new Vector3(),
      heading: new Vector3(),
      phase: null,
    };
  });
}

const sole=new Quaternion(),acrossAxis=new Vector3(1,0,0);
const pitchBoot=new Quaternion();
const kneeSurface={tip:0,bend:0};
const bootLocal=new Quaternion();
export function plantBoot(foot, turn, roll=0, surface=null, orientationWeight=1) {
  if (foot.yaw) turn=sole.setFromAxisAngle(UP,foot.yaw).premultiply(turn);
  pole.set(.09*foot.side,0,1).applyQuaternion(turn);
  solveChain(foot.leg,foot.placed,pole,surface);
  if(roll)turn=pitchBoot.setFromAxisAngle(acrossAxis,roll).premultiply(turn);
  bootLocal.copy(foot.leg.lower.getWorldQuaternion(inverse).invert()).multiply(turn).multiply(foot.footRest);
  if(orientationWeight<1)foot.leg.tip.quaternion.slerp(bootLocal,orientationWeight);
  else foot.leg.tip.quaternion.copy(bootLocal);
}

const ideal = new Vector3(),
  goal = new Vector3(),
  pole = new Vector3(),
  rootQ = new Quaternion();
export function plantFeet(actor, f, tick) {
  const style = actor.motion;
  const strideLength = style?.strideLength ?? 0.86;
  const stance=style?.duty??.53;
  const continuousGait=Number.isFinite(f.gaitPhase);
  const circling=actor.rules>=23 && !f.rear && (f.mode==="grip" || f.mode==="held");
  const bracing=actor.guardRead?.load>0 && f.guardStep && f.speed<.75;
  const moving = !bracing && f.speed > 0.1 && (circling || ["ready", "carrier", "whipped"].includes(f.mode));
  const backstep=actor.rules>=39?defensiveStep(f,style.lead,style.lead):null;
  const weave=actor.rules>=39?weaveStep(f,tick,style.lead):null;
  const guardMove=actor.rules>=39?guardFoot(f,tick,style.lead):null;
  const grounded =
    [
      "ready",
      "grip",
      "held",
      "throw",
      "attack",
      "stun",
      "taunt",
      "carrier","lock","trapped","whipped","snare",
    ].includes(f.mode) || actor.rules>=39 && f.mode==="pickup" || !!backstep || !!weave;
  const groundedNow=grounded && (!f.flight || f.age>=f.duration-5) && moveAt(f.action,actor.rules)?.category !== "aerial";
  const old = actor.lastGround;
  const discontinuity =
    !old ||
    tick < old.tick ||
    tick - old.tick > 12 ||
    Math.hypot(f.x - old.x, f.z - old.z) > 0.75 ||
    old.outside !== f.outside ||
    old.grounded !== groundedNow;
  // Save the solved grip once, before followThrough replaces its tip samples.
  // A standing signature changes from attack to throw on contact.
  // Keep its last solved stance just as we do after a conventional tie.
  const signature=f.mode==="throw" && f.action?.startsWith("signature_");
  const lifting=actor.rules>=39 && (f.mode==="carrier" || signature || f.mode==="throw" && !f.rear && !lowThrow(f.action));
  if(!lifting || discontinuity || old.target!==f.target || old.age>f.age ||
      old.actionInstance!==f.actionInstance)actor.liftOrigin=null;
  if(lifting && !discontinuity && old.mode!==f.mode && old.target===f.target &&
      (["grip","carrier"].includes(old.mode) || signature && old.mode==="attack" && old.action===f.action) &&
      tick-old.tick<=4 && actor.tipTick===old.tick && f.age<=4){
    actor.liftOrigin=actor.contacts.map(c=>({
      foot:c.leg?.tipPosition?.clone(),hand:c.arm?.tipPosition?.clone(),tieTurn:old.tie?c.yaw:0
    }));
  }
  const distance = old ? Math.hypot(f.x - old.x, f.z - old.z) : 0;
  if (distance > 0.001 && !discontinuity)
    actor.travel.set((f.x - old.x) / distance, 0, (f.z - old.z) / distance);
  // Restart on double support. Reusing an interrupted swing phase made a
  // resting boot skip straight to the end of its next step.
  if (moving && (!old?.moving || discontinuity) && !continuousGait) actor.stepOrigin = f.distance;
  const turn = actor.root.getWorldQuaternion(rootQ);
  const wind = actor.planted ? Math.ceil(60 * moveAt(f.action,actor.rules).anticipationDuration) : 1;
  const newStep = actor.planted && (discontinuity || f.action !== old.action || f.age < old.age ||
    (actor.rules>=39 && f.actionInstance!==old.actionInstance));
  let sink = 0;
  const collapse=actor.rules>=39 && f.mode==="stun" && !f.wire && !f.guard ? f.reaction?.strikeFall : null;
  const collapseAge=collapse?tick-f.reaction.t:0;
  // Preserve the outgoing leg of an interrupted kick. Solve from a fixed
  // takeoff so re-rendering the same tick cannot walk the boot forward.
  const catchStep=actor.rules>=39 && f.mode==="stun" && !f.guard && !f.wire &&
    f.reaction && tick>=f.reaction.t && tick-f.reaction.t<6;
  // A running kick leaves the ground. Its last solved boots are still valid
  // when the counter lands on that same surface.
  if(!catchStep || !old || tick<old.tick || old.outside!==f.outside)actor.stunOrigin=null;
  if(catchStep && old?.mode==="attack" && (old.action==="stampede_kick" || actor.transition?.diveCounter) &&
    old.outside===f.outside && Math.hypot(f.x-old.x,f.z-old.z)<.75 &&
    tick>old.tick && tick-old.tick<=4){
    actor.stunOrigin={t:f.reaction.t,boots:actor.contacts.map(c=>c.leg?.tipPosition?.clone())};
  }
  const dismount=actor.rules>=39?actor.cornerDismount:null;
  for (const foot of actor.contacts) {
    if (!foot.leg) continue;
    foot.roll=0;
    foot.yaw = actor.planted && actor.kickingSide && foot.side !== actor.kickingSide ? actor.supportYaw : 0;
    if(actor.rules>=39){
      // The boot heading also sets the bend plane in plantBoot. Carry it
      // through the first loaded step so the knee cannot snap on entry.
      if(actor.tie)foot.yaw=(actor.tie.turn??0)*actor.tie.release*ease((f.age+1)/7);
      else if(actor.liftOrigin&&f.age<8){
        const from=actor.liftOrigin[actor.contacts.indexOf(foot)];
        foot.yaw+=(from?.tieTurn??0)*(1-ease(f.age/8));
      }
    }
    if (!groundedNow || (f.mode === "attack" && actor.kickingSide === foot.side)) {
      foot.phase = null;
      continue;
    }
    ideal.copy(foot.ankle);
    ideal.x += foot.side * (style?.width ?? 0);
    ideal.z += foot.side * (moving && !circling ? 0.025 : (style?.stagger ?? 0.105));
    actor.root.localToWorld(ideal);
    const phase = ((continuousGait?f.gaitPhase:(f.distance - (actor.stepOrigin ?? 0)) / strideLength) +
      (foot.side < 0 ? 0.03 : 0.53) + 1) % 1;
    if (discontinuity) foot.phase = null;
    const landing=actor.rules>=39?landingSupport(f,tick,foot.side,style.lead):null;
    const defense=weave?weaveStep(f,tick,foot.side):backstep?defensiveStep(f,foot.side,style.lead):guardMove?guardFoot(f,tick,foot.side):null;
    if (foot.phase === null || newStep&&(old?.runningSupport||old?.skidSupport||weaveReturnEligible(old,f))) {
      const carried=seedSupportFoot(foot,ideal,{rules:actor.rules,newStep,discontinuity,
        previous:old,next:f,tick,solvedTick:actor.tipTick});
      if(carried&&actor.qualification){
        if(old?.runningSupport)(actor.qualification.runningSupport??=[]).push({side:foot.side,origin:foot.placed.toArray()});
        if(old?.skidSupport)(actor.qualification.skidSupport??=[]).push({side:foot.side,origin:foot.placed.toArray()});
        if(weaveReturnEligible(old,f))(actor.qualification.weaveReturn??=[]).push({side:foot.side,origin:foot.placed.toArray()});
      }
    }
    if(dismount){
      const weight=cornerDismountPlant(dismount,tick,foot.side);
      if(!weight){foot.phase=null;continue;}
      foot.leg.tip.getWorldPosition(goal);
      foot.placed.lerpVectors(goal,ideal,weight);
      foot.placed.y=Math.max(ideal.y,foot.placed.y);
      foot.anchor.copy(foot.placed);foot.takeoff.copy(foot.placed);
    } else if(defense){
      foot.placed.copy(ideal);foot.placed.x+=defense.x;foot.placed.y+=defense.y;foot.placed.z+=defense.z;
      foot.roll=defense.roll;foot.yaw=defense.yaw;
      foot.anchor.copy(foot.placed);foot.takeoff.copy(foot.placed);
    } else if (f.mode === "throw" && lowThrow(f.action)) {
      const u = f.age / f.duration;
      const active = foot.side === f.dragSide;
      const drag = f.action === "arm_drag";
      const sweep = Math.sin(Math.PI * ease((u - .04) / .83));
      const step = ease((u - (active ? 0 : .34)) / .48);
      goal.copy(foot.ankle);
      goal.x += foot.side * (.10 + (drag ? .21 : .06) * sweep);
      goal.z += active ? (drag ? -.22 : .51) * sweep : -.26 * step;
      goal.y += (active ? .11 : .04) * sweep;
      actor.root.localToWorld(goal);
      foot.placed.lerpVectors(foot.anchor, goal, ease(u / .24));
    } else if (f.mode==="stun" && f.wire) {
      // Catch the recoil in two steps. The boot nearest the ropes plants first.
      if(foot.catchAt!==f.wire.t || discontinuity) {
        foot.catchAt=f.wire.t;
        foot.takeoff.copy(foot.placed);
      }
      const age=tick-f.wire.t,lead=foot.side===style.lead;
      const land=ease((age-(lead?3:0))/8);
      const push=ease((age-(lead?10:13))/9);
      ideal[f.wire.axis]-=f.wire.sign*((lead?.24:.10)+.097*push);
      foot.placed.lerpVectors(foot.takeoff,ideal,land);
      foot.placed.y+=.115*Math.sin(Math.PI*land)+.073*Math.sin(Math.PI*push);
      foot.anchor.copy(foot.placed);
    } else if(actor.rules>=39 && f.mode==="stun" && f.reaction && !f.guard &&
        tick>=f.reaction.t && tick-f.reaction.t<=f.duration){
      const step=(collapse && supportBoot(collapse,collapseAge,f.duration,foot.side,f.angle)) ??
        recoveryStep(f.reaction,tick-f.reaction.t,foot.side,style.lead,f.angle,f.duration);
      foot.placed.copy(ideal);foot.placed.x+=step.x;foot.placed.y+=step.y;foot.placed.z+=step.z;
      if(catchStep && actor.stunOrigin?.t===f.reaction.t){
        const from=actor.stunOrigin.boots[actor.contacts.indexOf(foot)];
        if(from)foot.placed.lerp(from,1-ease((tick-f.reaction.t)/6));
      }
      foot.anchor.copy(foot.placed);foot.takeoff.copy(foot.placed);
      foot.roll=step.roll;foot.yaw=step.yaw;
    } else if (actor.rules<39 && f.mode === "stun" && f.reaction && !f.guard &&
        tick >= f.reaction.t && tick - f.reaction.t <= 15) {
      // One foot catches the displaced centre of mass. Keep the other
      // planted until weight transfers back under the hips.
      const hit = f.reaction;
      if (foot.catchAt !== hit || discontinuity) {
        foot.catchAt = hit;
        foot.takeoff.copy(foot.placed);
      }
      const leg = hit.zone === "leg";
      const catchSide = leg ? hit.side : -style.lead;
      const u = ease((tick - hit.t - 1) / 9);
      if (foot.side === catchSide) {
        const force = Math.sqrt(hit.impulse ?? .6);
        ideal.z += Math.cos(hit.angle) * .16 * force;
        ideal.x += Math.sin(hit.angle) * .16 * force;
        foot.placed.lerpVectors(foot.takeoff, ideal, u);
        foot.placed.y += (leg ? .155 : .086) * Math.sin(Math.PI * u) * force;
      } else foot.placed.y += (ideal.y-foot.placed.y)*u;
      foot.anchor.copy(foot.placed);
    } else if(actor.rules>=39 && f.mode==="throw" &&
              (!f.rear || f.action==="german_suplex" && !f.rack)) {
      // Put the lead boot under the combined load before the arms extend.
      // A separate back post remains planted through the receiver's release.
      const u=throwStage(f),load=ease(u/.24),recover=ease((u-.73)/.27);
      const lead=foot.side===style.lead;
      goal.copy(foot.ankle);
      goal.x+=foot.side*(.065+.025*load);
      goal.z+=(lead?.25:-.17)*load*(1-.42*recover);
      goal.y+=(lead?.014:.008)*Math.sin(Math.PI*load);
      actor.root.localToWorld(goal);
      const from=actor.liftOrigin?.[actor.contacts.indexOf(foot)]?.foot;
      if(from){
        // Set the lead foot first, keeping the trailing boot under the load.
        const plant=ease((f.age-(lead?0:3))/7);
        goal.lerp(from,1-plant);
        goal.y+=.014*Math.sin(Math.PI*plant);
        // Return to the stance in two steps before the impact clock ends.
        const settle=ease((u-(lead?.84:.72))/(lead?.16:.19));
        // Anticipate the compact resting stance instead of snapping inward on impact.
        ideal.copy(foot.ankle);
        ideal.x+=foot.side*style.width*.45;
        ideal.z+=foot.side*style.stagger*.86;
        actor.root.localToWorld(ideal);
        goal.lerp(ideal,settle);
        goal.y+=.018*Math.sin(Math.PI*settle);
      }
      foot.placed.copy(goal);foot.anchor.copy(goal);
    } else if(f.mode==="carrier" && actor.liftOrigin && f.age<12 && !moving){
      const from=actor.liftOrigin[actor.contacts.indexOf(foot)].foot;
      const plant=ease((f.age-(foot.side===style.lead?0:4))/7);
      foot.placed.lerpVectors(from??ideal,ideal,plant);
      foot.placed.y+=.028*Math.sin(Math.PI*plant);
      foot.anchor.copy(foot.placed);
    } else if (actor.tie) {
      // Plant the front boot before drawing up the rear one. Walk back
      // out of an expired tie, with no change to the room coordinates.
      const lead=foot.side===style.lead;
      const u=actor.rules>=26?ease((f.age-(lead?0:4))/6):ease((f.age-(lead?0:6))/(lead?6:7));
      if(discontinuity || !old.tie || f.age<old.age || old.target!==f.target)
        foot.takeoff.copy(foot.placed);
      const {advance,release}=actor.tie;
      const stride=lead ? (actor.rules>=26?.047:.057)+advance : .69*advance;
      goal.set(0,0,stride*release).applyQuaternion(turn).add(ideal);
      if(circling && moving && f.age>13 && release===1) {
        // Short alternating steps around the shared centre, with one
        // support boot planted as the other catches up to its hip.
        const beat=(f.distance/.76+(lead?0:.5))%1;
        const swing=Math.max(0,(beat-.46)/.54);
        const easeBack=foot.placed.distanceTo(goal)>.20;
        if(swing || easeBack)foot.placed.lerp(goal,easeBack?.41:.26);
        foot.placed.y=goal.y+.057*Math.sin(Math.PI*swing);
      } else {
        const settle=circling && old?.moving && f.age>13 && u===1;
        if(settle)foot.placed.lerp(goal,.42);
        else foot.placed.lerpVectors(foot.takeoff,goal,u);
        foot.placed.y+=Math.min(.049,.22*stride)*Math.sin(Math.PI*u);
      }
      foot.anchor.copy(foot.placed);
    } else if (actor.planted) {
      strikeStep(actor,foot,f,wind,newStep);
    } else if (landing || actor.rules>=39&&actor.skidPose || moving && actor.rules>=39 && ordinaryGait(f,tick)) {
      // Sample the gait directly from authoritative distance, velocity and phase.
      // The support and swing targets do not depend on prior rendered frames.
      const step=moving&&ordinaryGait(f,tick)?athleticStep({phase,duty:stance,stride:strideLength,lift:style?.lift??.11,
        speed:f.speed,vx:f.vx??0,vz:f.vz??0,angle:f.angle,side:foot.side,
        legLoad:regionalLegLoad(f,foot.side,f.legHit?.side===foot.side?legLoad(f,tick):0)}):{x:0,y:0,z:0,roll:0,yaw:0};
      const gait=landing?.gait??1;
      const skid=actor.skidPose,walk=(1-(skid?.weight??0))*gait,boot=skid?skidBoot(skid,foot.side,style.lead):null;
      foot.placed.copy(ideal);foot.placed.x+=step.x*walk+(boot?.x??0)*gait+(landing?.x??0);foot.placed.y+=step.y*walk;foot.placed.z+=step.z*walk+(boot?.z??0)*gait+(landing?.z??0);
      const pivoting=!landing&&!skid&&!step.swing?pivotFootTarget(actor.pivotMotion,tick,foot.side,phase,stance,foot.placed):null;
      if(pivoting){
        foot.placed.set(pivoting.x,pivoting.y,pivoting.z);
        if(actor.qualification)(actor.qualification.pivotSupport??=[]).push({side:foot.side,weight:pivoting.weight,goal:foot.placed.toArray()});
      }
      foot.anchor.copy(foot.placed);foot.takeoff.copy(foot.placed);
      foot.roll=step.roll*walk;foot.yaw=step.yaw*walk;
      if(actor.qualification&&!landing&&!skid&&!actor.pivotMotion&&!f.guard&&moving&&step.swing===false&&f.speed>=1)
        (actor.qualification.gaitSupport??=[]).push({side:foot.side,phase,goal:foot.placed.toArray()});
      foot.heading.set(f.vx??0,0,f.vz??0).normalize();
    } else if (moving) {
      if (phase < stance) {
        // Sample the instant of touchdown even when the last frame was mid-swing.
        // The root has already moved phase * strideLength past that instant.
        if (old?.moving && foot.phase !== null && phase < foot.phase)
          foot.anchor.copy(ideal).addScaledVector(
            foot.heading,
            (stance * 0.5 - phase) * strideLength,
          );
        foot.placed.copy(foot.anchor);
      } else {
        if (!old?.moving || foot.phase === null || foot.phase < stance) {
          // Commit the swinging boot to one landing. A last-moment stick
          // reversal changes the next step, not the foot already in flight.
          foot.takeoff.copy(foot.placed);
          foot.heading.copy(actor.travel);
        }
        const u = (phase - stance) / (1 - stance);
        if(actor.rules>=32) {
          // A reversal shortens the step before the new support foot plants.
          const alignment=foot.heading.dot(actor.travel);
          if(alignment<.65)foot.heading.lerp(actor.travel,.42);
          const forward=foot.heading.x*Math.sin(f.angle)+foot.heading.z*Math.cos(f.angle);
          const run=ease((f.speed-2.75)/2.1);
          const lift=Math.sin(Math.PI*u);
          foot.roll=forward*lift*((.44+.3*run)*(1-u)-.22*u);
          foot.yaw=foot.side*(.09+.05*(1-run))*lift;
          if(actor.rules>=35) {
            const lateral=foot.heading.x*Math.cos(f.angle)-foot.heading.z*Math.sin(f.angle);
            foot.yaw+=.27*lateral*lift;
            foot.roll+=forward*.41*run*Math.sin(Math.PI*ease(u/.66));
          }
        }
        goal
          .copy(ideal)
          .addScaledVector(
            foot.heading,
            ((1 - u) * (1 - stance) + stance * 0.5) * strideLength,
          );
        foot.placed.lerpVectors(foot.takeoff, goal, u * u * (3 - 2 * u));
        foot.placed.y += (style?.lift ?? 0.11) * Math.sin(Math.PI * u);
        if(actor.rules>=35 && f.mode==="ready") {
          const heel=ease((f.speed-2.75)/2.15)*Math.sin(Math.PI*ease(u/.72));
          foot.placed.addScaledVector(foot.heading,-.117*heel);
          foot.placed.y+=.125*heel;
        }
        if(actor.rules>=32) {
          const swing=Math.sin(Math.PI*u);
          foot.placed.y+=.10*Math.max(0,foot.roll);
          foot.placed.x+=.026*foot.side*Math.cos(f.angle)*swing;
          foot.placed.z-=.026*foot.side*Math.sin(f.angle)*swing;
        }
      }
    } else {
      // Settle a lifted boot when movement stops. Leave a weight-bearing boot planted.
      if (
        foot.placed.distanceToSquared(ideal) > (actor.rules>=39?.045:.22) ** 2 ||
        foot.placed.y > ideal.y + 0.002
      )
        foot.placed.lerp(
          ideal,
          1 - Math.exp(-0.32 * Math.max(0, tick - (old?.tick ?? tick))),
        );
      foot.anchor.copy(foot.placed);
      foot.takeoff.copy(foot.placed);
    }
    foot.phase = phase;
    if (!dismount && (defense ? !defense.swing : landing || moving && phase < stance || continuousGait && groundedNow && !moving && !actor.planted && !actor.tie)) {
      // Bend into the step if the widest part of a stride exceeds leg reach.
      // Both legs must see the same adjusted hip height before either is solved.
      const { upper, first, second } = foot.leg;
      upper.getWorldPosition(hip).sub(foot.placed);
      const reach = first + second - 0.001;
      const vertical = Math.sqrt(Math.max(0, reach ** 2 - hip.x ** 2 - hip.z ** 2));
      sink = Math.max(sink, hip.y - vertical);
    }
  }
  if (sink > 0 && actor.pivot) actor.pivot.position.y -= Math.min(continuousGait?.14:.07, sink);
  if(actor.planted || actor.tie || actor.rules>=39 && ["throw","carrier","pickup"].includes(f.mode)) groundPelvis(actor);
  for (const foot of actor.contacts) {
    if (!foot.leg || foot.phase === null) continue;
    const knee=(collapse?.kind==="knee" || collapse?.kind==="knees") && collapseAge>0 && collapseAge<f.duration;
    if(knee){kneeSurface.tip=actor.root.position.y+foot.ankle.y;kneeSurface.bend=actor.root.position.y+.065;}
    plantBoot(foot,turn,foot.roll,knee?kneeSurface:null,dismount?cornerDismountPlant(dismount,tick,foot.side):1);
    if(actor.qualification&&actor.rules>=39&&!dismount&&!actor.planted&&!actor.tie){
      const defense=weave?weaveStep(f,tick,foot.side):backstep?defensiveStep(f,foot.side,style.lead):guardMove?guardFoot(f,tick,foot.side):null;
      if(defense)(actor.qualification.defensiveSupport??=[]).push({kind:defense.kind??"backstep",side:foot.side,swing:defense.swing,phase:defense.phase,
        goal:foot.placed.toArray(),error:foot.leg.tip.getWorldPosition(goal).distanceTo(foot.placed)});
      const landing=landingSupport(f,tick,foot.side,style.lead);
      if(landing)(actor.qualification.landingSupport??=[]).push({side:foot.side,weight:landing.weight,gait:landing.gait,
        goal:foot.placed.toArray(),error:foot.leg.tip.getWorldPosition(goal).distanceTo(foot.placed)});
    }
  }
  actor.lastGround = { mode:f.mode,angle:f.angle,vx:f.vx,vz:f.vz,pivotEligible:actor.rules>=39&&ordinaryGait(f,tick)&&!f.guard&&!f.landingMotion&&!f.kineticBrake&&!actor.planted&&!actor.tie, tie: !!actor.tie, target: f.target, action: f.action, actionInstance:f.actionInstance, age: f.age, x: f.x, z: f.z, outside: f.outside, grounded:groundedNow, moving, runningSupport:actor.rules>=39&&runningSupport(f,tick), skidSupport:actor.rules>=39&&skiddingSupport(f,actor.skidPose), weaveAttacker:actor.rules>=39?weaveReturnSource(f,tick):null, tick };
}

const pelvis = new Vector3(),
  saddle = new Vector3(),
  crown = new Vector3(), ribs = new Vector3(), spine = new Vector3();
const standingHip=new Vector3(),escapeHip=new Vector3(),releaseRotation=new Quaternion(),releaseEuler=new Euler();
const landingHip=new Vector3(),flatRelease=new Quaternion().setFromAxisAngle(acrossAxis,-Math.PI/2);
export const pelvisRelease=(f,rules)=>rules>=39 && f?.mode==="thrown" && !f.rack && !lowThrow(f.action) &&
  (throws[f.action]?.since===32 || !!f.releaseMove?.lane);
// Match the elevated receiver's hips to the carrier through the load and lift.
// The release blends back into the step model's authoritative landing point.
export function carryReceiver(receiver, owner, f, family) {
  if (f.rack) return rackSupport(receiver,owner,f);
  if (lowThrow(f.action)) {
    // The feet remain on the floor until the load transfers. Prevent a
    // low stance putting the shin through the canvas as the hips sink.
    receiver.root.getWorldQuaternion(rootQ);
    for (const c of receiver.contacts) {
      c.leg.tip.getWorldPosition(goal);
      const height = receiver.root.position.y + c.ankle.y;
      if (goal.y >= height) continue;
      goal.y = height;
      pole.set(.12*c.side, .14, 1).applyQuaternion(rootQ);
      solveChain(c.leg, goal, pole);
      c.leg.tip.quaternion.copy(c.leg.lower.getWorldQuaternion(inverse).invert())
        .multiply(rootQ).multiply(c.footRest);
    }
    return;
  }
  if (!owner || !receiver.bones.pelvis || !owner.bones.chest) return;
  const carrying = f.mode === "carried";
  const u = carrying ? 0.54 : throwStage(f);
  const shape = choreography(f.action),released=pelvisRelease(f,receiver.rules);
  const load = carrying ? ease(f.age / 18) : ease(u / 0.22),
    lift = ease((u - 0.13) / 0.42);
  const bridge=f.rear&&f.action==="german_suplex";
  // Peel off the shoulder over the full descent, including rear pickups.
  const shoulder=shoulderRelease(receiver,f);
  // Start the descent as the second hand opens. Keep the last frame at
  // the recorded landing so less travel piles up just before impact.
  const bridgeFall=receiver.rules>=39?(u-.635)/.355:(u-.69)/.3;
  const attached=load*(1-ease(bridge?bridgeFall:shoulder?(u-.55)/.45:(u-.61)/.37));
  if (!attached && !released) return;
  owner.bones.chest.getWorldPosition(saddle);
  owner.root.worldToLocal(saddle);
  const transfer = f.fromCarry ? ease(f.age / 7) : 1;
  const shoulderHeight = saddle.y + 0.23;
  const height = { arch: 0.18, lift: 0.26, turn: -0.08, drop: -0.29 }[family];
  const overhead =
    shape === "press"
      ? 0.47
      : shape === "stall" || shape === "inverted"
        ? 0.14
        : 0;
  saddle.y += overhead * lift;
  if(f.releaseMove?.lane && f.releaseMove.at) {
    const load=ease((f.age-f.releaseMove.at)/10)*lift;
    if(f.releaseMove.lane==="drive")saddle.y+=.205*load;
    else saddle.x+=f.releaseMove.side*.23*load;
  }
  saddle.y += -0.35 * (1 - lift) + lift * height;
  saddle.z += 0.36 * (1 - lift) + (family === "arch" ? -0.06 : 0.16) * lift;
  if (jungle(f.action)) {
    // The receiver is held in front of the load-bearing shoulder. Both
    // hands stay under the near thighs until the upward drive is complete.
    const sign = f.action==="signature_dale" ? 1 : -1;
    saddle.x += sign*.118*lift;
    saddle.z += (.265+.16*ease((u-.54)/.2))*lift;
    saddle.y -= .112*lift;
  }
  if (shape === "bomb" || shape === "drive") {
    saddle.z += 0.18 * lift;
    saddle.y -= 0.067 * lift;
  }
  // In the rear Tiger Driver, take the receiver past the outside of the
  // shoulder before inverting. Return to the centreline before the apex.
  if(receiver.responsive && f.rear && !f.rack && f.action==="signature_atlas")
    saddle.x-=.20*ease((u-.13)/.105)*(1-ease((u-.235)/.14));
  // Event Horizon needs a longer sweep around the shoulder as the
  // receiver rotates into the stall. Centre the load before the hold.
  if(receiver.responsive && f.rear && f.action==="signature_nova")
    saddle.x-=.16*ease((u-.11)/.13)*(1-ease((u-.25)/.16));
  if(bridge){
    saddle.z+=.2*lift;
    saddle.y+=.14*lift;
    // Carry the belt beside the head before turning it over the shoulder.
    // The carrier leans away and the palms fit the resulting waist sockets.
    if(receiver.rules>=39)saddle.x+=.305*bridgeShoulder(owner,u);
  }
  if (shape === "rack") saddle.x += 0.17 * lift;
  saddle.x += (family === "turn" ? 0.29 : 0) * lift;
  if (carrying || transfer < 1) {
    const weight = carrying ? 1 : 1 - transfer;
    saddle.x += (0.085 - saddle.x) * weight;
    saddle.z += (0.035 - saddle.z) * weight;
    saddle.y += (shoulderHeight - saddle.y) * weight;
  }
  owner.root.localToWorld(saddle);
  receiver.root.worldToLocal(saddle);
  receiver.bones.pelvis.getWorldPosition(pelvis);
  receiver.root.worldToLocal(pelvis);
  if(released) {
    // Fit the load-bearing anchor before departure. The shared release
    // pass blends the fitted pelvis after both carrier hands converge.
    receiver.pivot.position.add(saddle.lerp(pelvis,1-load).sub(pelvis));
  } else receiver.pivot.position.addScaledVector(saddle.sub(pelvis), attached);
  receiver.pivot.updateWorldMatrix(false, true);
  clearLiftCrown(receiver,owner,f,u,transfer);
}

// Apply translation after support fitting, so a departing body is never
// pulled back to an arm-reach constraint and suddenly freed a frame later.
export function releaseReceiver(receiver,owner,f) {
  if(!pelvisRelease(f,receiver.rules))return;
  const cast=throws[f.action];
  // Spend the full physical apex-to-contact interval on the centre path;
  // the faster authored rotation curve must not accelerate it a second time.
  const branch=f.releaseMove;
  const time=branch?.lane && branch.at ? clamp((receiver.transition.tick-branch.start)/f.duration,0,1):f.age/f.duration;
  const travel=ease((time-cast.peak)/(1-cast.peak));
  if(!travel)return;
  receiver.bones.pelvis.getWorldPosition(pelvis);
  receiver.root.worldToLocal(pelvis);
  landingHip.copy(receiver.hipBind).applyQuaternion(flatRelease);
  landingHip.y+=.13;
  const shape=branch?.lane && branch.at?castShape(f.action):null;
  let exit=0;
  if(shape) {
    // The recorded root may turn through the wide lane. Orient its belt
    // offset toward the final landing, rather than orbiting that offset
    // around the heels a second time. Keep the actual constrained root x/z.
    const path=landingArc({...f,releaseMove:{...branch,escape:null}},1);
    const facing=owner.root.rotation.y+shape.turn+path.turn+Math.PI;
    landingHip.applyQuaternion(releaseRotation.setFromAxisAngle(UP,facing-f.angle));
  }
  if(branch?.escape) {
    // A matching turn-out finishes in the authored upright crouch. Keep
    // its shared thrower clock, foot landing and distinct recovery mode.
    const start=Math.max(.53,branch.escape/f.duration);
    exit=ease((time-start)/(1-start));
    releaseRotation.setFromEuler(releaseEuler.set(.39,0,branch.side*.09));
    standingHip.copy(receiver.hipBind).applyQuaternion(releaseRotation);
    standingHip.y-=.17;
    if(shape) {
      const facing=owner.root.rotation.y+shape.turn+landingArc(f,1).turn+Math.PI;
      standingHip.applyQuaternion(releaseRotation.setFromAxisAngle(UP,facing-f.angle));
    }
    landingHip.lerp(standingHip,exit);
    landingHip.y+=.23*Math.sin(Math.PI*exit);
  }
  receiver.pivot.position.addScaledVector(landingHip.sub(pelvis),travel);
  receiver.pivot.updateWorldMatrix(false,true);
  clearLiftCrown(receiver,owner,f,throwStage(f),1,true);
  if(exit)landEscape(receiver,exit);
}

function landEscape(actor,exit) {
  const weight=ease((exit-.25)/.75);
  if(!weight)return;
  actor.bones.pelvis.getWorldPosition(escapeHip);
  actor.root.getWorldQuaternion(rootQ);
  for(const c of actor.contacts) {
    const lead=c.side===actor.motion.lead,leg=c.leg;
    // A turn-out is an active landing. Bring measured soles underneath
    // the travelling pelvis, then let the knee flex within its real reach.
    goal.set(c.side*.19,0,lead?.16:-.14).applyQuaternion(rootQ).add(escapeHip);
    goal.y=actor.root.position.y+c.ankle.y;
    leg.tip.getWorldPosition(wrist);goal.lerp(wrist,1-weight);
    pole.set(c.side*.13,.16,1).applyQuaternion(rootQ);
    solveChain(leg,goal,pole);
    rotation.copy(leg.lower.getWorldQuaternion(inverse).invert()).multiply(rootQ).multiply(c.footRest);
    leg.tip.quaternion.slerp(rotation,weight);
  }
}

export function clearLiftCrown(receiver,owner,f,u=throwStage(f),transfer=1,released=false) {
  // Maintain clearance from the carrier's head to the receiver's trunk.
  // Project the nearest point on the spine forward along the lift axis.
  const fitted=receiver.rules>=21,carrying=f.mode==="carried",shape=choreography(f.action);
  if (!carrying && (fitted || shape === "drive" || shape === "bomb" || shape === "inverted" || shape === "stall") &&
      owner.bones.head && receiver.bones.chest && !f.rear) {
    owner.bones.head.getWorldPosition(crown);
    receiver.bones.pelvis.getWorldPosition(pelvis);
    receiver.bones.chest.getWorldPosition(spine).sub(pelvis);
    const h = ribs.subVectors(crown, pelvis).dot(spine) / Math.max(1e-6, spine.lengthSq());
    ribs.copy(pelvis).addScaledVector(spine, clamp(h, 0, 1.38)).sub(crown);
    pole.set(0, 0, 1).applyQuaternion(owner.root.getWorldQuaternion(rootQ));
    const along = ribs.dot(pole);
    const radial = Math.max(0, ribs.lengthSq() - along ** 2);
    const margin=receiver.rules>=39?.397:fitted?.37:.335;
    const offset = Math.sqrt(Math.max(0, margin ** 2 - radial)) - along;
    if(released && pelvisRelease(f,receiver.rules)) {
      // The anchored lift clears toward the carrier's front. A released
      // torso can pass over either shoulder: only an actual capsule
      // overlap may project it, using the shortest separation direction.
      const distance=ribs.length();
      if(distance>=margin || distance<1e-6)return;
      ribs.multiplyScalar((margin-distance)/distance)
        .applyQuaternion(receiver.root.getWorldQuaternion(rootQ).invert());
      receiver.pivot.position.add(ribs);
      receiver.pivot.updateWorldMatrix(false,true);
    } else if (offset > 0 && radial < margin ** 2) {
      // Preserve the published lift path for every historical pose graph.
      const edge=fitted?ease((margin-Math.sqrt(radial))/.06):1;
      // Let a rotating rack pass around the crown instead of driving the
      // hips forward against the supporting hand. On a separate pelvis
      // release, keep the anchor forward until the trunk clears the crown.
      const forward=pelvisRelease(f,receiver.rules) ? ease(along/.15) : 1;
      const turningSignature=shape==="helicopter" && f.action?.startsWith("signature_");
      // Turn the clearance vector with the cutter instead of pushing the
      // descending receiver straight out in front of the owner.
      const around=f.action==="signature_vex" && shoulderRelease(receiver,f) ? ease((u-.49)/.14) :
        receiver.rules>=39 && (turningSignature || throws[f.action]?.grip==="rack" || f.action?.endsWith("_side_toss"))?
        forward*ease((u-.12)/.16)*(1-ease((u-.54)/.16)):0;
      let push=Math.min(fitted?.58:.36,offset)*edge;
      if(around){
        const gap=ribs.length();
        if(gap>1e-5){
          pole.multiplyScalar(push).lerp(ribs.multiplyScalar(Math.max(0,margin-gap)/gap),around);
          push=1;
        }
      }
      pole.applyQuaternion(receiver.root.getWorldQuaternion(rootQ).invert());
      receiver.pivot.position.addScaledVector(pole,push *
        transfer * ease((u - 0.005) / 0.13) * (1 - ease((u - 0.67) / 0.14)));
      receiver.pivot.updateWorldMatrix(false, true);
    }
  }
}

const palm = new Vector3(),
  shoulder = new Vector3(),
  cradle = new Vector3(),
  wrist = new Vector3();
export function lockHands(actor, f, partner) {
  if(partner && f.rack && (f.mode==="carrier" || f.mode==="throw")) {
    const cast=f.mode==="throw";
    const seat=f.action==="powerbomb" || f.action==="running_powerslam";
    const weight=cast?1-ease((f.age/f.duration-(seat?.42:.37))/.25):ease(f.age/10);
    if(!weight)return;
    for (const c of actor.contacts) {
      // One palm under the near thigh and one at the shoulder blade.
      // Keep the hands apart when the torso rotates through the release.
      const arm=c.arm;
      if(!arm)continue;
      partner.bones.pelvis.getWorldPosition(palm);
      partner.bones.chest.getWorldPosition(shoulder);
      if(c.side>0) palm.lerp(shoulder,.86);
      else {
        const leg=partner.contacts[0].leg;
        leg.upper.getWorldPosition(palm);
        palm.lerp(leg.lower.getWorldPosition(wrist),.52);
      }
      actor.root.worldToLocal(palm);
      palm.y-=.09;
      palm.z-=.055;
      palm.x=c.side*clamp(Math.abs(palm.x),.19,.47);
      actor.root.localToWorld(palm);
      if(seat) {
        // Change from shoulder support to a two-handed seat before
        // extending. The palms stay outside the thighs through the drive.
        const leg=partner.contacts[c.side>0?0:1].leg;
        leg.upper.getWorldPosition(shoulder);
        shoulder.lerp(leg.lower.getWorldPosition(wrist),.33);
        shoulder.addScaledVector(pole.set(c.side,-.42,-.28)
          .applyQuaternion(actor.root.getWorldQuaternion(rootQ)),.062);
        palm.lerp(shoulder,ease(f.age/7));
      }
      palm.lerp(arm.tip.getWorldPosition(wrist),1-weight);
      const from=actor.liftOrigin?.[actor.contacts.indexOf(c)]?.hand;
      if(from && f.age<7)palm.lerp(from,1-ease(f.age/7));
      pole.set(c.side,-.82,-.36).applyQuaternion(actor.root.getWorldQuaternion(rootQ));
      solveChain(arm,palm,pole);
    }
    return;
  }
  const lifting = f.mode === "throw" || f.mode === "assist",
    receiving = f.mode === "thrown";
  if (
    !partner ||
    !["grip","held","throw","thrown","assist","lock"].includes(f.mode)||(["held","thrown"].includes(f.mode)&&f.rear)
  )
    return;
  const u = lifting || receiving ? throwStage(f) : 0;
  const low = lowThrow(f.action);
  const seat = lifting && (jungle(f.action) || ["bomb", "drive"].includes(choreography(f.action)));
  let weight =
    lifting || receiving
      ? ease(((low ? (receiving ? .48 : .74) : f.rear ? 0.92 : jungle(f.action) && lifting ? .85 : seat ? 0.89 : receiving ? 0.52 : 0.81) - u) / (lifting && !low && !f.rear ? .19 : .23))
      : actor.tie ? actor.tie.release : clamp((f.age + 1) / 6, 0, 1);
  // Fade hand IK from the apex before the falling shoulders pull on it.
  if(lifting && shoulderRelease(actor,f))
    weight=1-ease((u-.50)/.32);
  else if(actor.rules>=39 && lifting && !low && !f.rear)weight*=1-ease((u-.56)/.18);
  if (!weight) return;
  for (const [i, contact] of actor.contacts.entries()) {
    const arm = contact.arm,
      opposite = partner.contacts[1 - i].arm;
    if (!arm || !opposite) continue;
    // The lead palm meets the shoulder, the other hand cups the upper arm.
    opposite.upper.getWorldPosition(shoulder);
    opposite.lower.getWorldPosition(palm).lerp(shoulder, i ? 0.83 : 0.37);
    if(((f.rear&&f.mode==="grip")||f.mode==="lock")&&partner.bones.pelvis){
      partner.bones.pelvis.getWorldPosition(shoulder);
      partner.root.worldToLocal(shoulder);
      shoulder.x+=contact.side*.175;
      shoulder.y+=f.mode==="lock"?.36:.17;
      shoulder.z+=.065;
      if(f.action==="clutch"){
        const squeeze=ease(f.age/14)*(1-ease((f.age-84)/31));
        shoulder.x-=contact.side*.084*squeeze;
        shoulder.y+=(i?.143:.045)*squeeze;
        shoulder.z+=.052*squeeze;
      }
      partner.root.localToWorld(shoulder);
      palm.lerp(shoulder,f.mode==="lock"?1:ease((f.age-3)/14));
    }
    if (!f.rear && (f.mode === "grip" || f.mode === "held" || low)) {
      const reach = ease((f.age - 2)/9);
      if (i === 1) {
        partner.bones.head.getWorldPosition(wrist);
        wrist.y -= .08;
        palm.lerp(wrist, .48 * reach);
      } else {
        palm.lerp(shoulder, .16 * reach);
      }
    }
    let support = 0;
    if (low && lifting) {
      const drag = f.action === "arm_drag";
      const lead = contact.side === f.dragSide;
      const target = partner.contacts[f.dragSide > 0 ? 0 : 1];
      if (drag) {
        target.arm.lower.getWorldPosition(wrist);
        const adjust = lead ? target.arm.tip : target.arm.upper;
        wrist.lerp(adjust.getWorldPosition(shoulder), lead ? .68 : .54);
      } else {
        const b = lead ? target.leg.upper : opposite.upper;
        b.getWorldPosition(wrist);
        if (lead) wrist.y += .11;
      }
      wrist.addScaledVector(pole.set(contact.side * .05, .014, -.064)
        .applyQuaternion(actor.root.getWorldQuaternion(rootQ)), 1);
      palm.lerp(wrist, ease(u/.30));
    } else if (lifting && partner.bones.pelvis) {
      // During the hoist the carrier's hands move down to the receiver's hips.
      partner.bones.pelvis.getWorldPosition(shoulder);
      partner.root.worldToLocal(shoulder);
      shoulder.x+=contact.side*(f.rear?.15:-.15);
      partner.root.localToWorld(shoulder);
      const thigh = partner.contacts[1 - i].leg;
      if (seat && thigh) {
        thigh.upper.getWorldPosition(shoulder);
        // The grip closes under the thigh and slides toward the hip as
        // the carrier stands up. The palm turns in over the same interval.
        support = ease((u-.06)/.30);
        const handle = jungle(f.action) ? .22 : .33;
        shoulder.lerp(thigh.lower.getWorldPosition(wrist), handle + .065*(1-support));
        cradle.copy(shoulder);
        shoulder.addScaledVector(pole.set(contact.side, -0.5, 0)
          .applyQuaternion(actor.root.getWorldQuaternion(rootQ)), 0.078);
      }
      palm.lerp(shoulder,f.rear?1:ease((u-.03)/.29));
    }
    let fittedWeight=weight;
    const rearSupport=actor.rules>=39 && lifting && f.rear && (f.action==="german_suplex" ||
      actor.rearControl && (f.action==="full_nelson_slam" || f.action==="olympic_slam")) && partner.bones.pelvis;
    if(rearSupport) {
      const waist=rearGermanWaist(u,contact.side,contact.side===actor.motion.lead);
      // Start at the same waist contact as the switch. Both arms climb
      // for a Nelson, while the Olympic keeps one hand under the hip.
      const load=ease(u/.32);
      if(f.action==="full_nelson_slam"){
        waist.y+=.22*load;waist.x*=1+.18*load;waist.z-=.13*load;
      } else if(f.action==="olympic_slam"){
        waist.y+=(contact.side===actor.motion.lead?.20:-.16)*load;
        waist.z-=.09*load;
      }
      partner.bones.pelvis.getWorldPosition(cradle);
      partner.root.worldToLocal(cradle);
      cradle.x+=waist.x;cradle.y+=waist.y;cradle.z+=waist.z;
      partner.root.localToWorld(cradle);
      palm.copy(cradle);
      fittedWeight*=waist.weight;
    }
    if(rearSupport && fittedWeight<=0)continue;
    const curl=lifting&&!rearSupport?gripPoint(palm,actor,partner,f,i,u):0;
    arm.tip.getWorldPosition(wrist);
    const catchUp=actor.tie ? ease(i ? (f.age+1)/8 : f.age/10) : 1;
    palm.lerp(wrist, 1 - fittedWeight*catchUp);
    if(actor.rules>=39 && f.mode==="grip" && f.rear){
      // While switching sides the opposite shoulder temporarily sits behind
      // the reaching arm. Route the wrist around its own chest on the way in.
      actor.bones.chest.getWorldPosition(shoulder);
      actor.root.worldToLocal(shoulder);actor.root.worldToLocal(palm);
      palm.z=Math.max(palm.z,shoulder.z+.23);
      palm.x=shoulder.x+contact.side*Math.max(.105,(palm.x-shoulder.x)*contact.side);
      actor.root.localToWorld(palm);
    }
    const from=lifting && actor.liftOrigin?.[i]?.hand;
    const acquire=from && choreography(f.action)==="lariat"?9:6;
    if(from && f.age<acquire)palm.lerp(from,1-ease(f.age/acquire));
    pole
      .set(contact.side, -0.6, -0.3)
      .applyQuaternion(actor.root.getWorldQuaternion(rootQ));
    solveChain(arm, palm, pole);
    // The receiver leaves the tie on the same six-tick clock as the
    // lifter. Blend toward the reachable solution, including its elbow
    // plane. A wrist-only blend can still snap the elbow around the hand.
    const grip=receiving && actor.transition?.receiveGrip?.[i];
    // Both sides enter on the same recorded tick. The actor visited
    // before the lifter still has age zero on that first display sample.
    const loadAge=grip && Number.isFinite(f.actionStartedAt) ?
      actor.transition.tick-f.actionStartedAt+1 : f.age;
    if(grip && loadAge>=0 && loadAge<6){
      const remain=1-ease(loadAge/6);
      arm.tip.getWorldPosition(palm).lerp(grip.hand,remain);
      arm.upper.getWorldPosition(shoulder);
      arm.lower.getWorldPosition(pole).lerp(grip.elbow,remain).sub(shoulder);
      solveChain(arm,palm,pole);
    }
    if(rearSupport && fittedWeight)cupHand(actor,i,fittedWeight,cradle);
    else if(curl)cupHand(actor,i,curl*weight);
    else if (support) cupHand(actor,i,support*weight,cradle);
  }
}

// When a target is just beyond anatomical reach, move the hips with the
// extension, keeping bone lengths fixed. Settle back before the recovery.
// All offsets are in metres, including on differently scaled roster rigs.
const transfer = new Vector3();
function shiftWeight(actor, contact, chain, target, knee, weight) {
  chain.upper.getWorldPosition(hip);
  transfer.subVectors(target, hip);
  const length = transfer.length();
  let shortfall = length - chain.first - (knee ? 0 : chain.second);
  // In a short airborne charge the hips can overtake the boot, folding the
  // shin under the knee at the hit. Keep a small bend in the striking leg
  // and let the body trail the ankle without moving a grounded support foot.
  if(actor.rules>=38 && !actor.planted && chain===contact.leg && shortfall<0 &&
      /^(stampede|switchback|blue_ridge|cascade|faultline)_kick$/.test(actor.transition.action)){
    actor.root.getWorldQuaternion(rootQ);
    transfer.applyQuaternion(inverse.copy(rootQ).invert());
    const span=.974*(chain.first+chain.second);
    const line=Math.sqrt(Math.max(0,span*span-transfer.y**2-transfer.x**2));
    const give=clamp(line-transfer.z,0,.34);
    moveBase(actor,transfer.set(0,0,-give*weight));
    return;
  }
  // In tight quarters an elbow can pass the target before it unfolds.
  // Draw the shoulder back along local forward until the upper arm fits.
  if(actor.rules>=38 && actor.transition.action==="comet_high_elbow" && shortfall<0) {
    actor.root.getWorldQuaternion(rootQ);
    transfer.applyQuaternion(inverse.copy(rootQ).invert());
    const plane=Math.sqrt(Math.max(0,chain.first**2-transfer.x**2-transfer.y**2));
    const pull=Math.min(.36,Math.max(0,plane-transfer.z));
    moveBase(actor,transfer.set(0,0,-pull*weight));
    return;
  }
  if (shortfall < .006) return;
  const kick = chain === contact.leg;
  // At the edge of reach, turn the shoulder into the line of the punch
  // before asking the hips to move. The wrist still ends at arm length.
  if (actor.planted && !kick && shortfall > .09) {
    const chest = actor.bones.chest;
    chest.getWorldPosition(joint);
    before.subVectors(hip,joint).normalize();
    after.subVectors(target,joint).normalize();
    rotation.setFromUnitVectors(before,after);
    const arc = Math.min(.29,(shortfall-.09)*2.1)*weight;
    chest.getWorldQuaternion(world);
    rotation.multiply(world);
    world.rotateTowards(rotation,arc);
    chest.quaternion.copy(chest.parent.getWorldQuaternion(inverse).invert()).multiply(world);
    chest.updateWorldMatrix(true,true);
    chain.upper.getWorldPosition(hip);
    transfer.subVectors(target,hip);
    shortfall = transfer.length() - chain.first - (knee?0:chain.second);
    if (shortfall < .006) return;
  }
  if (actor.planted && !kick && transfer.y > 0) {
    // The support leg cannot lengthen to reach a taller opponent. Project
    // the remaining arm span onto the floor and step only in that plane.
    const span=chain.first+(actor.rules>=39 && knee?0:chain.second);
    const horizontal = Math.sqrt(Math.max(0,span**2 - transfer.y**2));
    transfer.y = 0;
    shortfall = transfer.length()-horizontal + Math.min(.035,shortfall*.34);
  }
  // A flying knee has just the thigh to cover the remaining distance.
  // Carry the hips into a high target through the existing speed-limited
  // arc. Grounded kicks and the stance leg retain their normal limits.
  const flyingKnee=actor.rules>=39 && !actor.planted && kick && knee &&
    actor.transition.action==="shining_wizard_kick";
  const budget = flyingKnee?.49:actor.rules>=38 ? actor.planted ? (kick?.33:.375) : kick?.4:knee?.46:.246 : kick?.33:.246;
  const step = Math.min(shortfall-.005,budget) * weight;
  actor.root.getWorldQuaternion(rootQ);
  transfer.setLength(step).applyQuaternion(inverse.copy(rootQ).invert());
  transfer.y = clamp(transfer.y, -.11, flyingKnee ? .35 : kick ? .26 : .06);
  moveBase(actor,transfer);
}

// A late guard or an interrupted swing can change the target in one tick.
// Spend the offset over successive steps even when the contact solver lets go.
function moveBase(actor, offset) {
  actor.baseAdjusted = true;
  const last = actor.weightShift ??= {tick:-1,action:null,delta:new Vector3()};
  const {tick,action,age}=actor.transition;
  const dt=tick-last.tick;
  if (last.action===action && dt>=0 && dt<=4 && age>=dt) {
    const change=last.delta.distanceTo(offset);
    const speed=actor.rules>=38 && action==="headbutt"?.20:.105;
    if (change>dt*speed) offset.lerp(last.delta,1-dt*speed/change);
  }
  last.tick=tick;
  last.action=action;
  last.delta.copy(offset);
  if (offset.lengthSq()<1e-9) return;
  actor.root.getWorldQuaternion(rootQ);
  actor.pivot.position.add(offset);
  actor.pivot.updateWorldMatrix(true,true);
  if(actor.planted)groundPelvis(actor);
  for (const foot of actor.contacts) {
    if (foot.phase == null || !foot.leg) continue;
    plantBoot(foot,rootQ,actor.rules>=39?foot.roll:0);
  }
}

function freightStep(actor,f){
  if(!actor.timing || !actor.kickingSide || f.hit || !(f.stepIn?.travel>0))return null;
  const foot=actor.contacts[actor.kickingSide<0?0:1];
  return freightHinge(actor,foot) && standingDetail(actor,f) ? foot : null;
}

// Stop before the first occupied patch, even when a crossing forearm
// lies behind the ankle. Leave one boot compression width of air.
const bootPath=new Ray(),closestBoot=new Vector3(),freeBoot=new Vector3();
const patchStart=new Vector3(),patchEnd=new Vector3();
function clearBootPatch(a,b,radius){
  const start=bootPath.origin;
  const gap=radius+patches.boot.radius+patches.boot.compression;
  if(bootPath.distanceSqToSegment(a,b,closestBoot)>=gap*gap)return false;
  if(closestBoot.distanceToSquared(start)>freeBoot.distanceToSquared(start)){
    if(segmentGap(freeBoot,a,b)>=gap)return false;
    closestBoot.copy(freeBoot);
  }
  if(segmentGap(start,a,b)<=gap)return false;
  // From inside a convex capsule to a clear start there is a single
  // crossing. Retain the outside bound and only shorten this segment.
  let inside=0,outside=1;
  for(let i=0;i<14;i++){
    const u=(inside+outside)*.5;
    goal.lerpVectors(closestBoot,start,u);
    if(segmentGap(goal,a,b)<gap)inside=u;else outside=u;
  }
  freeBoot.lerpVectors(closestBoot,start,outside);
  return true;
}

// Use the present fitted bodies, including the visible ribs guard.
// Against a brace, let the heel fold out on the kicking side without
// dropping below the forearm. A scored strike owns its original contact.
function clearFreeBoot(foot,partner){
  const {leg}=foot,start=bootPath.origin;
  leg.tip.getWorldPosition(freeBoot);
  leg.upper.getWorldPosition(hip);
  start.copy(hip);
  const brace=partner.guardRead?.lane==="ribs" ? partner.guardRead.load : 0;
  if(brace){
    const side=foot.side*brace*.4;
    start.x-=(hip.z-freeBoot.z)*side;
    start.z+=(hip.x-freeBoot.x)*side;
    start.y+=Math.max(0,freeBoot.y-hip.y)*brace;
  }
  bootPath.direction.subVectors(freeBoot,start).normalize();
  partner.bones.pelvis.getWorldPosition(patchStart);
  partner.bones.chest.getWorldPosition(patchEnd);
  let moved=clearBootPatch(patchStart,patchEnd,patches.torso.radius);
  for(const {arm} of partner.contacts){
    if(!arm)continue;
    arm.lower.getWorldPosition(patchStart);
    arm.tip.getWorldPosition(patchEnd);
    if(clearBootPatch(patchStart,patchEnd,patches.forearm.radius))moved=true;
  }
  if(!moved)return;
  leg.lower.getWorldPosition(pole).sub(hip);
  solveChain(leg,freeBoot,pole);
}

// The visible striking limb follows the opponent through the contact frames.
export function strikeContact(actor, f, partner, opponent, freshKnockdown = false) {
  actor.fittedStrike=null;
  actor.kickTarget = null;
  actor.baseAdjusted = false;
  if(actor.rules>=39 && actor.objectPose)return;
  if (f.mode!=="attack" || !f.hit || f.age===0) actor.impactMark=null;
  const freight=freightStep(actor,f);
  if (f.mode==="attack" && !f.flight) {
    const move=moveAt(f.action,actor.rules);
    const phase=freight ? f.age/(60*move.anticipationDuration) : 1;
    if(phase>0 && phase<.4){
      // Spread the first heel lift over the loading step. Ease out before
      // extension, using the fitted leg's rise above its own resting boot.
      const floor=actor.root.localToWorld(goal.copy(freight.ankle)).y;
      const hold=.08*ease(phase/.2)*(1-ease((phase-.2)/.2));
      freeSwing(actor,f,move,(chain,target,normal)=>{
        target.y-=hold*Math.max(0,target.y-floor);
        solveChain(chain,target,normal);
      });
    }else freeSwing(actor,f,move,solveChain);
  }
  if(f.mode==="attack" && f.flight?.finish) reachForClinch(actor,f,partner,opponent);
  else if (f.mode==="attack" && f.action==="spear") meetShoulder(actor,f,partner,opponent);
  else if(actor.rules>=39 && f.mode==="attack" && f.flight && bodyFlight(f.action))
    meetRibs(actor,f,partner,opponent);
  else aimStrike(actor,f,partner,opponent,freshKnockdown,freight);
  // Keep a zero sample while out of reach. A late connect otherwise jumps
  // the full weight transfer in one frame if no previous correction ran.
  if (!actor.baseAdjusted && f.mode === "attack")
    moveBase(actor,transfer.set(0,0,0));
  if(freight && partner && opponent && !opponent.eliminated && opponent.outside===f.outside &&
      f.age/60>=moveAt(f.action,actor.rules).anticipationDuration)
    clearFreeBoot(freight,partner);
}

// A crossbody is carried by the torso. Trim the final few centimetres on
// its launch axis only. Keep a whiff on the authored trajectory.
function meetRibs(actor,f,partner,p) {
  if(!partner||!p||p.outside!==f.outside)return;
  const wind=flightProfile(f.action).wind,age=f.age-wind;
  if(age>=0&&!f.hit||age>9||p.mode==="dodge"||p.mode==="down")return;
  const x=Math.sin(f.flight.angle),z=Math.cos(f.flight.angle);
  const along=(p.x-f.x)*x+(p.z-f.z)*z,across=(p.x-f.x)*z-(p.z-f.z)*x;
  if(along<=0||along>1.32||Math.abs(across)>.42)return;
  const weight=ease(1+age/(wind*.68))*(1-ease(age/9));
  actor.bones.chest.getWorldPosition(shoulder);
  partner.bones.chest.getWorldPosition(palm);
  palm.sub(shoulder);
  const drive=clamp(palm.x*x+palm.z*z-(p.guard?.39:.286),-.18,.18);
  transfer.set(x*drive,clamp(palm.y,-.245,.245),z*drive)
    .applyQuaternion(actor.root.getWorldQuaternion(rootQ).invert()).multiplyScalar(weight);
  moveBase(actor,transfer);
}

// The two-link solver preserves segment lengths while the arm or boot
// braces against the actual surface, including the lower ringside floor.
function braceSurface(chain,tip,bend){
  chain.tip.getWorldPosition(goal);
  chain.lower.getWorldPosition(pole);
  if(goal.y>=tip-.0001 && pole.y>=bend)return;
  pole.sub(chain.upper.getWorldPosition(ideal));
  goal.y=Math.max(tip,goal.y);
  solveChain(chain,goal,pole,{tip,bend});
}
const airVector=new Vector3(),airDestination=new Vector3(),airTurn=new Quaternion();
function returnBoot(actor,c,f,weight){
  c.leg.tip.getWorldPosition(goal);
  const mark=actor.impactMark;
  const pair=["split_boot_kick","blue_ridge_kick","cascade_kick","faultline_kick","runway_kick"].includes(f.action);
  if(!actor.kickingSide || !pair && c.side!==f.flight.side ||
    !f.hit || mark?.action!==f.action || mark.target!==f.target ||
    Math.abs(mark.start+f.age-actor.transition.tick)>.5){
    goal.lerp(ideal,weight);
    return;
  }
  // A straight chord from a high contact to the floor cuts through the
  // hip. Sweep the leg through the forward quadrant while the heel folds.
  c.leg.upper.getWorldPosition(hip);
  airVector.subVectors(mark.point,hip);
  if(pair)airVector.addScaledVector(offset.set(1,0,0).applyQuaternion(actor.root.quaternion),c.side*.105);
  airDestination.subVectors(ideal,hip);
  const start=Math.min(airVector.length(),c.leg.first+c.leg.second);
  const end=airDestination.length();
  if(start<.01 || end<.01){goal.lerp(ideal,weight);return;}
  airVector.normalize();airDestination.normalize();
  airTurn.setFromUnitVectors(airVector,airDestination);
  const rotationAmount=airTurn.angleTo(rotation.identity());
  airTurn.rotateTowards(rotation,rotationAmount*(1-weight));
  const reach=start+(end-start)*weight-.11*Math.sin(Math.PI*weight);
  const toGround=airVector.applyQuaternion(airTurn).multiplyScalar(reach).add(hip);
  goal.lerp(toGround,ease(weight*5));
}
export function flightSupport(actor,f) {
  if(f.mode!=="attack"||(!f.flight && !f.airFrom))return;
  const floor=actor.root.position.y;
  for(const c of actor.contacts){
    if(f.airFrom)braceSurface(c.arm,floor+.072,floor+.068);
    if(f.flight && !f.flight.finish && !bodyFlight(f.action)){
      // The original kicking foot was excluded from plantFeet even after
      // landing. Unfold each leg on the descent, trail boot touching first.
      const wind=flightProfile(f.action).wind;
      const lead=c.side===f.flight.side;
      const mark=actor.impactMark;
      const active=f.hit && mark?.action===f.action && Math.abs(mark.start+f.age-actor.transition.tick)<.5;
      const start=Math.max(wind+(lead?2:1),active?mark.tick-mark.start+1:0);
      const weight=ease((f.age-start)/Math.max(1,f.duration-start-(lead?2:4)));
      if(weight){
        ideal.copy(c.ankle);
        ideal.x+=c.side*actor.motion.width;
        ideal.z+=c.side*actor.motion.stagger;
        actor.root.localToWorld(ideal);
        returnBoot(actor,c,f,weight);
        pole.set(c.side*.1,0,1).applyQuaternion(actor.root.quaternion);
        solveChain(c.leg,goal,pole);
      }
    }
    braceSurface(c.leg,floor+c.ankle.y,floor+.065);
  }
}

// Keep the shoulder on the near ribs and the head to the side. Both
// hands close around the hips only when this drive actually connects.
const rib=new Vector3(),grip=new Vector3(),offset=new Vector3();
// A catch reaches with both open hands. The spinebuster gathers low, the
// cutter hooks one shoulder, and the turning catches split across the torso.
// Solve in world space against the actual build. Keep the leap ballistic.
function reachForClinch(actor,f,partner,p) {
  if(!partner?.bones.chest || !p || f.outside!==p.outside || p.mode==="dodge")return;
  const {finish}=f.flight;
  const time=f.age-Math.ceil(60*moveAt(f.action,actor.rules).anticipationDuration);
  const weight=ease((time+8)/7)*(1-ease(time/6))*
    (1-ease((Math.hypot(p.x-f.x,p.z-f.z)-.84)/.5));
  if(!weight)return;
  partner.bones.chest.getWorldPosition(rib);
  partner.bones.pelvis.getWorldPosition(grip);
  actor.root.getWorldQuaternion(rootQ);
  for(const c of actor.contacts) {
    if(!c.arm)continue;
    const near=c.side===f.flight.side;
    const cutter=finish==="bell_cutter" && near;
    const depth=finish==="quarry_spinebuster"?.79:cutter?-.22:near?.12:.39;
    palm.copy(rib).lerp(grip,depth);
    palm.add(offset.set(c.side*(cutter?.13:.208),0,p.guard?-.26:-.073).applyQuaternion(rootQ));
    c.arm.tip.getWorldPosition(wrist);
    palm.lerp(wrist,1-weight);
    pole.set(c.side,cutter?.52:-.6,-.2).applyQuaternion(rootQ);
    solveChain(c.arm,palm,pole);
  }
}
function meetShoulder(actor,f,partner,p) {
  if(!partner || !p || f.outside!==p.outside || !partner.bones.chest) return;
  const {tick}=actor.transition;
  const wind=Math.ceil(60*moveAt(f.action,actor.rules).anticipationDuration);
  const time=f.age-wind, side=actor.strikeSide;
  if(!f.hit && (time>=0 || ["down","jump","dodge","thrown","out"].includes(p.mode))) return;
  const body=actor.contacts[side<0?0:1].arm;
  // On the confirmed contact frame the shoulder must already be at the
  // rib: the approach ramp may not leave the last of the transfer unpaid
  // on the one frame the hit is scored. The release fade still applies
  // from the following frame.
  const weight=f.hit&&time<=0?1:ease(f.age/wind)*(1-ease((time-1)/10));
  if(!body || !weight) return;
  const saved=actor.impactMark;
  const range=Math.hypot(p.x-f.x,p.z-f.z);
  if(!f.hit && range>1.25)return;
  if(f.hit && saved?.action===f.action && saved.target===f.target && Math.abs(tick-f.age-saved.start)<.5) {
    rib.copy(saved.point);
    grip.copy(saved.grip);
  } else {
    partner.bones.chest.getWorldPosition(rib);
    partner.bones.pelvis.getWorldPosition(grip);
    actor.root.getWorldQuaternion(rootQ);
    const braking=clamp(-time*.055,0,.13);
    const scored=actor.rules>=39 && f.hit;
    // The shoulder meets the forward face of the torso patch. Preserve
    // the side bias across the chest even when the stance limits rise.
    const depth=scored ? -patches.torso.radius : actor.rules>=38 ? -.191 : -.196;
    rib.add(offset.set(-side*(scored ? .04 : .055),scored ? -.055 : -.095,depth-braking).applyQuaternion(rootQ));
    if(f.hit)actor.impactMark={action:f.action,target:f.target,tick,start:tick-f.age,range,
      point:rib.clone(),grip:grip.clone()};
  }
  body.upper.getWorldPosition(shoulder);
  transfer.subVectors(rib,shoulder).applyQuaternion(inverse.copy(actor.root.quaternion).invert());
  transfer.clampLength(0,actor.rules>=39?.32:actor.rules>=38?.235:.22).multiplyScalar(weight*weight);
  moveBase(actor,transfer);
  for(const c of actor.contacts) {
    if(!c.arm)continue;
    const clampIn=f.hit && !p.guard ? ease((time+1)/5) : 0;
    palm.copy(grip).add(offset.set(c.side*(.31-.105*clampIn),.061,.01+.14*clampIn)
      .applyQuaternion(actor.root.quaternion));
    c.arm.tip.getWorldPosition(wrist);
    palm.lerp(wrist,1-weight);
    pole.set(c.side,-.57,-.27).applyQuaternion(actor.root.quaternion);
    solveChain(c.arm,palm,pole);
  }
}

// Stances vary as much as height. Measure the current brow line instead of
// assuming the receiver's head is centred over their standing position.
function meetHead(actor,partner,f,opponent,move) {
  const phase=f.age/(60*move.anticipationDuration);
  if (phase<(actor.rules>=38?.2:.38) || phase>1.95 || !actor.bones.head || !partner.bones.head) return;
  actor.bones.head.getWorldPosition(crown);
  partner.bones.head.getWorldPosition(transfer);
  transfer.sub(crown).applyQuaternion(inverse.copy(actor.root.getWorldQuaternion(rootQ)).invert());
  if(actor.rules>=39) {
    const contact=(f.hit || phase<1) && Math.hypot(f.x-opponent.x,f.z-opponent.z)<.97;
    moveBase(actor,headbuttOffset(transfer,phase,contact,opponent.guard));
    return;
  }
  const forward=transfer.z;
  const reset=ease((phase-1)/.57);
  const clearance=opponent.guard ? .31 : (actor.rules>=38?.207:.222)+.065*reset;
  const drive=ease(actor.rules>=38?(phase-.2)/.44:(phase-.38)/.54)*(1-ease((phase-1.21)/.58));
  const contact=(f.hit || phase<1) && Math.hypot(f.x-opponent.x,f.z-opponent.z)<.97;
  // Keep the follow-through clear, even after the opponent starts to recoil.
  transfer.x=contact ? clamp(transfer.x,-.065,.065)*drive : 0;
  transfer.y=contact ? clamp(transfer.y,-.13,actor.rules>=21?.15:.12)*drive : 0;
  transfer.z=forward<clearance ? Math.max(actor.rules>=38?-.48:-.31,forward-clearance) :
    contact ? Math.min(.085,forward-clearance)*drive*(1-reset) : 0;
  moveBase(actor,transfer);
}

// Intersect the limb's reach sphere with the target surface. Preserve the
// authored bend plane and save the fitted point only at first contact.
function meetSurface(actor,contact,bone,origin,reach,radius){
  bone.getWorldPosition(goal);
  direction.subVectors(goal,origin);
  const distance=direction.length();
  if(distance<=1e-6)return;
  direction.multiplyScalar(1/distance);
  const along=clamp((reach*reach+distance*distance-radius*radius)/(2*distance),-reach,reach);
  bend.subVectors(palm,origin).addScaledVector(direction,-bend.dot(direction));
  if(bend.lengthSq()<1e-8){
    bend.set(contact.side,0,0).applyQuaternion(actor.root.quaternion);
    bend.addScaledVector(direction,-bend.dot(direction));
  }
  palm.copy(origin).addScaledVector(direction,along)
    .addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,reach*reach-along*along)));
  if(actor.impactMark?.tick===actor.transition.tick)actor.impactMark.point.copy(palm);
}

function aimStrike(actor, f, partner, opponent, freshKnockdown, freight) {
  if (
    f.mode !== "attack" ||
    !partner ||
    !opponent ||
    f.outside !== opponent.outside ||
    ((opponent.mode==="down"&&!freshKnockdown)||["out", "dodge", "jump", "thrown"].includes(opponent.mode))
  )
    return;
  const move = moveAt(f.action,actor.rules);
  if (
    !move ||
    !["quick", "heavy", "flight"].includes(move.category) ||
    f.action==="spear"
  )
    return;
  if (f.action==="headbutt") return meetHead(actor,partner,f,opponent,move);
  const kneeDrive=risingKnee(f.action);
  const fittedKnee=actor.rules>=39 && actor.planted && kneeDrive;
  // Jumping Knee scores at tick 15. Its authored 14.4-tick wind-up used
  // to drop tracking during the last two quarter frames before contact.
  const wind=fittedKnee?Math.ceil(60*move.anticipationDuration)/60:move.anticipationDuration;
  const time=f.age/60-wind;
  // Never pull a missed swing onto a target who stepped in during recovery.
  if (!f.hit && time>=0) return;
  // The arm on a running clothesline has to open from the first step.
  const line = f.action==="rebound" || f.action==="stiff_arm";
  const lead = line ? .137 : actor.kickingSide ? move.anticipationDuration*.88 :
    Math.min(.148,move.anticipationDuration*.81);
  const kick=!!actor.kickingSide;
  const release = line && !opponent.guard ? .145 : actor.planted ? kick ? .144 : .098 : kick ? .157 : .113;
  // An opponent can walk into the end of the active window. Hold the
  // actual contact, even if the original wind-up finished several ticks ago.
  // Keep the struck arm on the brushed wrist during release. This only
  // affects the original attacker and grants no extra block frames.
  const deflected=f.hit && opponent.guardContact?.parry && opponent.guardContact.attacker===f.slot &&
    actor.transition.tick-opponent.guardContact.t<9;
  const touched = opponent.guard || deflected ? opponent.guardContact?.t : opponent.reaction?.t;
  const since = f.hit && touched != null ? Math.min(time,(actor.transition.tick-touched)/60) : time;
  // Finish the rotation before locking a wrist or ankle to the target.
  const approach=f.flight && launches[f.action]?ease(1+time/(move.anticipationDuration*(f.action==="comet_high_elbow"?.62:.42))):actor.turning ? ease(1+time/(move.anticipationDuration*.61)) : ease((time+lead)/lead);
  const tracking=actor.rules>=39 && actor.planted && !actor.runningStrike && !f.hit ?
    strikeApproach(move,f,opponent):1;
  const weight = tracking*approach*(1-ease((since-.021)/release));
  if (!weight) return;
  const dx = opponent.x - f.x,
    dz = opponent.z - f.z;
  const forward = dx * Math.sin(f.angle) + dz * Math.cos(f.angle),
    sideways = dx * Math.cos(f.angle) - dz * Math.sin(f.angle);
  if (
    forward < 0.12 ||
    Math.abs(sideways) > 0.62 ||
    (!f.hit && Math.hypot(dx,dz)>Math.min(reachLimit(move)+.36,
      strikeEnvelope(move,move.anticipationDuration,fighters[f.id].physics,f.feint,opponent.guard)+(line ? .48 : .12))) ||
    Math.hypot(dx, dz) > Math.min(2.65, move.maximumRange+.12)
  )
    return;
  const contact = actor.contacts[actor.strikeSide < 0 ? 0 : 1];
  const chain = actor.kickingSide ? contact?.leg : contact?.arm;
  const zone = contactZone(f.action);
  // The two rigs face one another. A right hook meets the defender's left hand.
  const guarded = deflected || (opponent.guard && Math.cos(opponent.angle - Math.atan2(-dx, -dz)) > 0.1);
  const kneeBlock=fittedKnee && guarded;
  const flyingBlock=actor.rules>=39 && guarded && f.action==="shining_wizard_kick";
  const frontBlock=guarded && f.action==="front_kick" && partner.guardRead?.lane==="ribs";
  if(frontBlock)actor.bracedKnee=actor.transition.tick;
  const guardSide = actor.strikeSide < 0 ? "right" : "left";
  // Block along the strike's own line. A low check lifts a shin while
  // a body guard drops the facing arm, leaving the other hand at the brow.
  let raisedShin=null;
  if (guarded && zone !== "head") {
    const brace = partner.contacts[actor.strikeSide < 0 ? 1 : 0];
    const low = zone === "leg";
    const shield = low ? brace?.leg : brace?.arm;
    if (shield) {
      // The speed limiter can retain last frame's fitted shield. Starting
      // from that position adds the same lift/drop again on every draw.
      if(partner.guardRead && low && brace.phase!=null)wrist.copy(brace.placed);
      else if(partner.guardRead && !low && shield.coverTick===actor.transition.tick){
        wrist.copy(shield.coverTip);
        if(kneeBlock && partner.guardRead.load<1){
          // While the guard is still rising, give the facing pose its
          // share of the wrist target instead of switching in one frame.
          shield.tip.getWorldPosition(goal);
          wrist.lerp(goal,1-partner.guardRead.load);
        }
      }
      else shield.tip.getWorldPosition(wrist);
      partner.root.worldToLocal(wrist);
      const load = ease((time+lead)/(.81*lead))*(1-ease((since-.045)/.18));
      const fit=partner.guardRead?load*partner.guardRead.load:load;
      wrist.y += (low ? .21 : -.345)*fit;
      wrist.z += (low ? .17 : .031)*fit;
      if(!low && kneeBlock){
        // Fold a long guard back toward the ribs as the knee comes up.
        partner.bones.chest.getWorldPosition(goal);
        partner.root.worldToLocal(goal);
        const check=clamp(wrist.z-goal.z-.207,0,.20)*fit;
        wrist.z-=check;
        wrist.y+=check*.54;
      }
      wrist.x += brace.side*(low ? .065 : .02)*fit;
      partner.root.localToWorld(wrist);
      pole.set(brace.side*.32,low?.04:-1,low?1:-.35).applyQuaternion(partner.root.quaternion);
      solveChain(shield,wrist,pole);
      if(low)raisedShin=shield;
    }
  }
  const bone = guarded
    ? (partner.bones[guardSide + (zone === "leg" ? "Shin" : "Hand")] ?? partner.bones.chest)
    : zone === "head"
      ? partner.bones.head
      : zone === "leg"
        ? (/^inside_/.test(f.action) ? partner.bones.rightShin : partner.bones.leftShin)
        : partner.bones.chest;
  if (!chain || !bone) return;
  if(!checkedShinTarget(palm,wrist,raisedShin,{rules:actor.rules,kick,guarded,zone}))bone.getWorldPosition(palm);
  const hook = f.action === "left_hook" || f.action === "right_hook";
  // The wrist, knee and ankle sit behind the contact surface. Leave
  // clearance for the closed hand, kneepad or heel and the rival's kit.
  const heel=f.action==="spinning_back_kick";
  // Keep the raised knee clear of the incoming wrist until the scored
  // frame. The approach uses the same lead speed as a rising knee.
  const front = flyingBlock ? .095+clamp(-time*60*.094,0,.24) :
    kneeBlock ? .067+clamp((Math.ceil(move.anticipationDuration*60)-f.age)*.075,0,.17) :
    guarded ? (hook ? .076 : .095) :
    kneeDrive ? .206+clamp((Math.ceil(60*move.anticipationDuration)-f.age)*.094,0,.135) : heel ? .21 : f.action==="rebound" ? .201 :
    line ? .133 : hook ? .129 : zone === "head" ? (actor.rules>=38 && actor.kickingSide && !f.flight ? .093 : .126) : actor.kickingSide ? .135 : .16;
  palm.x -= front * Math.sin(f.angle);
  palm.z -= front * Math.cos(f.angle);
  if (zone === "head" && !guarded) {
    const offset = actor.strikeSide * (hook ? 0.1 : 0.052);
    palm.x += offset * Math.cos(f.angle);
    palm.z -= offset * Math.sin(f.angle);
    if (hook) palm.y -= 0.065;
  }
  if (!guarded && (hook || f.action==="shovel_hook" || f.action==="arc_kick")) {
    const sweep = contact.side*(.22*(1-ease((time+lead)/lead))-.135*ease(time/.105));
    palm.x += sweep*Math.cos(f.angle);
    palm.z -= sweep*Math.sin(f.angle);
  }
  if ((f.action === "uppercut" || f.action==="running_uppercut") && !guarded) {
    palm.y += -.07 + .17*ease(time/.12) - .23*(1-ease((time+.095)/.095));
    palm.x -= .065*Math.sin(f.angle);
    palm.z -= .065*Math.cos(f.angle);
  }
  if (line && !guarded) {
    const sweep = .39 - (f.action==="rebound"?.46:.36)*ease((time+.077)/.077);
    palm.x += contact.side*sweep*Math.cos(f.angle);
    palm.z -= contact.side*sweep*Math.sin(f.angle);
    palm.y += f.action==="stiff_arm" ? .065 : .045;
  }
  if(f.action==="diving_forearm" && !guarded) {
    palm.y+=.14;
    palm.x-=contact.side*.07*Math.cos(f.angle);
    palm.z+=contact.side*.07*Math.sin(f.angle);
  }
  // The defender can now recoil independently of the attacking limb.
  // Tracking the face during recoil used to glue the fist to a moving head.
  if((actor.planted || f.flight || flyingBlock) && f.hit && !deflected) {
    const key=actor.transition.tick-f.age;
    const saved=actor.impactMark;
    if(!saved || saved.action!==f.action || Math.abs(saved.start-key)>.5 ||
        actor.transition.tick<saved.tick || saved.target!==f.target) {
      actor.impactMark={action:f.action,start:key,tick:actor.transition.tick,target:f.target,range:Math.hypot(dx,dz),point:palm.clone()};
      const profile=kick && standingDetail(actor,f);
      if(frontBlock)actor.impactMark.frontBlock=true;
      if(profile)actor.impactMark.fold={profile,remaining:f.duration-f.age,blocked:guarded};
    } else {
      // The glove and boot check at the first point of contact. The rival
      // is free to recoil without dragging the limb or the hips along.
      palm.copy(saved.point);
    }
  }
  const leave=ease((since-.017)/.082);
  if (f.hit && leave>0) {
    if (line && !guarded) {
      palm.x-=contact.side*.32*Math.cos(f.angle)*leave;
      palm.z+=contact.side*.32*Math.sin(f.angle)*leave;
    }
    const slip=leave*(actor.planted ? kick?.16:.153 : guarded?.115:kick?.072:.09);
    palm.x-=Math.sin(f.angle)*slip;
    palm.z-=Math.cos(f.angle)*slip;
  }
  if(actor.rules>=38 && f.hit && since<=.025 && weight>.95)actor.fittedStrike=chain;
  const elbow=f.action==="comet_high_elbow";
  const kneeStrike = /knee|wizard/.test(f.action);
  // Shining Wizard lands with a folded shin. Even the facing wrist can
  // sit beyond one thigh's reach. Carry the airborne hip toward the guard
  // with the same bounded transfer that already fits an uncovered target.
  if (actor.planted || f.flight || flyingBlock || (!guarded && (actor.kickingSide || f.action==="heavy" || line))) {
    const reach = Math.min(reachLimit(move),
      strikeEnvelope(move,move.anticipationDuration,fighters[f.id].physics,f.feint,actor.rules>=39 && guarded));
    // Fold out the correction on a whiff instead of snapping forward on the last windup tick.
    const available = f.hit ? 1 : ease((reach+.13-Math.hypot(dx,dz))/.15);
    if(fittedKnee){
      // A close target can be nearer than one thigh length. Leave the
      // support foot planted and brake only the excess forward travel.
      chain.upper.getWorldPosition(hip);
      actor.root.getWorldQuaternion(rootQ);
      transfer.subVectors(palm,hip).applyQuaternion(inverse.copy(rootQ).invert());
      const span=Math.sqrt(Math.max(0,chain.first**2-transfer.x**2-transfer.y**2));
      const room=clamp(span-transfer.z,0,.34);
      if(room>0)moveBase(actor,transfer.set(0,0,-room*weight*available));
      else shiftWeight(actor,contact,chain,palm,true,weight*available*ease(1+time/.078));
    }else if(frontBlock && actor.planted && chain.upper.getWorldPosition(hip).distanceTo(palm)<.80){
      // Make room for the shin against a close body shield. Leave the
      // support boot in place and keep the fitted boot on the forearm.
      const room=clamp(.80-hip.distanceTo(palm),0,.16);
      moveBase(actor,transfer.set(0,0,-room*weight*available));
    }else shiftWeight(actor,contact,chain,palm,kneeStrike || elbow,weight*available);
  }
  if(elbow) {
    // Keep the forearm folded across the collar through impact.
    chain.lower.getWorldPosition(wrist);
    palm.lerp(wrist,1-weight);
    aimAt(chain.upper,chain.lower,palm);
    chain.lower.getWorldPosition(wrist);
    pole.set(-contact.side*.74,.43,-.51).applyQuaternion(actor.root.getWorldQuaternion(rootQ));
    chain.tip.getWorldPosition(goal);
    aimAt(chain.lower,chain.tip,wrist.add(pole).lerp(goal,1-weight));
    // The elbow is the impact landmark. Preserve it while the final
    // anatomical pass limits the forearm about that planted joint.
    if(actor.rules>=39)chain.middleFixed=actor.transition.tick;
    return;
  }
  const insideStrike=flyingPunch(f.action) && f.hit && f.confirmed;
  if(actor.rules>=39 && (guarded || insideStrike) && !kick && since<=.021) {
    chain.upper.getWorldPosition(shoulder);
    const inner=jointReach(chain,0);
    if(shoulder.distanceTo(palm)<inner) {
      // A rushing strike can close inside the minimum elbow radius.
      // Keep the fold limit even when the receiver is already recoiling.
      meetSurface(actor,contact,bone,shoulder,inner,guarded?front:.195);
    }
  }
  const highReach=f.action==="high_punch" && f.confirmed;
  if(actor.rules>=39 && (highReach || hook || f.action==="check_hook" && f.returning) && !guarded && f.hit && since<=.021) {
    // A height mismatch or sidestep changes the near cheek. At full extension use its
    // measured normal rather than reaching for a fixed facing-plane offset.
    // This leaves the support boots and anatomical arm length unchanged.
    chain.upper.getWorldPosition(shoulder);
    const residual=shoulder.distanceTo(palm)-jointReach(chain,chain.first+chain.second);
    if(residual>.006) {
      bone.getWorldPosition(goal);
      if(actor.planted) {
        // Resolve the remaining high, glancing reach above the planted
        // pelvis. A small shoulder turn is preferable to another hip shift,
        // which lowers the body as the support leg reaches its own limit.
        const chest=actor.bones.chest;
        chest.getWorldPosition(joint);
        before.subVectors(shoulder,joint).normalize();
        after.subVectors(goal,joint).normalize();
        rotation.setFromUnitVectors(before,after);
        chest.getWorldQuaternion(world);
        rotation.multiply(world);
        const radius=shoulder.distanceTo(joint),distance=goal.distanceTo(joint);
        const reach=jointReach(chain,chain.first+chain.second)+.205;
        const cone=Math.acos(clamp((distance*distance+radius*radius-reach*reach)/
          Math.max(1e-8,2*distance*radius),-1,1));
        const turn=Math.max(0,before.angleTo(after)-cone);
        world.rotateTowards(rotation,Math.min(.24,turn));
        chest.quaternion.copy(chest.parent.getWorldQuaternion(inverse).invert()).multiply(world);
        chest.updateWorldMatrix(true,true);
        chain.upper.getWorldPosition(shoulder);
      }
      offset.subVectors(goal,shoulder).normalize();
      goal.addScaledVector(offset,-.177);
      palm.lerp(goal,ease(residual/.04));
      if(actor.impactMark?.tick===actor.transition.tick)actor.impactMark.point.copy(palm);
    }
  }
  if (kneeStrike) {
    if(actor.rules>=39 && kneeDrive && !guarded && f.hit && f.confirmed && since<=.021 &&
        (!actor.impactMark || actor.transition.tick===actor.impactMark.tick)){
      // Use the mark on later samples. Refitting against the recoiling
      // chest would move the knee a second time at the end of the hold.
      // A short thigh meets the ribs on an oblique normal. Rotate toward
      // the chest only enough to put the knee on its contact surface.
      chain.upper.getWorldPosition(hip);
      bone.getWorldPosition(goal);
      direction.subVectors(palm,hip).setLength(chain.first);
      if(wrist.copy(hip).add(direction).distanceTo(goal)>front)
        meetSurface(actor,contact,bone,hip,chain.first,front);
    }
    chain.lower.getWorldPosition(wrist);
    if(fittedKnee && weight<1){
      // Follow the thigh arc. A straight blend through the hip can
      // reverse the direction of the knee over a fraction of a tick.
      chain.upper.getWorldPosition(hip);
      before.subVectors(wrist,hip).normalize();
      after.subVectors(palm,hip).normalize();
      rotation.setFromUnitVectors(before,after);
      world.identity().slerp(rotation,weight*ease((time+lead)/(.86*lead)));
      palm.copy(before).applyQuaternion(world).multiplyScalar(chain.first).add(hip);
    }else palm.lerp(wrist,1-weight);
    aimAt(chain.upper,chain.lower,palm);
    chain.lower.getWorldPosition(wrist);
    pole.set(contact.side*.05,-.88,-.49).applyQuaternion(actor.root.getWorldQuaternion(rootQ));
    wrist.add(pole);
    if(fittedKnee && time<0){
      chain.tip.getWorldPosition(goal);
      wrist.lerp(goal,1-ease(weight*1.9));
    }
    aimAt(chain.lower,chain.tip,wrist);
    if(actor.rules>=39)chain.middleFixed=actor.transition.tick;
    if(actor.planted || actor.rules>=39)actor.kickTarget=actor.transition.tick;
    return;
  }
  if(actor.rules>=39 && f.confirmed && !deflected && actor.impactMark &&
      risingReleaseMove(f.action)) {
    // The hips still fit against the planted point above. Only the hand
    // takes the rising release arc, after it has left the contact surface.
    risingUppercutRelease(palm,since,f.angle,contact.side,f.action);
  }
  chain.tip.getWorldPosition(wrist);
  const detail=actor.rules>=39 && kick && !actor.turning && !actor.runningStrike && !f.flight && !f.airFrom && time<0
    ?kickChoreography(kickLane(f.action),zone,f.age/(60*move.anticipationDuration),time,contact.side,chain.first+chain.second):null;
  if (actor.kickingSide) actor.kickTarget = actor.transition.tick;
  // The long step can enter tracking just before impact. Its free swing
  // already includes the chamber, heel arc and family-specific offsets.
  // Blend from that fitted ankle instead of fetching the heel back under
  // the hip for a second chamber as the opponent comes into range.
  if (actor.kickingSide && time<0 && !launches[f.action] && !freight) {
    // Draw the boot through a folded chamber in the initial facing plane.
    // This avoids making the ankle orbit the hip during a spinning kick.
    const t = clamp(1+time/lead,0,1);
    const bend = Math.sin(Math.PI*t);
    const high = zone==="head";
    goal.set(contact.side*(.17+.23*bend),contact.ankle.y+(.33+(high?.19:0))*bend,
      .09+.21*bend);
    // Same chamber offsets as the free path; no adjustment at contact.
    if(detail){goal.x+=detail.x;goal.y+=detail.y;goal.z+=detail.z;}
    actor.root.localToWorld(goal);
    wrist.lerp(goal,ease(t/.38));
    // Apply the same curved approach at any range without displacing contact.
    traceKick(goal.set(0,0,0),f.action,contact.side,t);
    goal.applyQuaternion(actor.root.quaternion);
    palm.add(goal);
    wrist.add(goal);
  }
  // Keep some travel for the last frames. Blending a fully extended
  // free swing with an assisted one could touch the guard well before
  // the room had even opened the contact window.
  // A late, partial tracking signal is common on a missed step-in.
  // As extension finishes, aim at the wrist only if tracking has caught
  // up. Keep a finite blend interval even on fractional release samples.
  const align=freight ? ease(1-(1-tracking)/Math.max(.03,1-approach)) : 1;
  if (actor.planted && time<0) {
    const left=Math.ceil(move.anticipationDuration*60)-f.age;
    const stop=Math.min(.19,left*(f.action==="rebound"?.091:kick?.068:.058));
    const x=Math.sin(f.angle), z=Math.cos(f.angle);
    const leadBy=(wrist.x-palm.x)*x+(wrist.z-palm.z)*z;
    const trim=Math.max(0,(leadBy>0 ? leadBy*align : leadBy)+stop)*weight;
    wrist.x-=x*trim;
    wrist.z-=z*trim;
    palm.x-=x*stop;
    palm.z-=z*stop;
  }
  const chamberProfile=detail && zone!=="leg" && standingDetail(actor,f);
  const phase=chamberProfile || frontBlock ? f.age/Math.ceil(move.anticipationDuration*60) : 0;
  const aimY=palm.y;
  // Ease the aim correction into the final extension. The distance gate,
  // planted support, pre-impact stop and scored endpoint retain full weight.
  const blend=freight ? weight*align*ease((phase-.6)/.4) : weight;
  palm.lerp(wrist, 1 - blend);
  if(chamberProfile && (zone==="head" || frontBlock || f.action==="front_kick" || f.action==="side_kick")){
    const floor=actor.root.localToWorld(goal.copy(contact.ankle)).y;
    const lane=kickLane(f.action);
    if(zone==="head" && lane==="round"){
      // Keep the heel inside the turning knee through the chamber.
      actor.root.worldToLocal(palm);
      const chamber=ease(phase/.58)*ease((1-phase)/.34);
      palm.x*=1-.38*chamber;
      palm.y-=.155*chamber;
      palm.z+=.068*chamber;
      actor.root.localToWorld(palm);
    }
    // Keep the heel tucked below the knee until the front push opens.
    palm.y=frontBlock ? floor+(aimY-floor)*Math.pow(phase,1.46)
      : chamberHeight(palm.y,floor,aimY,phase,chamberProfile);
    if(!frontBlock && lane!=="round"){
      // A rising boot beside the hip forces the thigh up into the ribs.
      // Keep the heel below the knee until the hip has space to open.
      const bow=ease(phase/.49)*ease((1-phase)/.43)*(chain.first+chain.second);
      actor.root.worldToLocal(palm);
      palm.y-=bow*(lane==="drop"?.17:.245);
      palm.z+=Math.min(.265*bow,Math.max(0,forward-.32-palm.z));
      palm.y=Math.max(palm.y,contact.ankle.y);
      actor.root.localToWorld(palm);
    }
  }
  // The elbow opens out on a hook but stays under the fist on the
  // rising blows. Lead a round kick with the knee, then snap the shin
  // through to the fitted ankle target without changing its range.
  const uppercut = !kick && f.action.endsWith("uppercut");
  const curling = !kick && f.action.endsWith("hook");
  const straight = !kick && /^(jab|combo|heavy)$|_(punch|cross)$/.test(f.action);
  const lane = kick && !actor.turning && actor.planted ? kickLane(f.action) : null;
  const chamber = Math.sin(Math.PI*approach);
  const opening = lane==="round" || lane==="wheel" ? .36 : lane==="snap" ? -.15 : 0;
  const lateral = kick ? .42+opening*chamber : uppercut ? .48 : straight ? .72 : 1;
  const rise = kick ? .56 : line ? .19 : f.action==="diving_forearm" ? -.12 :
    curling ? -.62+.76*weight : uppercut ? -.98 : -.62;
  pole.set(contact.side*lateral+(detail?.poleX??0),rise+(detail?.poleY??0),(kick?1:-.3)+(detail?.poleZ??0));
  if(chamberProfile || frontBlock)chamberPole(actor,chain,palm,contact.side,phase,chamberProfile,frontBlock);
  pole.applyQuaternion(actor.root.getWorldQuaternion(rootQ));
  if(["split_boot_kick","blue_ridge_kick","cascade_kick","faultline_kick"].includes(f.action)||actor.rules>=39 && f.action==="runway_kick") {
    // Both soles arrive in the same body plane, a boot width apart.
    const pair=actor.contacts[actor.strikeSide<0?1:0]?.leg;
    if(pair) {
      const lateral=contact.side*.105*weight;
      goal.copy(palm);
      palm.x+=Math.cos(f.angle)*lateral;
      palm.z-=Math.sin(f.angle)*lateral;
      goal.x-=Math.cos(f.angle)*lateral;
      goal.z+=Math.sin(f.angle)*lateral;
      pair.tip.getWorldPosition(wrist);
      // Preserve the already blended free-leg offset during the approach.
      goal.lerp(wrist,1-weight);
      const second=goal.clone(),bend=pole.clone();
      bend.x-=contact.side*.84*Math.cos(f.angle);
      bend.z+=contact.side*.84*Math.sin(f.angle);
      solveChain(chain,palm,pole);
      solveChain(pair,second,bend);
      return;
    }
  }
  solveChain(chain, palm, pole);
  if (straight || uppercut || curling) {
    // Rotate around the actual forearm axis after IK. The fist turns over
    // in the final extension while the wrist stays at the recorded contact.
    direction.subVectors(chain.tip.getWorldPosition(end),chain.lower.getWorldPosition(joint)).normalize();
    const roll = uppercut ? -.20 : curling ? .14 : .34;
    rotation.setFromAxisAngle(direction,contact.side*roll*approach*weight);
    chain.tip.getWorldQuaternion(world).premultiply(rotation);
    chain.tip.quaternion.copy(chain.tip.parent.getWorldQuaternion(inverse).invert()).multiply(world);
  } else if ((lane==="drive" || lane==="snap") && !kneeDrive && zone!=="leg" && contact.footRest) {
    // Present the sole on a driving boot. Limit flexion relative to the
    // authored ankle so a high target cannot fold it through the shin.
    sole.setFromAxisAngle(acrossAxis,-1.27).premultiply(rootQ).multiply(contact.footRest);
    rotation.copy(chain.tip.parent.getWorldQuaternion(inverse).invert()).multiply(sole);
    chain.tip.quaternion.rotateTowards(rotation,weight*.32);
  }
  // A retreating guard meets a short hook part way. Use the actual wrist
  // separation and the blocker's own bend plane, leaving room for gloves.
  if(actor.rules>=38 && guarded && hook && f.hit && !deflected && since<=.025) {
    const shield=partner.contacts[actor.strikeSide<0?1:0].arm;
    shield.tip.getWorldPosition(wrist);
    chain.tip.getWorldPosition(goal);
    const gap=goal.distanceTo(wrist);
    if(gap>.112) {
      shield.lower.getWorldPosition(pole);
      shield.upper.getWorldPosition(ideal);
      pole.sub(ideal);
      wrist.lerp(goal,Math.min(.14,gap-.101)/gap);
      solveChain(shield,wrist,pole);
    }
  }
}

function ease(value) {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}
export function throwPose(pivot, family, u, receiver) {
  const load = Math.sin(Math.PI * clamp(u / 0.36, 0, 1));
  const rise = ease((u - 0.13) / 0.42);
  const fall = ease((u - 0.6) / 0.4);
  const lift = rise * (1 - fall);
  const roll = family === "turn" ? 1 : family === "arch" ? -0.42 : 0.16;
  if (receiver) {
    const height = { arch: 1.03, lift: 1.14, turn: 0.81, drop: 0.48 }[family];
    pivot.position.y = -0.09 * load + height * lift + 0.13 * fall;
    pivot.rotation.x =
      0.25 * load -
      { arch: 2.6, lift: -0.12, turn: 1.13, drop: 0.78 }[family] * lift -
      Math.PI / 2 * fall;
    pivot.rotation.z = roll * 0.7 * lift;
    pivot.rotation.y = roll * 0.48 * lift;
  } else {
    pivot.position.y =
      -0.09 - 0.15 * load + 0.06 * lift - 0.13 * Math.sin(fall * Math.PI);
    pivot.rotation.x =
      0.27 * load +
      (family === "arch" ? -0.52 : 0.19) * lift +
      0.26 * Math.sin(fall * Math.PI);
    pivot.rotation.y = roll * 0.59 * lift;
    pivot.rotation.z = -roll * 0.16 * lift;
  }
}

// Keep the guard inside the wrestler's own sight line. Pole directions keep
// the elbows down and out while the wrists track the head through a slip.
export function shapeGuard(actor, f, weight) {
  if(actor.rules>=39 && f.mode==="stun" && !f.guard && !f.wire && !f.eliminated && !actor.planted && f.reaction && weight>0){
    const age=actor.transition.tick-f.reaction.t;
    actor.root.getWorldQuaternion(rootQ);
    for(const {side,arm} of actor.contacts){
      if(!arm)continue;
      const step=recoveryStep(f.reaction,age,side,actor.motion.lead,f.angle,f.duration);
      const target=protectiveTarget(f.reaction,side,step.protect*weight);
      if(!target||!actor.bones[target.bone])continue;
      actor.bones[target.bone].getWorldPosition(palm);actor.root.worldToLocal(palm);
      palm.x+=target.x;palm.y+=target.y;palm.z+=target.z;
      actor.root.localToWorld(palm);arm.tip.getWorldPosition(wrist);
      palm.lerp(wrist,1-target.weight);
      pole.set(side*.42,-.85,-.24).applyQuaternion(rootQ);
      solveChain(arm,palm,pole);
    }
    return;
  }
  const read=actor.guardRead;
  // A released tap can finish brushing the wrist without extending the
  // simulation's block window. Fade back to the fighter's own stance.
  const covering=f.guard || read?.evade;
  const release=covering?0:read?.load??0;
  if ((!covering && !["ready", "attack", "taunt"].includes(f.mode)) ||
      f.salute || f.exploring || !actor.bones.head || weight <= 0) return;
  const style = actor.motion;
  const attack = f.mode === "attack";
  if (attack && (!["quick", "heavy"].includes(moveAt(f.action,actor.rules)?.category) || /headbutt|head_bop|spear/.test(f.action))) return;
  const block = f.guardContact ? actor.transition.tick - f.guardContact.t : 20;
  const brush = f.guardContact?.parry && block>=0 && block<14 ?
    Math.sin(Math.PI*block/14) : 0;
  actor.root.getWorldQuaternion(rootQ);
  for (const { side, arm } of actor.contacts) {
    if (!arm) continue;
    const returning = attack && actor.strikeSide===side && !actor.kickingSide;
    const tuck = returning && actor.planted ?
      ease((f.age/60-moveAt(f.action,actor.rules).anticipationDuration-.126)/.182) : 0;
    if (returning && !tuck) continue;
    const lead = side === style.lead;
    const guard = covering ? 1 : style.guard+(1-style.guard)*release;
    const recoil = f.guard && side === -f.guardContact?.side && block >= 0 && block < 13
      ? Math.sin(Math.PI * block / 13) * 0.11 * f.guardContact.force : 0;
    const reach = arm.first + arm.second;
    actor.bones.head.getWorldPosition(palm);
    actor.root.worldToLocal(palm);
    palm.x += side * (covering ? 0.118 : 0.158 + style.width * 0.23);
    palm.y += (-0.34 + guard * 0.245 + (lead ? 0.035 : -0.018) +
      0.024 * style.breath + 0.041 * style.pulse * side) * reach;
    palm.z += (covering ? 0.295 : lead ? 0.225 + 0.055 * style.accent : 0.185) * reach - recoil;
    if(!returning && !f.guard && actor.handStyle!=null)
      posture(palm,actor.handStyle,side,lead,actor.transition.tick,actor.effort??0);
    if(release){
      palm.x-=side*(.04+style.width*.23)*release;
      palm.z+=(lead?.07-.055*style.accent:.11)*reach*release;
    }
    if(read)guardHand(palm,read,side);
    if(actor.sparring)sparringHand(palm,actor.sparring,lead,side);
    if(actor.guardPhrase)guardWrist(palm,actor.guardPhrase,side);
    const detail=attack&&!returning?standingDetail(actor,f):null;
    if(detail)balanceHand(palm,detail,side,actor.strikeSide,f,
      Math.ceil(moveAt(f.action,actor.rules).anticipationDuration*60),reach);
    if (actor.turning) {
      // Keep both hands on their own side of the ribs while the back
      // faces the opponent. World-facing guards used to cross the spine.
      actor.bones.head.getWorldPosition(wrist);
      actor.root.worldToLocal(wrist);
      palm.sub(wrist).applyAxisAngle(UP,actor.supportYaw).add(wrist);
    }
    if (brush && side===-f.guardContact.side) {
      palm.x+=side*.19*brush;
      palm.y+=.066*brush;
      palm.z+=.115*brush;
    }
    actor.root.localToWorld(palm);
    arm.tip.getWorldPosition(wrist);
    palm.lerp(wrist, 1 - weight * (returning ? tuck*.93 : covering ? 1 : attack ? 0.89 : 0.93));
    pole.set(side * (0.28 + style.width), -1, -0.34);
    if(actor.timing&&!read?.load){
      if(detail&&actor.kickingSide===side)supportKickGuard(arm,palm,side,rootQ);
      else if(f.mode==="ready"||detail&&actor.kickingSide)guideRaisedGuard(arm,palm,pole);
    }
    if(read && read.side===side){
      if(["shell","temple","roof"].includes(read.lane))pole.x+=side*.58*read.load;
      if(["ribs","elbow"].includes(read.lane))pole.x-=side*.24*read.load;
    }
    if(actor.turning)pole.applyAxisAngle(UP,actor.supportYaw);
    pole.applyQuaternion(rootQ);
    // A partially returned wrist still belongs to the underlying pose.
    // Snapping to a full guard here can flip the elbow in one tick.
    const recovering=actor.timing&&f.mode==="ready"&&!read?.load&&weight<1;
    if(recovering)recoverGuardPole(arm,palm,pole,weight);
    solveChain(arm, palm, pole, null, recovering);
    if(read && (read.lane==="ribs" || read.lane==="elbow")){
      arm.coverTick=actor.transition.tick;
      arm.tip.getWorldPosition(arm.coverTip??=new Vector3());
    }
  }
}

function chamberPole(actor,chain,tip,side,phase,profile,frontBlock=false){
  chain.upper.getWorldPosition(hip);
  direction.subVectors(tip,hip).normalize().applyQuaternion(inverse.copy(actor.root.quaternion).invert());
  guideKnee(pole,side,phase,direction,profile,frontBlock);
}

const releaseDelay=.15,descent=.19;
// A seek may start after the contact pose has gone. Use the original
// scored tick, never the first draw of a guard or recoil on this client.
function freightDescent(actor,foot,f,frame){
  if(!frame || !f || !freightHinge(actor,foot) || !standingDetail(actor,f))return null;
  const left=f.duration-f.age;
  if(!(left>0 && left<60*descent))return null;
  const move=moveAt(f.action,actor.rules);
  // A free swing only needs to level its sole after the window closes.
  if(!f.hit)return f.age>=Math.floor(contactEnd(move)*60)+1 ? "ordinary" : null;
  const result=visibleStrikeResult(frame,f);
  if(!result || (result.outcome!=="hit" && result.outcome!=="block") ||
      !Number.isSafeInteger(result.t))return null;
  const elapsed=frame.tick-result.t,age=result.t-f.actionStartedAt;
  if(elapsed<2 || Math.abs(f.age-age-elapsed)>1e-4 ||
      strikeWindow(move,age)!=="active")return null;
  if(left+elapsed<60*(releaseDelay+descent))return "late";
  // Never treat a later check as an on-time score on stale replay data.
  const rival=frame.players[f.target];
  const touched=result.outcome==="hit" ? rival.reaction?.t : rival.guardContact?.t;
  if(touched>result.t && touched<=frame.tick && strikeWindow(move,touched-f.actionStartedAt)==="active")return null;
  return "ordinary";
}

// Fold back from the actual point of contact. Blending straight into the
// unrestricted leg swing produced a second outward kick and a buried heel.
function recoverKick(actor,tick,f,frame) {
  const foot=actor.contacts[actor.kickingSide<0?0:1];
  const leg=foot.leg;
  const {action,age}=actor.transition;
  const mark=actor.impactMark;
  const out=mark ? (tick-mark.tick)/60 : age/60-moveAt(action,actor.rules).anticipationDuration;
  const kneeStrike=risingKnee(action);
  const fold=ease((out-.035)/.19);
  const recovery=freightDescent(actor,foot,f,frame);
  const left=recovery==="late" ? f.duration-f.age : 0;
  const land=left ? ease(1-left/(60*descent)) : ease((out-releaseDelay)/descent);
  actor.root.getWorldQuaternion(rootQ);
  leg.tip.getWorldPosition(goal);
  ideal.copy(foot.ankle);
  // Land at the same compact width and stagger as the resting stance.
  const still=left ? 1-actor.motion.travel : 0;
  ideal.z+=foot.side*actor.motion.stagger*(1-.14*still);
  ideal.x+=foot.side*actor.motion.width*(1-.55*still);
  actor.root.localToWorld(ideal);
  if (mark && kneeStrike && !mark.boot) mark.boot=goal.clone();
  if (mark && fold>0) {
    const zone=contactZone(action);
    wrist.set(foot.side*.24,zone==="head"?.78:zone==="leg"?.34:.57,.33);
    actor.root.localToWorld(wrist);
    // The tucked heel clears the returning knee before the boot lands.
    goal.lerpVectors(mark.boot??mark.point,wrist,fold);
    if(actor.turning && action!=="spinning_back_kick") {
      const sweep=foot.side*.21*Math.sin(Math.PI*fold);
      goal.x+=sweep*Math.cos(actor.root.rotation.y);
      goal.z-=sweep*Math.sin(actor.root.rotation.y);
    }
  }
  pole.set(foot.side*(.36-.27*land),.54*(1-land),1);
  if(mark?.fold && fold>0 && land<1){
    const {profile,remaining,blocked}=mark.fold;
    foldHeel(wrist.set(0,0,0),pole,profile,action,foot.side,tick-mark.tick,remaining,
      leg.first+leg.second,blocked);
    // A straight line back through the hip folds the lower leg over
    // the thigh. Drop the shin around the knee before drawing it in.
    if(contactZone(action)==="head" || action==="front_kick" || action==="side_kick") {
      const arc=Math.sin(Math.PI*ease((tick-mark.tick-2)/17));
      const radius=(leg.first+leg.second)*(blocked?.24:.29)*arc;
      const room=offset.subVectors(mark.boot??mark.point,goal).applyQuaternion(inverse.copy(rootQ).invert()).z;
      wrist.z+=Math.min(radius,Math.max(0,room*.76));
      wrist.y-=radius*.77;
      wrist.x+=foot.side*radius*.38;
    }
    // When descent overlaps the fold, lower first and draw back around
    // the knee. The plant blend below makes forward travel quadratic.
    // Only use the space between this heel and its landing point.
    if(left){
      const ahead=offset.subVectors(goal,ideal).applyQuaternion(inverse.copy(rootQ).invert()).z+wrist.z;
      wrist.z+=Math.max(0,ahead)*land;
    }
    goal.add(wrist.applyQuaternion(rootQ));
  }
  if (land>0) goal.lerp(ideal,land);
  if (!actor.turning && goal.y>=ideal.y && !land && !(mark && fold)) return;
  goal.y=Math.max(ideal.y,goal.y);
  if(mark?.fold && contactZone(action)!=="leg" && fold && land<1){
    chamberPole(actor,leg,goal,foot.side,1-(tick-mark.tick-2)/14,mark.fold.profile,mark.frontBlock);
  }
  if (actor.turning) {
    // The bend plane follows the hip around the pivot. A fixed forward
    // pole makes the heel fold toward the chest when the hips reverse.
    const reverse=(1-Math.cos(actor.supportYaw))*.5;
    pole.y-=1.52*reverse;
    pole.applyAxisAngle(UP,actor.supportYaw);
  }
  pole.applyQuaternion(rootQ);
  if(actor.rules>=39 && kneeStrike && mark && fold<1){
    // Start returning from the fitted bend, then turn toward the
    // landing pole as the heel folds. The boot goal stays unchanged.
    leg.lower.getWorldPosition(wrist);
    leg.upper.getWorldPosition(hip);
    pole.lerp(wrist.sub(hip).normalize(),1-ease(fold*1.8));
  }
  solveChain(leg,goal,pole);
  if (action==="spinning_back_kick") {
    const lift=ease((goal.y-ideal.y)/.69);
    sole.setFromAxisAngle(acrossAxis,1.94).premultiply(rootQ).multiply(foot.footRest);
    rotation.copy(leg.lower.getWorldQuaternion(inverse).invert()).multiply(sole);
    leg.tip.quaternion.slerp(rotation,lift);
  }
  // Leave room for the toe. Scale the leveling height with this boot's
  // resting ankle clearance, independently of the return trajectory.
  const levelHeight=recovery ? Math.max(.19,3*foot.ankle.y) : .19;
  const flatten=1-ease((goal.y-ideal.y)/levelHeight);
  if (flatten>0) {
    rotation.copy(leg.lower.getWorldQuaternion(inverse).invert()).multiply(rootQ).multiply(foot.footRest);
    leg.tip.quaternion.slerp(rotation,flatten);
  }
  return recovery ? flatten : 0;
}

// A rising knee is driven around the hip. Re-aiming the ankle at its
// previous solved position before fitting the knee flips the bend plane
// at fractional playback rates. The other foot still uses both limiters.
function drivesKnee(actor,foot){
  return actor.rules>=39 && actor.planted && actor.kickingSide===foot.side && risingKnee(actor.transition.action);
}

// Near full extension a small target change can flip the IK bend plane.
// Limit angular travel in joint space so neither link changes length.
export function followKick(actor,tick,f,frame) {
  const dt = tick - (actor.kickTick ?? -1);
  for (const foot of actor.contacts) {
    if (!foot.leg) continue;
    const { upper, lower } = foot.leg;
    if (actor.kickTarget!==tick && dt > 0 && dt <= 4 && actor.kickingSide === foot.side && foot.lastThigh &&
        !drivesKnee(actor,foot)) {
      upper.quaternion.copy(foot.lastThigh.rotateTowards(upper.quaternion, 0.245 * dt));
      lower.quaternion.copy(foot.lastShin.rotateTowards(lower.quaternion, 0.32 * dt));
      upper.updateWorldMatrix(true, true);
    }
    (foot.lastThigh ??= new Quaternion()).copy(upper.quaternion);
    (foot.lastShin ??= new Quaternion()).copy(lower.quaternion);
  }
  const weight=actor.planted && actor.kickingSide ? recoverKick(actor,tick,f,frame) : 0;
  actor.kickTick = tick;
  return weight;
}

// An interruption may switch from an airborne kick to a planted stance in
// one tick. Follow the old tip in world space, then re-solve the triangle
// so the correction cannot change bone lengths. Never smooth across a seek.
export function followThrough(actor, tick) {
  const dt = tick - actor.tipTick;
  const follow = dt > 0 && dt <= 4;
  const paired=actor.rules>=39 && (actor.transition.mode==="throw" || actor.transition.mode==="thrown");
  actor.root.getWorldQuaternion(rootQ);
  for (const c of actor.contacts) {
    for (const chain of [c.arm, c.leg]) {
      if (!chain) continue;
      const foot = chain === c.leg;
      const last = chain.tipPosition ??= new Vector3();
      // Keep the previous solved wrist until the paired elbow fit is
      // finished. The normal follow-through pass precedes that fit.
      if(!foot && actor.rules>=39 && actor.transition.action==="aerial_elbow" && dt!==0){
        chain.diveSample=follow?tick:null;
      }
      if(!foot && follow && chain.diveSample===tick){
        (chain.diveWrist??=new Vector3()).copy(last);
        chain.diveStep=dt;
      }
      // A receiver can target the thrower's arm before the second hand
      // solve. Repeating a tick must use the same incoming reach limit,
      // even though finishContacts has replaced last with the solved tip.
      if(paired && dt!==0){
        if(follow){
          (chain.loadFrom??=new Vector3()).copy(last);
          chain.loadTick=tick;
          chain.loadStep=dt;
        }else chain.loadTick=null;
      }
      const repeat=paired && dt===0 && chain.loadTick===tick;
      const origin=repeat?chain.loadFrom:last;
      const step=repeat?chain.loadStep:dt;
      chain.tip.getWorldPosition(goal);
      const running = actor.transition.action === "rebound" || actor.transition.action === "stiff_arm";
      const speed = foot ? .226 : running ? .248 : .235;
      if ((follow||repeat) && !(foot && drivesKnee(actor,c)) && chain!==actor.fittedStrike &&
          origin.distanceToSquared(goal) > (step * speed) ** 2) {
        const limit = step * speed;
        goal.lerp(origin, 1 - limit / goal.distanceTo(origin));
        chain.lower.getWorldPosition(pole);
        chain.upper.getWorldPosition(ideal);
        pole.sub(ideal);
        if (pole.lengthSq() < .001)
          pole.set(c.side, foot ? 0 : -.6, foot ? 1 : -.3).applyQuaternion(rootQ);
        if (foot) chain.tip.getWorldQuaternion(turnTip);
        solveChain(chain, goal, pole);
        // A palm follows the forearm. Holding a world-space hand orientation
        // across repeated IK corrections used to accumulate a broken wrist.
        if (foot) {
          chain.tip.quaternion.copy(chain.lower.getWorldQuaternion(inverse).invert()).multiply(turnTip);
          if (c.phase == null) {
            const rest = actor.rest.get(chain.tip);
            const bend = rest.angleTo(chain.tip.quaternion);
            if (bend > .55) chain.tip.quaternion.rotateTowards(rest,bend-.55);
          }
        }
      }
      chain.tip.getWorldPosition(last);
    }
  }
  actor.tipTick = tick;
}

// Final contacts win over transition smoothing. Clamp the remaining authored
// limbs anatomically, then remember the solved tips for the next frame.
export function finishContacts(actor,tick,f,soleWeight=0) {
  const profile=f && standingDetail(actor,f);
  const punching=profile?.load && !/slap|chop/.test(f.action);
  for(const c of actor.contacts)for(const chain of [c.arm,c.leg]) {
    if(!chain)continue;
    chain.tip.getWorldPosition(goal);
    chain.lower.getWorldPosition(pole).sub(chain.upper.getWorldPosition(ideal));
    if(chain.middleFixed===tick) {
      if(chain.diveSample===tick && actor.transition?.action==="aerial_elbow"){
        // A positional interpolation can cross the elbow and invert the
        // forearm. Swing about the fixed elbow without moving the contact.
        chain.lower.getWorldPosition(ideal);
        direction.subVectors(chain.diveWrist,ideal).normalize();
        after.subVectors(goal,ideal).normalize();
        const angle=direction.angleTo(after),limit=.52*chain.diveStep;
        if(angle>limit){
          rotation.setFromUnitVectors(direction,after);
          turnTip.identity().slerp(rotation,limit/angle);
          goal.copy(ideal).addScaledVector(direction.applyQuaternion(turnTip),chain.second);
          aimAt(chain.lower,chain.tip,goal);
          chain.lower.getWorldPosition(pole).sub(chain.upper.getWorldPosition(ideal));
          chain.tip.getWorldPosition(goal);
        }
      }
      // A knee/elbow is the contact landmark. Limit the distal link about
      // that landmark rather than re-solving the whole limb from its tip.
      chain.lower.getWorldPosition(ideal);
      direction.copy(pole).normalize();after.subVectors(goal,ideal).normalize();
      const angle=Math.acos(clamp(direction.dot(after),-1,1));
      const limited=clamp(angle,chain.limits.min,chain.limits.max);
      if(Math.abs(limited-angle)>1e-7) {
        floorTangent.set(c.side,chain===c.arm?-.6:0,chain===c.arm?-.3:1)
          .applyQuaternion(actor.root.getWorldQuaternion(rootQ));
        if(projectBend(bend,direction,after,floorTangent)){
          goal.copy(ideal).addScaledVector(direction,Math.cos(limited)*chain.second)
            .addScaledVector(bend,Math.sin(limited)*chain.second);
          aimAt(chain.lower,chain.tip,goal);
        }
      }
    } else solveChain(chain,goal,pole);
    if(chain===c.arm) {
      if(profile?.load && c.side===actor.strikeSide && chain.middleFixed!==tick)fitForearm(chain,f,tick);
      // Bound flexion, retaining forearm pronation for a flat palm post.
      // A whole-quaternion cap incorrectly treated that twist as a bend.
      const finger=actor.bones[c.side<0?"leftMiddle1":"rightMiddle1"];
      if(finger) {
        chain.tip.getWorldPosition(ideal);
        direction.subVectors(ideal,chain.lower.getWorldPosition(goal)).normalize();
        finger.getWorldPosition(goal).sub(ideal).normalize();
        const angle=Math.acos(clamp(direction.dot(goal),-1,1));
        // A closed hand lines up with the forearm. Leave open palms free
        // for posts, grips and slaps, and taper into the resting guard.
        const limit=punching && actor.strikeSide===c.side ?
          1.65-1.35*ease(f.age/4)*ease((f.duration-1-f.age)/6):1.65;
        if(angle>limit) {
          floorTangent.set(c.side,-.6,-.3).applyQuaternion(actor.root.getWorldQuaternion(rootQ));
          if(projectBend(bend,direction,goal,floorTangent)){
            goal.copy(ideal).addScaledVector(direction,Math.cos(limit)*.1)
              .addScaledVector(bend,Math.sin(limit)*.1);
            aimAt(chain.tip,finger,goal);
          }
        }
      }
    }
    chain.tip.getWorldPosition(chain.tipPosition??=new Vector3());
  }
  // The next endpoint must still follow the authored IK path. Feeding a
  // corrected axial rotation back into followKick changes duck clearance.
  if(actor.rules>=39)for(const foot of actor.contacts){
    rememberSolvedLeg(foot);
    if(foot.leg && f?.mode==="attack" &&
      (f.flight && !f.flight.finish || actor.kickingSide===foot.side && !f.airFrom))
      fitKnee(actor,foot,tick,actor.bracedKnee===tick || actor.impactMark?.frontBlock ||
        drivesKnee(actor,foot) || profile);
    // Any other pose inherits its knee side from the incoming pose.
    // A knee left behind the hip-to-ankle line is refit anatomically.
    else if(foot.leg)correctKneeSide(actor,foot,tick);
    // The fitted hinge sets the instep relative to the shin. Level the
    // returning sole in its final frame, preserving the solved ankle.
    if(soleWeight && freightHinge(actor,foot)){
      const {lower,tip}=foot.leg;
      actor.root.getWorldQuaternion(rootQ);
      rotation.copy(lower.getWorldQuaternion(inverse).invert()).multiply(rootQ).multiply(foot.footRest);
      tip.quaternion.slerp(rotation,soleWeight);
    }
  }
  actor.tipTick=tick;
}
const turnTip = new Quaternion();
