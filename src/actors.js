import {releaseHistory} from "./surface-history.js";
import {freeClimb} from "./support-map.js";
import {sparring} from "./sparring.js";
import {browDelivery} from "./strike-delivery.js";
import {attackEntryPose,guardBreakPose} from "./combat-entry.js";
import {updatePivot,pivotPose} from "./pivot-support.js";
import {landingPose} from "./movement-dynamics.js";
import {skidPose,kineticJumpPose} from "./kinetic-movement.js";
import {royalRole} from "./royal-card.js";
import {fitCirclet} from "./regalia.js";
import {fitFibres} from "./filaments.js";
import {studio} from "./ultra.js";
// Drive the original skinned meshes from match state, including the receiver of each throw.
import {fitMondoWrap} from "./reference-kit.js";
import {releasePose as breakfallPose} from "./breakfall.js";
import { fitClawGear } from "./claw-gear.js";
import {configureJoints} from "./joint-constraints.js";
import {objectBody,objectHands} from "./object-pose.js";
import * as T from "three";
import {loadActorSources} from "./actor-sources.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { turningKick, runningLine, risingKnee, flyingPunch } from "./drive-pose.js";
import {flightPose,airborneLimb,springPose} from "./flight-pose.js";
import { groundedStrike, strikeBase } from "./strike-base.js";
import { loadStrike, strikeLimb, splashLimb } from "./strikes.js";
import {matMotion} from "./mat-pose.js";
import { matBody, matPhase, matSupport, reachBody, elbowBody, splashBody } from "./matwork.js";
import { tieUp, lowPose, fallLimb } from "./grappling.js";
import { lowThrow } from "./chain.js";
import {guardMotion,guardBody} from "./guard-motion.js";
import {shoulderLine,guardPhrase} from "./fight-performance.js";
import { strikeRhythm } from "./rhythm.js";
import { crossing, crossingHeight } from "./running.js";
import {ropeTravel,ropeArmVector} from "./rope-travel-pose.js";
import {cornerClimb,cornerTakeoffHeight} from "./paired-motion.js";
import {beginCornerDismount,beginCornerInterruption,cornerDismountActive,cornerInterruptionHeight} from "./corner-dismount.js";
import {cornerThreat,cornerThreatArm} from "./corner-threat.js";
import { pressPhase, pressBody, pressLimb } from "./press-pose.js";
import {fitTeeth} from "./face-rig.js";
import { expression, groom } from "./closeup.js";
import { articulate } from "./anatomy.js";
import { fitPads } from "./ring-gear.js";
import { bindAthlete, updateAthlete } from "./athlete.js";
import {fitRingwear} from "./ringwear.js";
import { landingSoreness } from "./house.js";
import {variationPose} from "./variation-pose.js";
import {blendFor,strikes,throws} from "./spotbook.js";
import { contactPose } from "./response.js";
import {recoveryStep} from "./contact-recovery.js";
import {supportCollapse} from "./strike-fall.js";
const fallYawAxis=new T.Vector3(0,1,0), fallYaw=new T.Quaternion();
import { solveChain, bindContacts, plantFeet, shapeGuard, throwPose } from "./contact.js";
import { motion, movement, handAccent, recoveryPose, smooth } from "./motion.js";
import {ordinaryGait,gaitTurn,regionalLegLoad} from "./athletic-motion.js";
import {comboTransitionTicks,explicitStrikeHandoff} from "./combo-transition.js";
import {keepStrikeSupport,runningSupport,skiddingSupport} from "./strike-handoff.js";
import {weaveReturnSource} from "./weave-support.js";
import { pivotKick, legLoad } from "./footwork.js";
import { loadInside } from "./tie-pose.js";
import { fitCrown } from "./landing-pose.js";
import { releasePose, groundGather } from "./rack-pose.js";
import { baseOfLift, bridgeBase, releaseArms } from "./hoist.js";
import {slamMotion,yieldSpine,breakfallLimb} from "./slam-motion.js";
import { throwStage, finishPose, shoulderDescent, shoulderRelease } from "./performance.js";
import { applyThrowAccent, strikeShape } from "./movebook.js";
import { throwFamily } from "./simulation.js";
import { fighters, moveAt, venues } from "./league.js";
const heightOf=(role,base)=>role==="king"?2.14:role==="queen"?2.01:base;
const ringHeight=f=>heightOf(royalRole(f.design),fighters[f.id].physics.standingHeightM);
import { bindFingerPoses, applyFingerCurl } from "./heritage/handPose.js";
import { fitBodyVolume } from "./heritage/fitBodyVolume.js";
import { fitWrestlingBootLast } from "./heritage/bootLast.js";
import { attachWrestlingBootUppers } from "./heritage/bootUpper.js";
const v = new T.Vector3(),
  q = new T.Quaternion(),
  r = new T.Quaternion(),
  delta = new T.Quaternion();
export async function loadActor(id, creation = null) {
  const {gltf,skin,hair,reference}=await loadActorSources(id,creation);
  return buildActor(id, gltf.scene, { skin, hair, creation, reference });
}

// Use the same fitted rig in the arena and in headless contact measurements.
export function buildActor(id, source, { skin = null, hair = null, creation = null, reference = null } = {}) {
  const f = fighters[id];
  const root = new T.Group(),
    pivot = new T.Group(),
    body = clone(source),
    bones = {},
    skeletons = new Set();
  let released = false;
  root.add(pivot);
  pivot.add(body);
  body.traverse((o) => {
    if (o.isSkinnedMesh) {
      skeletons.add(o.skeleton);
      o.material = o.material.clone();
      o.material.map = o.material.name === "hair" ? hair : skin;
      o.material.roughness = 0.77;
      o.material.metalness = 0;
      o.material.color.set(o.material.name === "hair" ? 0x8b786c : 0xffffff);
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
    if (o.isBone) bones[o.name] = o;
  });
  body.updateMatrixWorld(true);
  let hairMotion,hairMesh;
  const role=royalRole(creation);
  const originals = new Map();
  const owned = [],
    surfaces = [];
  body.traverse((o) => {
    if (o.isSkinnedMesh) {
      originals.set(o, o.geometry.attributes.position);
      o.geometry = o.geometry.clone();
      owned.push(o.geometry);
      fitBodyVolume(o, id, role);
    }
  });
  fitWrestlingBootLast(body, id);
  const removeBoots = attachWrestlingBootUppers(body, id);
  articulate(body, bones);
  body.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const surface = bindAthlete(o, f.physics, creation?.build, originals.get(o), id, creation, reference);
    if (surface) surfaces.push(surface);
    if (o.material.name === "hair") {
      hairMesh=o;
      hairMotion=o.motion=groom(o,id);
    }
  });
  const fingers = bindFingerPoses(body);
  const removePads = fitPads(body, f.palette, creation);
  const box = new T.Box3().setFromObject(body, true),
    scale = heightOf(role,f.physics.standingHeightM) / (box.max.y - box.min.y);
  body.scale.multiplyScalar(scale);
  body.position.y = -box.min.y * scale;
  // The source rigs use independent world-space bodies. Parent a cloned rig at
  // runtime while retaining bind transforms so limbs carry the hands and feet.
  body.updateMatrixWorld(true);
  const parent = (a, b) => {
    if (bones[a] && bones[b]) bones[a].attach(bones[b]);
  };
  parent("pelvis", "abdomen");
  parent("abdomen", "chest");
  parent("chest", "head");
  for (const side of ["left", "right"]) {
    parent("chest", side + "UpperArm");
    parent(side + "UpperArm", side + "Forearm");
    parent(side + "Forearm", side + "Hand");
    parent("pelvis", side + "Thigh");
    parent(side + "Thigh", side + "Shin");
    parent(side + "Shin", side + "Foot");
  }
  const rest = new Map(
    Object.values(bones).map((b) => [b, b.quaternion.clone()]),
  );
  const limb = [];
  for (const side of ["left", "right"]) {
    for (const [parent, child] of [
      ["Thigh", "Shin"],
      ["Shin", "Foot"],
      ["UpperArm", "Forearm"],
      ["Forearm", "Hand"],
    ]) {
      const bone = bones[side + parent],
        end = bones[side + child];
      if (bone && end)
        limb.push({
          side,
          parent,
          bone,
          dir: end.position.clone().normalize().applyQuaternion(rest.get(bone)),
        });
    }
  }
  const gear = [];
  fitTeeth(root,bones.head,surfaces[0],gear);
  fitCirclet(root,bones.head,surfaces[0],gear,creation);
  const fibres=typeof document==="undefined"?null:fitFibres(root,bones.head,hairMesh,surfaces[0],gear,id);
  if(id==="mondo" && !creation && surfaces[0])fitMondoWrap(root,bones.head,surfaces[0],gear);
  if(id==="holly_claw" && !creation)fitClawGear(root,body,bones.head,gear);
  if (creation) {
    const band = (name, next, radius, length, color, offset) => {
      if (!bones[name] || !bones[next]) return;
      const start = bones[name].getWorldPosition(new T.Vector3()),
        stop = bones[next].getWorldPosition(new T.Vector3());
      const mesh = new T.Mesh(
        new T.CylinderGeometry(radius, radius * 0.96, length, 16),
        new T.MeshStandardMaterial({ color, roughness: 0.57, metalness: 0.12 }),
      );
      mesh.position.copy(start).lerp(stop, offset);
      mesh.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        stop.sub(start).normalize(),
      );
      root.add(mesh);
      bones[name].attach(mesh);
      gear.push(mesh);
    };
    for (const side of ["left", "right"]) {
      band(side + "Forearm", side + "Hand", 0.059, 0.105, creation.color, 0.63);
      band(side + "Forearm", side + "Hand", 0.06, 0.025, creation.trim, 0.79);
      band(side + "Shin", side + "Foot", 0.084, 0.114, creation.color, 0.22);
      band(side + "Shin", side + "Foot", 0.086, 0.03, creation.trim, 0.16);
      band(
        side + "UpperArm",
        side + "Forearm",
        0.088,
        0.073,
        creation.trim,
        0.41,
      );
    }
  }
  const ringwear=fitRingwear(surfaces[0],bones,id,creation);
  return {
    root,ringwear,
    pivot,
    bones,
    rest,
    bindPositions:new Map(Object.values(bones).map(b=>[b,b.position.clone()])),
    limb,
    body,
    id,
    mass:f.physics.massKg,
    chestDepth:(surfaces[0]?.chestDepth??0)*scale,
    elbowDepth:(surfaces[0]?.elbowDepth??0)*scale,
    creation,
    fingers,
    surfaces,
    hairMotion,fibres,
    crown: fitCrown(body,bones.head),
    headBind: bones.head.getWorldQuaternion(new T.Quaternion()).invert(),
    hipBind: bones.pelvis.getWorldPosition(new T.Vector3()),
    contacts: bindContacts(bones),
    transition: {
      mode: null,
      tick: -99,
      since: -99,
      position: new T.Vector3(),
      rotation: new T.Quaternion(),
      joints: [...limb.map((j) => j.bone), bones.chest, bones.head]
        .filter(Boolean)
        .map((b) => [b, new T.Quaternion()]),
    },
    travel: new T.Vector3(),
    release() {
      releaseHistory(this);
      if (released) return;
      released = true;
      for (const m of gear) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
      }
      ringwear?.dispose();
      removeBoots();
      removePads();
      owned.forEach((g) => g.dispose());
      body.traverse((o) => {
        if (o.isSkinnedMesh) o.material.dispose();
        if (o===hairMesh) o.customDepthMaterial?.dispose();
      });
      // SkeletonUtils clones own their bone textures. Pads and boots share
      // those clones; source meshes and cached portrait/kit maps stay alive.
      for (const skeleton of skeletons) skeleton.dispose();
    },
  };
}
function aim(actor, j, x, y, z) {
  const b = j.bone;
  v.set(x, y, z).normalize().applyQuaternion(actor.pivot.getWorldQuaternion(q));
  v.applyQuaternion(b.parent.getWorldQuaternion(r).invert());
  b.quaternion
    .copy(delta.setFromUnitVectors(j.dir, v))
    .multiply(actor.rest.get(b));
  b.updateWorldMatrix(false, false);
}
export function pose(a, f, tick, partner, blood = true, gear = null, slamRecoil = 0, card = null) {
  configureJoints(a,a.rules);
  // Start every sample from the hand and boot bind rotations. Limiting a
  // fast tip on the previous frame must never change the next local pose.
  // Current rules capture the complete outgoing solved pose before restoring
  // bind transforms below. Resetting wrists/boots here caused transition snaps.
  if(a.rules<39)for (const {arm,leg} of a.contacts) {
    if (arm) arm.tip.quaternion.copy(a.rest.get(arm.tip));
    if (leg) leg.tip.quaternion.copy(a.rest.get(leg.tip));
  }
  const style = movement(
    a.creation?.motion ?? f.id,
    tick,
    f.distance,
    f.speed,
    f.hp,
    f.gaitPhase,
    a.kinetic && f.mode==="ready" && !f.launch && !f.wire && !f.exploring ? f : null,
  );
  a.guardRead=!gear?guardMotion(card,f,partner,style,a.reducedMotion):null;
  // Keep the compact resting base while preserving the travelling stride.
  if(a.rules>=33 && (f.mode==="ready" || a.guardRead?.evade) && !f.exploring) {
    const still=1-style.travel;
    style.width*=1-(a.rules>=39?.55:.32)*still;
    style.stagger*=1-.14*still;
    style.height+=still*(f.guard?.017:.034);
  } else if(a.rules>=39 && ["stun","taunt"].includes(f.mode)) {
    style.width*=.45;
  }
  a.motion = style;
  const climbPose=a.rules>=39&&f.mode==="perched"?cornerClimb(f.age,style.lead):null;
  const threat=a.cornerThreat=climbPose&&partner?.mode==="attack"?cornerThreat(f,partner,moveAt(partner.action,a.rules),style.lead):null;
  const previous = a.transition;
  if(a.rules>=39&&!previous.completeJoints){
    // The original limb array only contains the proximal links. Include
    // the distal contacts and spine that are moved by the paired solver.
    const saved=new Set(previous.joints.map(([bone])=>bone));
    for(const name of ["pelvis","abdomen","leftHand","rightHand","leftFoot","rightFoot"]){
      const bone=a.bones[name];
      if(bone&&!saved.has(bone)){previous.joints.push([bone,bone.quaternion.clone()]);saved.add(bone);}
    }
    previous.completeJoints=true;
  }
  if (tick < previous.tick || tick - previous.tick > 15) {
    previous.mode = null;
    previous.diveCounter=null;previous.diveReturn=false;
    a.cornerDismount=null;
    a.tipTick = a.kickTick = undefined;
    a.lastGround = null;
    a.pivotMotion=null;
    a.impactMark = a.weightShift = null;
  }
  const press = a.press = pressPhase(f);
  if(press)press.rules=a.rules;
  const contest=f.breakout??partner?.breakout;
  const pulse=contest && !contest.out && tick>=contest.last && tick-contest.last<11 ?
    Math.sin(Math.PI*(tick-contest.last)/11)*(.42+.58*contest.points/contest.need):0;
  if(press && pulse) {
    press.pressure+=pulse;
    press.bridge+=pulse*.32;
    // Count compression and escape effort share one supported pose.
    if(a.rules>=39)press.pressure=Math.min(1.12,press.pressure);
  }
  if(a.rules>=39){
    const descent=beginCornerDismount(previous,f,tick,style.lead)??beginCornerInterruption(previous,f,tick,style.lead);
    if(descent)a.cornerDismount=descent;
    if(!cornerDismountActive(a.cornerDismount,f,tick))a.cornerDismount=null;
  }
  const continuous = previous.mode != null;
  const directedDown=a.rules>=39 && f.mode==="down" && !f.landed && f.downStrikeFall?.kind==="fall";
  if(directedDown)a.articulatedLift=0;
  const freshSample=!continuous;
  // A splash can land on someone already partway through a get-up.
  const refall = f.mode === "down" && previous.mode === "down" && f.age < previous.age;
  const instance=a.rules>=39 && Number.isFinite(f.actionInstance) &&
    previous.actionInstance!==f.actionInstance;
  const restart = instance || refall || (f.mode === "attack" && (previous.action !== f.action || f.age < previous.age));
  const standingStrike=a.rules>=39 && f.mode==="attack" && ["P","K"].includes(f.strikeKey) &&
    !press && !f.flight && !f.airFrom && !f.launch && !f.rack && !f.stepIn?.drive &&
    groundedStrike(moveAt(f.action,a.rules)) && !turningKick(f.action) && !runningLine(f.action) &&
    !risingKnee(f.action) && !flyingPunch(f.action) && f.action!=="spear";
  const signatureEntry=f.mode==="throw" && f.action?.startsWith("signature_") &&
    (previous.mode==="grip" || previous.mode==="attack" && previous.action===f.action);
  const liftEntry=(signatureEntry || (f.mode==="carrier" || f.mode==="throw" && !f.rear && !lowThrow(f.action)) &&
    ["grip","carrier"].includes(previous.mode)) && previous.target===f.target &&
    previous.outside===f.outside && tick>previous.tick && tick-previous.tick<=4 && f.age<=4;
  // Only a recent solved front tie can supply the receiving wrists.
  // Capture eligibility before the action boundary clears the tip clock.
  const receiveEntry=a.rules>=39 && previous.mode==="held" && f.mode==="thrown" &&
    partner?.mode==="throw" && !f.rack && !previous.rear && !f.rear && !lowThrow(f.action) &&
    previous.outside===f.outside && previous.target===f.target && previous.tick===a.tipTick &&
    tick>previous.tick && tick-previous.tick<=4 && f.age<=4;
  const interruptedRun=f.mode==="stun" && previous.mode==="attack" && previous.action==="stampede_kick" &&
    f.reaction && !f.guard && !f.wire && tick-f.reaction.t<6 && previous.outside===f.outside &&
    tick>previous.tick && tick-previous.tick<=4 && previous.tick===a.tipTick;
  // The counter owns the hit immediately. Let the outgoing airborne
  // skeleton descend from its last solved pose over the first seven ticks.
  const fromDive=a.rules>=39 && previous.mode==="attack" && previous.diving &&
    previous.outside===f.outside && tick>previous.tick && tick-previous.tick<=4;
  const diveCounter=fromDive && f.mode==="stun" && f.reaction && f.reaction.t===f.actionStartedAt &&
    f.age<6 && previous.tick===a.tipTick;
  const keepSupport=instance && (liftEntry || interruptedRun || diveCounter || keepStrikeSupport(previous,f,tick,standingStrike));
  if(instance){
    a.impactMark=a.weightShift=null;
    if(!keepSupport)a.kickTick=a.tipTick=undefined;
  }
  const pivotGrip = (f.mode === "grip" || f.mode === "held") && previous.rear !== f.rear;
  // Inside arcs already ease from the paired pose. Blending the previous
  // fitted collar again doubles the chest correction on the first tick.
  const insideBeat=a.rules>=39 && f.mode==="grip" && previous.mode==="grip" && !!f.inside && !pivotGrip;
  if (previous.mode !== f.mode || !insideBeat && (restart || previous.guard !== f.guard) || pivotGrip) {
    // Save the outgoing triangle once, before binding the new posture.
    // Re-rendering the same tick must not feed a corrected pose back in.
    previous.receiveGrip=receiveEntry ? a.contacts.map(({arm})=>arm && ({
      hand:arm.tip.getWorldPosition(new T.Vector3()),
      elbow:arm.lower.getWorldPosition(new T.Vector3())
    })) : null;
    const pairedFall = previous.mode === "thrown" && f.mode === "down";
    const reversing = press?.exit && (previous.mode === "covered" || previous.mode === "cover");
    // A dropped render frame may already be several ticks into a swing.
    // Start the blend on the simulation boundary, including on a remote seat.
    const elapsed = instance && Number.isFinite(f.actionStartedAt) ? Math.max(0,tick-f.actionStartedAt) :
      restart || previous.mode!==f.mode ? Math.min(tick-previous.tick,f.age) : 0;
    // A skipped landing sample must spend its elapsed blend time without
    // changing the authoritative start of a repeated action instance.
    const landingGap = a.rules>=31 && pairedFall && f.landed ? tick-previous.tick : 0;
    previous.since = previous.mode && !reversing ? tick - Math.max(elapsed,landingGap) : tick - 12;
    previous.duration = f.rack?.exit ? 17 : f.rack?.origin ? 15 : refall ? 15 : pairedFall ? 5 : f.mode === "stun" ? (tick-f.reaction?.t<3 ? 3 : 5) : f.guard ? 3 : restart ? 5 : press ? 9 : 7;
    if(a.rules>=39 && previous.mode==="down" && f.mode==="attack" &&
       (f.action==="spring_uppercut"||f.action==="backspin_sweep"))previous.duration=13;
    if(a.rules>=39 && f.mode==="stun" && f.reaction?.strikeFall)
      previous.duration=/^knees?$/.test(f.reaction.strikeFall.kind)?6:4;
    if(a.rules>=31 && f.mode==="attack" && f.strikeKey && !f.flight && !f.airFrom)
      previous.duration = strikes[f.action]?.since===31 ? 2.5 : 3.5;
    if(a.rules>=32 && f.mode==="attack" && f.strikeKey && !f.flight && !f.airFrom) {
      previous.since-=.8;
      previous.duration=f.strikeKey==="P"?1.75:2.25;
      // Keep the run's forward lean while the support foot catches up.
      if(a.rules>=38 && ["spear","rebound","jumping_knee","running_uppercut","diving_forearm"].includes(f.action)) {
        previous.since+=.8;
        previous.duration=5.2;
      }
    }
    if(a.rules>=39 && restart && previous.mode==="attack" && f.mode==="attack" && f.strikeKey) {
      const incoming=moveAt(f.action,a.rules);
      previous.duration=comboTransitionTicks({
        rules:a.rules,previousMode:previous.mode,previousTarget:previous.target,mode:f.mode,
        target:f.target,kind:f.strikeKey,combo:f.combo,tick,windTicks:(incoming?.anticipationDuration??0)*60,
        base:previous.duration,committed:instance||restart,
        explicitHandoff:explicitStrikeHandoff(previous,f,tick),
        previousSpecialMotion:previous.specialMotion,previousOutside:previous.outside,outside:f.outside,
        excluded:!!(press||gear||f.flight||f.airFrom||f.launch||f.rack||f.stepIn?.drive||
          turningKick(f.action)||runningLine(f.action)||risingKnee(f.action)||flyingPunch(f.action)||f.action==="spear")
      });
    }
    // Carry the last retreat or reaching pose through the plant. Spend the transition
    // from the actual action boundary even when the first sample is late.
    const plant=previous.mode==="dodge" || a.timing && previous.mode==="attack" &&
      previous.action==="grapple_miss" && previous.target===f.target;
    if(a.responsive && plant && standingStrike && !f.returning &&
       previous.outside===f.outside && tick>previous.tick && tick-previous.tick<=6){
      previous.since=tick-elapsed;
      previous.duration=Math.min(4,moveAt(f.action,a.rules).anticipationDuration*30);
    }
    // Give uncommitted recovery and guard changes time to settle without
    // delaying the authored contact of a committed strike or paired move.
    if(a.rules>=39 && !press && f.mode==="ready" && !f.launch && !f.rack)
      previous.duration=Math.max(previous.duration,f.guard?5:10);
    if(a.cornerDismount&&previous.mode==="perched"){
      if(a.cornerDismount.kind==="interrupted"){
        previous.since=a.cornerDismount.start;
        previous.duration=a.cornerDismount.duration;
      }else previous.duration=Math.max(previous.duration,a.cornerDismount.duration);
    }
    previous.diveReturn=!!((fromDive || previous.mode==="stun" && previous.diveCounter) && f.mode==="ready");
    previous.diveCounter=diveCounter?previous.action:null;
    if(diveCounter)previous.duration=Math.min(7,f.duration);
    previous.position.copy(a.pivot.position);
    previous.rotation.copy(a.pivot.quaternion);
    const fromSupport=previous.mode==="scaling" && f.mode==="down" && f.dropHeight!=null && freeClimb(card);
    // The outgoing pivot already includes the climb height. Blend only
    // the local pose, then let the fall add its world clearance once.
    if(fromSupport)previous.position.y-=f.dropHeight;
    if(directedDown || fromSupport){
      // Keep the outgoing world pose when the root adopts the recorded mat axis.
      const rotate=fallYaw.setFromAxisAngle(fallYawAxis,a.root.rotation.y-f.angle);
      previous.position.applyQuaternion(rotate);
      previous.rotation.premultiply(rotate);
    }
    for (const [bone, rot] of previous.joints) rot.copy(bone.quaternion);
    previous.mode = f.mode;
  }
  // Capture the outgoing solved pose above, then restore every bone before
  // sampling the next one. Proximal recoil used to accumulate indefinitely
  // on pelvis and abdomen because only chest, head and limbs were reset.
  if(a.rules>=39){
    for(const [bone,rotation] of a.rest){
      bone.quaternion.copy(rotation);
      const position=a.bindPositions?.get(bone);
      if(position)bone.position.copy(position);
    }
    if(instance||freshSample){
      // Clear ownership of the previous attack, but keep its actual support
      // boot and final leg pose for a nearby standing combo continuation.
      a.kickTarget=undefined;a.fittedStrike=null;
      if(!keepSupport)a.lastGround=null;
      for(const c of a.contacts){
        if(!keepSupport){c.phase=null;c.lastThigh=c.lastShin=null;}
        for(const chain of [c.arm,c.leg])if(chain)chain.middleFixed=undefined;
      }
    }
    a.root.updateMatrixWorld(true);
  }
  if(previous.receiveGrip && !receiveEntry &&
     (f.age<previous.age || f.target!==previous.target || f.action!==previous.action ||
      f.outside!==previous.outside || f.rack || f.rear))previous.receiveGrip=null;
  previous.rear = f.rear;
  previous.diving=f.mode==="attack" && !!f.airFrom;
  previous.action = f.action;
  previous.target = f.target;
  previous.actionInstance=f.actionInstance;
  previous.actionPressId=f.actionPressId;
  previous.strikeKey=f.strikeKey;
  previous.specialMotion=!!(press||gear||f.flight||f.airFrom||f.launch||f.rack||f.stepIn?.drive||
    turningKick(f.action)||runningLine(f.action)||risingKnee(f.action)||flyingPunch(f.action)||f.action==="spear");
  previous.standingStrike=standingStrike;
  previous.runningSupport=a.rules>=39&&!gear&&runningSupport(f,tick);
  previous.weaveAttacker=a.rules>=39&&!gear?weaveReturnSource(f,tick):null;
  previous.outside=f.outside;
  previous.age = f.age;
  previous.guard = f.guard;
  const elapsed = tick - previous.tick;
  previous.tick = tick;
  const u = f.duration ? Math.min(1, f.age / f.duration) : 0;
  const skid=a.skidPose=a.rules>=39?skidPose(f,tick):null;
  previous.skidSupport=a.rules>=39&&!gear&&skiddingSupport(f,skid);
  const kineticJump=a.rules>=39&&f.mode==="jump"?kineticJumpPose(f.jumpMotion,u):null;
  const landing=a.rules>=39&&f.mode==="ready"?landingPose(f.landingMotion,tick):null;
  a.pivotMotion=a.rules>=39&&!gear&&ordinaryGait(f,tick)?updatePivot(a.pivotMotion,a.lastGround,f,tick,a.tipTick,a.contacts,style.duty??.53):null;
  const pivoting=pivotPose(a.pivotMotion,tick);
  if(a.qualification&&pivoting)a.qualification.pivotMotion={...pivoting,side:a.pivotMotion.side};
  if(a.qualification&&(skid||kineticJump||landing))a.qualification.kinetic={skid,jump:kineticJump,landing};
  const arc = Math.sin(Math.PI * u),
    moving =
      f.speed > 0.1 && ["ready", "whipped", "rush", "carrier"].includes(f.mode);
  const move = moveAt(f.action,a.rules),
    kick =
      f.action !== "rebound" &&
      (move?.animationKey === "kick" || f.action === "aerial_kick");
  const throwing = f.mode === "throw",
    held = ["grip", "held", "throw", "assist"].includes(f.mode);
  const attack = f.mode === "attack",
    phase = move && attack ? f.age / 60 : 0;
  const wind = move?.anticipationDuration ?? 0.2,
    active = move?.activeDuration ?? 0.25,
    rec = move?.recoveryDuration ?? 0.24;
  const rhythm = attack ? strikeRhythm(phase, wind, active, rec, kick, f.feint) : null;
  const swing = rhythm?.reach ?? 0;
  const entry=standingStrike&&!gear?attackEntryPose(f,wind*60):null;
  const brokenGuard=a.rules>=39&&!gear?guardBreakPose(f,tick):null;
  if(a.qualification&&entry?.weight>0)a.qualification.attackEntry={...entry};
  if(a.qualification&&brokenGuard)a.qualification.guardBreak={...brokenGuard};
  const chase=attack && f.stepIn?.drive;
  const strideIn=chase?smooth((f.age-chase.start)/(chase.end-chase.start)):0;
  const plantIn=chase?Math.sin(Math.PI*strideIn):0;
  const sore = landingSoreness(f, tick),
    stride = moving ? style.swing * (1 - sore * 0.24) : 0;
  const mat = a.mat = matPhase(f,style);
  const rise = mat?.rise ?? 0;
  // A previous throw's soreness can survive the next knockdown. Only the
  // landing that started this fall determines which side takes the weight.
  const slam = a.rules>=38 && f.mode==="down" && f.landed && !f.matPlay && !f.wake &&
    f.sell && Math.abs(tick-f.sell.t-f.age)<=1 ? f.sell : null;
  const hurtSide = slam?.side ?? f.reaction?.side ?? style.lead;
  let elbow = 0, extension, splash;
  const recovery = recoveryPose(style.recovery, rise, style.lead);
  const neutral =
    f.mode === "ready" || f.mode === "taunt" || f.mode === "stun"
      ? 1
      : attack
        ? 0.42
        : 0;
  const planted = a.planted = attack && groundedStrike(move);
  a.turning=planted && turningKick(f.action);
  a.runningStrike=planted && (runningLine(f.action) || risingKnee(f.action) || flyingPunch(f.action) || f.action==="spear");
  const strike = attack ? strikeShape(f.action, phase, move) : null;
  const hook = attack && (f.action === "left_hook" || f.action === "right_hook");
  const drive = hook ? smooth(phase / wind) * (1 - smooth((phase - wind - 0.025) / 0.19)) : 0;
  const range = partner ? Math.hypot(partner.x - f.x, partner.z - f.z) : Infinity;
  const heightDelta = partner
    ? ringHeight(partner) - ringHeight(f)
    : 0;
  // A taller wrestler drops into a closer stance against a smaller opponent.
  // This depends on distance and facing, never on the opponent's next command.
  const standing = partner && !f.salute && f.outside === partner.outside &&
    (f.mode === "ready" || f.mode === "stun");
  const level = standing
    ? smooth((1.95 - range) / 0.73) * smooth(-heightDelta / 0.39) *
      smooth(Math.cos(f.angle - Math.atan2(partner.x - f.x, partner.z - f.z)))
    : 0;
  // A wrestler who already leans forward should bend the knees more than
  // the waist here. Keep the two heads clear as the shorter fighter rises.
  const closeLean = style.lean * 0.52 + level * 0.1;
  const crowding = standing ? smooth((1.48 - range) / 0.45) : 0;
  const reachUp = drive * smooth((heightDelta + 0.03) / 0.38);
  const flightTime = f.mode === "thrown" ? throwStage(f) : 0;
  const low = (throwing || f.mode === "thrown") && lowThrow(f.action);
  const slamBeat=card?.options?.traversal && !low && !a.reducedMotion &&
    slamMotion(f,flightTime,a.mass,style.lead);
  const carried =
    !low && f.mode === "thrown" && throwFamily(f.action) === "lift"
      ? smooth((flightTime - 0.08) / 0.36) * (1 - smooth((flightTime - 0.66) / 0.33))
      : 0;
  const flat = ["grounded","caught","down", "covered", "kickout", "out"].includes(f.mode);
  const response =
    !flat && ["stun", "ready", "attack"].includes(f.mode)
      ? contactPose(f.reaction, tick - (f.reaction?.t ?? 0), a.rules)
      : null;
  const collapse=a.rules>=39 && f.mode==="stun" && !f.wire && !f.guard && f.reaction?.strikeFall
    ? supportCollapse(f.reaction.strikeFall,tick-f.reaction.t,f.duration) : null;
  const guardAge = f.guardContact ? tick - f.guardContact.t : -1;
  const guardYield =
    f.guard && guardAge >= 0 && guardAge < 13
      ? Math.sin(Math.min(1, guardAge / 3) * Math.PI * 0.5) *
        Math.exp(-guardAge / 5.7) *
        f.guardContact.force * (a.guardRead ? .63 : 1)
      : 0;
  if (a.hairMotion) {
    const load = Math.min(1, (f.speed ?? 0) / 3 + Math.abs(swing) + (held ? .5 : 0));
    a.hairMotion.value.set(.032 * load * Math.sin(tick*.23) + .035 * (response?.roll ?? 0),
      -.042 * load - .076 * (response?.pitch ?? 0));
    if(a.rules>=33) {
      const snap=tick-(f.reaction?.t??-200);
      const follow=snap>=0 && snap<28?Math.exp(-snap/9)*Math.sin(snap*.43)*(f.reaction?.impulse??0):0;
      a.hairMotion.value.x+=.096*follow*(f.reaction?.side??1);
      a.hairMotion.value.y-=.075*follow;
      if(press) {
        a.hairMotion.value.x+=press.side*press.cross*.113;
        a.hairMotion.value.y-=press.cross*.092;
      }
      if(f.mode==="thrown")a.hairMotion.value.x+=.098*Math.sin(flightTime*Math.PI*2);
    }
  }
  if(a.hairMotion){
    a.hairMotion.clock.value=tick/60;
    a.hairMotion.amplitude.value=a.lightRig?0:studio.locks;
    a.hairMotion.value.multiplyScalar(a.lightRig?0:studio.locks);
  }
  for (const surface of a.surfaces) {
    surface.modern.value=a.rules>=39?1:0;
    surface.firstBell.value=a.rules>=31?1:0;
    expression(surface,f,tick,partner,a.rules,card,a.reducedMotion);
    updateAthlete(
      surface,
      f,
      held
        ? 0.84
        : attack
          ? Math.max(0, swing)
          : guardYield + (response?.brace ?? 0) * 0.5,
      blood,
      tick,
    );
    const hit=a.rules>=39 && a.impactAccent;
    if(hit?.pulse){
      // A brief flinch, then return to the actual accumulated contusion.
      const face=hit.zone==="head",body=hit.zone==="body";
      surface.look.value.y=Math.max(surface.look.value.y,hit.pulse*(face?.96:.69));
      surface.jaw.value=Math.max(surface.jaw.value,hit.pulse*(body?.88:.61));
      const tint=1+.24*hit.pulse;
      if(face)surface.headInjury.value.multiplyScalar(tint).clampScalar(0,1);
      else {
        const bruise=surface.bruises.value;
        for(const k of body?["x","y"]:["z","w"])bruise[k]=Math.min(1,bruise[k]*tint);
      }
    }
  }
  const pivot = a.pivot;
  a.root.position.set(
    f.x,
    crossing(f) ? crossingHeight(f) : f.spillLanding && f.mode === "thrown"
      ? -0.67 * smooth((u - 0.54) / 0.44)
      : f.outside
        ? -0.67
        : 0,
    f.z,
  );
  // The rules switch sides near the ropes. Descend to ringside over the
  // flight instead of dropping the full apron height in one frame.
  const flight=f.airFrom;
  if(a.rules>=39 && attack && move?.category==="aerial" && flight?.toOutside &&
     !flight.fromOutside && Math.hypot(flight.toX-flight.x,flight.toZ-flight.z)<7.5)
    a.root.position.y=-.67*smooth((phase/wind-.5)*2);
  const diff = f.angle - a.root.rotation.y;
  const follow =
    f.mode === "ready" && elapsed >= 0 && elapsed < 12
      ? 1 - Math.exp(-elapsed * 0.32)
      : 1;
  const turn = Math.atan2(Math.sin(diff), Math.cos(diff)) * follow;
  const limit = continuous ? Math.max(0, elapsed) * (f.mode==="down" ? .115 : .225) : Math.PI;
  if(mat?.strikePlan){
    // Convert the outgoing local blend to the canonical ground reference
    // before changing yaw; otherwise a rear impact can visibly snap 180°.
    if(continuous&&Math.abs(diff)>1e-6){
      const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-diff);
      previous.position.applyQuaternion(q);
      previous.rotation.premultiply(q);
    }
    a.root.rotation.y=f.angle;
  }else if(a.rules>=39 && ordinaryGait(f,tick))
    a.root.rotation.y=gaitTurn(a.root.rotation.y,f.angle,elapsed,continuous);
  else a.root.rotation.y += Math.max(-limit, Math.min(limit, turn));
  pivot.rotation.set(0, 0, 0);
  pivot.position.set(0, 0, 0);
  a.matBeat=f.matPlay?matMotion(a,f):null;
  if (a.matBeat) {
    // Paired motion already placed the hips and the apron transition.
  } else if (press) {
    pressBody(pivot, f, partner, press, style);
  } else if (mat) {
    matBody(a,f,mat,style);
    // Keep the back on the deck while the wrists and heels rebound
    // independently in fallMotion. Preserve the recovery and crawl height.
    if(slam) pivot.position.y-=a.hipBind.y*mat.recoil*(.055+.04*slam.weight);
  } else if (f.mode === "snare") {
    reachBody(a, f);
  } else if (flat) {
    pivot.rotation.x = -Math.PI/2;
    pivot.position.y = fighters[f.id].physics.standingHeightM * .068;
  } else if (low) {
    lowPose(pivot, f, u, throwing);
  } else if (f.mode === "thrown" || throwing) {
    const flightStage=throwStage(f);
    const stage=!throwing && shoulderRelease(a,f)
      ?shoulderDescent(flightStage):flightStage;
    throwPose(pivot, throwFamily(f.action), stage, !throwing);
    // Spend the rotation over the physical flight. The authored lift clock
    // accelerates into the shoulder, which used to concentrate most of the
    // yaw and roll in the same few frames as the hand transfer.
    const spinTime=a.rules>=39 && !throwing && !f.rack && !f.fromCarry &&
      f.action?.endsWith("_side_toss") ? u : stage;
    applyThrowAccent(pivot, f.action, spinTime, !throwing);
    if(f.action==="slam" && a.rules>=39 && f.duration===82){
      const scoop=Math.sin(Math.PI*smooth(stage/.44));
      const tilt=Math.sin(Math.PI*smooth((stage-.25)/.68));
      pivot.position.y+=throwing?-.11*scoop:.115*tilt;
      pivot.rotation.z+=throwing?-.14*tilt:.32*tilt;
      pivot.rotation.y+=throwing?.18*tilt:-.23*tilt;
    }
    finishPose(pivot,f.action,stage,!throwing);
    if (throwing && throwFamily(f.action) !== "arch") {
      const drive = smooth((stage - .72) / .23);
      pivot.position.y -= .16 * drive;
      pivot.position.z -= .12 * drive;
      pivot.rotation.x += .39 * drive;
    }
    if(f.rack?.id) releasePose(pivot,f,u,!throwing);
    if (throwing && (!f.rear || shoulderRelease(a,f))) {
      const loaded=a.kinetic && !a.reducedMotion && partner?.mode==="thrown" &&
        partner.target===f.slot && f.target===partner.slot;
      const ratio=loaded?fighters[partner.id].physics.massKg/fighters[f.id].physics.massKg:0;
      baseOfLift(a,stage,f.action,ratio);
    }
    if(f.releaseMove)breakfallPose(pivot,f,!throwing,tick);
    if(f.rear && f.action==="german_suplex"){
      const drive=smooth((stage-.21)/.51),settle=smooth((stage-.74)/.26);
      const gather=Math.sin(Math.PI*smooth(stage/.32));
      pivot.rotation.set(throwing?.21*gather-.89*drive+.21*settle:
        .14*gather-2.46*drive+.97*settle,0,0);
      if(throwing && a.rules>=39 && !f.rack){
        pivot.rotation.x+=.48*settle;
        bridgeBase(a,stage);
      }else if(throwing)pivot.position.y=-.15*gather-.08*drive;
      else pivot.position.y+=.31*Math.sin(Math.PI*settle);
    }
  }else if(f.mode==="lock"||f.mode==="trapped"){
    const grip=f.mode==="lock",beat=Math.sin(2*Math.PI*f.age/42);
    if(f.action==="clutch"){
      const pressure=smooth(f.age/12)*(1-smooth((f.age-82)/33));
      pivot.rotation.y+=(grip?-.15:.09)*pressure;
      pivot.position.z+=grip?.034*pressure:0;
    }
    pivot.position.y=grip?-.19-.055*beat:-.28-.04*beat;
    pivot.rotation.x=grip?.17-.08*beat:-.12+.16*beat;
    pivot.rotation.z=.07*Math.sin(f.age*.12)*(grip?1:-1);
    if(a.rules>=39){
      // Bend about the hips. Opposing pitches around the feet used to
      // put the two rib cages on the wrong sides of the lock at peak effort.
      pivot.rotation.x=grip?.14-.04*beat:.056+.035*beat;
      const hips=v.copy(a.hipBind).applyQuaternion(pivot.quaternion);
      pivot.position.z=(grip?.077:-.037)-hips.z;
    }
  } else if (f.mode === "assist") {
    pivot.position.y = -0.11 * arc;
    pivot.rotation.x = 0.17 + 0.25 * arc;
  } else if (crossing(f) && a.rules>=39) {
    const rope=ropeTravel(u,f.mode==="ring-in",style.lead);
    pivot.rotation.set(rope.pitch,rope.yaw,rope.roll);
    pivot.position.set(0,rope.y,rope.z);
  } else if (crossing(f)) {
    const dive = smooth(u / .35) * (1 - smooth((u - .61) / .39));
    pivot.rotation.set(1.53*dive, 0, style.lead*.18*dive);
    pivot.position.set(0,.15*dive-.21*Math.sin(Math.PI*dive),-.68*dive);
  } else if (f.mode === "carried") {
    const lift = smooth(f.age / 18);
    pivot.rotation.z = 1.43 * lift;
    pivot.rotation.x = -0.24 * lift;
    pivot.position.y = 0.18 * lift;
  } else if (f.mode === "carrier") {
    const gather = Math.sin(Math.PI * smooth(f.age / 20));
    pivot.position.y = -0.16 * gather + style.height * 0.32;
    pivot.rotation.x = 0.14 + 0.15 * gather;
    if(f.rack) baseOfLift(a,.46*smooth(f.age/20),"");
    pivot.rotation.z = -0.085;
  } else if (f.mode === "pickup") {
    pivot.position.y = -0.23 * arc;
    pivot.rotation.x = 0.82 * arc;
  } else if (f.mode === "cover") {
    pivot.rotation.x = 1.43;
    pivot.position.set(0, 0.21, 0);
  } else if (["over-rope", "apron", "climb-in", "spilling"].includes(f.mode)) {
    if (f.mode === "over-rope") {
      pivot.position.y = -.12 * u + 1.05 * arc;
      pivot.rotation.x = 1.2 * arc + .22*u;
      pivot.rotation.z = style.lead * 0.41 * arc;
    } else if (f.mode === "climb-in") {
      pivot.position.y = -.12 * (1-u) + .82 * arc;
      pivot.rotation.x = .22*(1-u) + .68 * arc;
    } else if (f.mode === "spilling") {
      const floor=-.67+fighters[f.id].physics.standingHeightM*.068;
      pivot.position.y = -.12 + (floor+.12)*u*u;
      pivot.rotation.x = .22 - (Math.PI/2+.22)*smooth(u);
    } else {
      const strain=Math.sin(u*Math.PI)*Math.sin(f.age*.19);
      pivot.position.y = -.12 - .035*strain;
      pivot.rotation.x = .22 + .04*strain;
      pivot.rotation.z = style.lead*.055*strain;
    }
  } else if (a.ropeControl && f.mode==="whipped" && f.whip) {
    // Compress into the ropes, then drive the shoulders forward as the
    // running cycle turns back toward the opponent.
    const back=f.whip.returning,elapsed=tick-f.whip.returnTick;
    const weight=back?1-smooth(elapsed/12):1-smooth(f.whip.remaining/1.08);
    const spring=back?Math.sin(Math.PI*smooth(elapsed/16)):0;
    pivot.position.y-=.115*weight;
    pivot.rotation.x+=.18*weight-.13*spring;
    pivot.rotation.z+=style.lead*.12*weight;
  } else if (f.mode === "cornered") {
    const hit = Math.exp(-f.age / 9) * Math.sin(f.age * 0.41);
    pivot.rotation.x = -0.25 - 0.27 * hit;
    pivot.position.y = -0.1 + 0.055 * hit;
  } else if (f.mode === "rush") {
    const check=f.rush?.check;
    const brake=check?smooth((f.age-check.age)/12):0;
    const load=Math.sin(Math.PI*brake);
    const phase=check?check.age/f.duration:u;
    const arc = Math.sin(Math.PI * smooth((phase - 0.58) / 0.42))*(1-brake);
    pivot.position.y = 0.36 * arc - .14*load;
    pivot.rotation.x = 0.19 + 0.45 * arc - .29*load - .15*brake;
    // Lead with the near shoulder as the chest closes. A straight dive
    // through the centre line puts similar-height heads on the same path.
    const close=a.ropeControl ? smooth((phase-.65)/.16)*(1-brake) : 0;
    const flank=!close || !f.rush ? 0 : Math.abs(Math.sin(f.angle))>=Math.abs(Math.cos(f.angle)) ?
      -Math.sign(f.rush?.toZ*Math.sin(f.angle)) : Math.sign(f.rush?.toX*Math.cos(f.angle));
    pivot.position.z = .14*arc;
    pivot.rotation.x -= .038*arc*close;
    pivot.rotation.z -= .129*flank*close;
    pivot.rotation.y += .12*flank*close;
  } else if (f.mode === "sidestep") {
    pivot.position.y = -0.16 * arc;
    pivot.rotation.z = f.cornerSlip ? -f.cornerSlip.side*.39*arc : .52*arc;
    if(f.cornerSlip)pivot.rotation.y+=f.cornerSlip.side*.51*arc;
  } else if (f.mode === "perched") {
    if(a.rules>=39){
      const pose=climbPose;
      pivot.position.y=pose.height;pivot.position.z=pose.forward;
      pivot.rotation.x=pose.pitch;pivot.rotation.z=pose.roll;
      if(threat){
        pivot.position.y-=.05*threat.weight;
        pivot.rotation.z-=.095*threat.side*threat.weight;
      }
    }else{
      const climb = .48*smooth(f.age / 11) + .52*smooth((f.age-8)/12);
      pivot.position.y = 1.12 * climb;
      pivot.rotation.x = 0.1 + 0.34 * Math.sin(Math.PI * climb);
    }
  } else if (attack && f.action === "frog_splash") {
    splash = splashBody(a,f,wind);
  } else if (attack && f.action === "aerial_elbow") {
    elbow = elbowBody(a,f,wind,style);
  } else if (move?.category === "aerial" && attack) {
    const fly = Math.min(
      1,
      phase / (f.airFrom?.lift != null ? wind : wind + active),
    );
    const flight = Math.sin(Math.PI * fly),
      takeoff = f.airFrom?.lift ?? 1;
    pivot.position.y =
      (a.rules>=39?(f.airFrom?.launchHeight??cornerTakeoffHeight(takeoff)):1.12*takeoff) * (1 - fly) + (0.83 + style.lift) * flight;
    pivot.rotation.x =
      (f.action === "aerial" ? 1.24 : .56) * flight;
    pivot.rotation.z =
      (f.action === "aerial" ? -.45 : .12) * flight * style.lead;
  } else if (f.mode === "jump") {
    pivot.position.y = kineticJump?.height??0.72*arc;
    if(kineticJump)pivot.rotation.x=kineticJump.pitch;
  } else if (f.mode === "dodge") {
    if(a.guardRead?.evade) {
      // Timed slips and ducks follow the contact tick after transition blending.
      pivot.rotation.x=0;
    } else if(f.guardContact?.weave) {
      // Lead the lateral step with the shoulders, even on a late input.
      const lean=f.guardContact.side*Math.sin(Math.PI*Math.pow(u,.65));
      pivot.rotation.z=-.24*lean;
      pivot.rotation.y=.32*lean;
      pivot.rotation.x=.13*arc;
    } else pivot.rotation.x = -0.34 * arc;
    pivot.position.y = a.guardRead?.evade ? 0 : -0.1 * arc;
  } else {
    pivot.position.y = style.height - level * 0.122 + reachUp * 0.056;
    pivot.position.x = style.sway * 0.32;
    pivot.rotation.x = closeLean - Math.max(0, closeLean - 0.115) * crowding;
    pivot.rotation.y = style.twist * 0.42;
    pivot.rotation.z = style.sway * 0.54;
    if(a.rules>=22 && f.mode==="ready" && !f.guard && !f.salute && !f.exploring &&
       partner && partner.mode==="ready" && f.speed<.3) {
      const space=smooth((Math.hypot(f.x-partner.x,f.z-partner.z)-1.66)/.86);
      const [kung,ginga,grapple,brawl]=blendFor(f);
      const sway=space*style.pulse*(1-style.travel)*ginga/10;
      pivot.rotation.y+=style.lead*(.009*space*(kung-grapple)+.115*sway);
      pivot.position.x+=.052*sway;
      pivot.rotation.z-=.045*sway;
      pivot.position.y-=space*.004*grapple+.019*Math.abs(sway);
      pivot.rotation.x+=space*.004*(brawl-kung);
    }
    if (f.mode === "ready" && sore) {
      pivot.rotation.x += sore * 0.065;
      pivot.position.y -= sore * 0.035;
      pivot.rotation.z += sore * (f.sell.side ?? 1) * 0.04;
    }
    if (response) {
      const support=a.rules>=39&&f.mode==="stun"&&!f.wire&&!f.guard?
        supportCollapse(f.reaction?.collapse,tick-f.reaction.t,f.duration):null;
      // A checked leg is already carrying weight again as its support
      // cue fades. Reintroducing the full trip here causes a second buckle.
      const check=a.rules>=39 && !f.guard && !f.wire && f.reaction?.strikeFall?.kind==="check" &&
        f.reaction.zone==="leg";
      const remain=check?.28:1-(support?.w??0);
      pivot.rotation.x += response.pitch*remain+(support?.pitch??0);
      pivot.rotation.z += response.roll*remain+(support?.roll??0);
      pivot.position.y -= response.sink*remain+(support?.drop??0)*a.hipBind.y;
      if(a.rules>=39&&f.mode==="stun"&&!f.wire&&!f.guard&&!support?.knee){
        const settle=recoveryStep(f.reaction,tick-f.reaction.t,style.lead,style.lead,f.angle,f.duration);
        const side=f.reaction?.side===-1?-1:1,leg=f.reaction?.zone==="leg";
        // Transfer weight under the protecting shoulder rather than adding a
        // second full hit reaction. Bound this correction to a small stance shift.
        pivot.position.x-=side*(leg?.065:.032)*settle.brace;
        pivot.position.y-=(leg?.045:.023)*settle.brace;
        pivot.rotation.z-=side*(leg?.075:.035)*settle.brace;
      }
    }
    if(f.mode==="stun" && f.padRecoil){
      const weight=Math.sin(Math.PI*smooth(f.age/20));
      pivot.position.y-=weight*(f.padRecoil.crash ? .19 : .09);
      pivot.rotation.x+=weight*(f.padRecoil.crash ? .48 : -.16);
      pivot.rotation.z+=weight*.15*style.lead;
    }
    pivot.rotation.x -= guardYield * .188;
    pivot.position.z -= guardYield * .096;
    // Rotate the shoulder behind the catching wrist, then slip off line.
    if (f.guardContact?.parry && guardAge>=0 && guardAge<17) {
      const shift=f.guardContact.side*Math.sin(Math.PI*guardAge/17);
      pivot.rotation.z-=.16*shift;
      pivot.rotation.y+=.27*shift;
      pivot.position.x+=.084*shift;
    }
    if (response) pivot.position.z -= response.yield;
    if (!planted && attack && !kick && partner && !/head|knee/.test(f.action)) {
      const approach = Math.max(0, Math.min(1, phase / wind));
      const extension =
        approach * approach * (1 - smooth((phase - wind - 0.025) / 0.22));
      pivot.position.z += Math.min(0.1, Math.max(0, range - 0.64)) * extension;
      pivot.rotation.x += 0.065 * extension;
    }
    if (strike) {
      const side = f.action === "left_hook" ? -1 : f.action === "right_hook" ? 1 :
        ((kick ? f.kicks : f.chain) % 2 ? 1 : -1);
      if (planted) {
        extension = strikeBase(a,f,move,side,kick,range,heightDelta,rhythm);
      } else {
        pivot.rotation.y += strike.turn + side * (rhythm.coil + rhythm.recover);
        pivot.position.y -= 0.14 * rhythm.coil;
        if (!kick && !hook) pivot.rotation.y -= side * 0.19 * rhythm.push;
        if (f.action!=="headbutt") pivot.rotation.x += strike.pitch;
        pivot.position.y += strike.lift;
        if (kick) pivotKick(pivot,f.action,side,phase,wind);
        extension = loadStrike(pivot,f.action,side,phase,wind,range,heightDelta,rhythm);
        // A missed swing carries the weight past the target before retraction.
        if (!f.hit && f.strikeKey && !strike.backTurn) {
          const over = smooth((phase-wind)/.13)*(1-smooth((phase-wind-.13)/.26));
          pivot.rotation.y -= side*.21*over;
          pivot.rotation.x += .079*over;
          pivot.position.z += .063*over;
        }
      }
    }
  }
  if(entry){pivot.position.y-=entry.drop;pivot.rotation.x+=entry.pitch;pivot.rotation.z+=entry.roll;pivot.rotation.y+=entry.yaw;}
  if(brokenGuard){pivot.position.y-=brokenGuard.drop;pivot.rotation.x+=brokenGuard.pitch;pivot.rotation.z+=brokenGuard.roll;}
  // Enter beside the rival's shoulder instead of driving the two
  // faces together. A missed approach unwinds on the recovery clock.
  if(a.rules>=39 && attack && move?.category==="finisher" && partner){
    const close=smooth((1.33-range)/.58);
    const slip=close*smooth((phase/wind-.53)/.45)*(1-smooth((phase-wind)/.24));
    pivot.rotation.z+=style.lead*.153*slip;
    pivot.rotation.x-=.069*slip;
  }
  if(plantIn) {
    pivot.position.y-=.092*plantIn;
    pivot.rotation.y+=style.lead*.136*plantIn;
    pivot.rotation.x+=.07*plantIn;
  }
  const cable=f.wire?Math.sin(Math.PI*smooth((tick-f.wire.t)/17)):0;
  const bounce=a.rules>=35 && f.mode==="ready" && !f.guard && !f.salute && !f.exploring && !response?
    (1-style.travel)*Math.sin((a.rules>=39?.092:.139)*tick+f.slot*2.75+style.lead*1.15)*(a.rules>=39?.62:1):0;
  if(bounce) {
    pivot.rotation.y+=style.lead*.094*bounce;
    pivot.position.y+=.018*bounce;
    pivot.position.x+=.032*bounce;
    pivot.position.z+=style.lead*.039*bounce;
  }
  const sprint = moving && !held ? smooth((f.speed - 2.7) / 2.1) : 0;
  const travel=a.rules>=32 && moving && f.mode==="ready" ? style.travel : 0;
  const speed=Math.max(.1,f.speed||0);
  const lateral=travel*((f.vx||0)*Math.cos(f.angle)-(f.vz||0)*Math.sin(f.angle))/speed;
  const forward=travel*((f.vx||0)*Math.sin(f.angle)+(f.vz||0)*Math.cos(f.angle))/speed;
  if(travel) {
    const load=Math.cos(2*Math.PI*((f.gaitPhase??0)-.18));
    pivot.position.x+=.036*load*travel+.038*lateral;
    pivot.position.y-=.023*load*load*travel;
    pivot.rotation.z+=.048*load*travel-.115*lateral;
    pivot.rotation.x+=.064*forward;
    pivot.rotation.y+=.087*stride*forward;
    if(a.rules>=38 && !f.salute && !f.exploring && !response) {
      // Accentuate the swing foot and the weight transfer over the support
      // boot without shifting either planted ankle or the shared gait clock.
      const step=travel*(1-.68*sprint)*(1-.52*sore);
      const gait=style.gait;
      if(gait==="march" || gait==="stomp") {
        style.lift+=step*(gait==="march"?.059:.036);
        pivot.position.y-=step*(gait==="stomp"?.044:.023)*load*load;
        pivot.rotation.z+=.042*step*load;
      } else if(gait==="skip" || gait==="shuffle") {
        const lead=style.lead*load;
        style.lift+=step*(gait==="skip"?.046:-.019)*(1+.38*lead);
        pivot.position.y-=step*.034*Math.max(0,lead);
        pivot.rotation.y+=style.lead*.095*step*stride;
      } else if(gait==="rock" || gait==="glide") {
        style.lift-=.023*step;
        pivot.position.x-=step*load*(gait==="rock"?.064:.041);
        pivot.rotation.y+=.105*step*load;
      } else if(gait==="stalk" || gait==="drive") {
        pivot.position.y-=.033*step;
        pivot.rotation.x+=(gait==="drive"?.075:.036)*forward*step;
        pivot.rotation.y+=.08*stride*step;
      }
    }
    if(a.rules>=35) {
      const push=Math.sin(4*Math.PI*((f.gaitPhase??0)-.10));
      pivot.position.y+=sprint*(.026-.031*push);
      pivot.rotation.x+=.087*sprint*forward+.026*push*travel;
      pivot.rotation.z-=.079*lateral*sprint;
      pivot.rotation.y+=.071*stride*forward;
    }
  }
  if (sprint) {
    pivot.rotation.x += .095 * sprint;
    pivot.position.z -= .085 * sprint;
    pivot.rotation.y += .13 * sprint * stride;
  }
  if(a.rules>=38 && travel && !response && !f.salute && !f.exploring) {
    // Lean from the pelvis. Tilting about the toes pulls the rear boot
    // off its anchor before the leg has finished supporting the stride.
    const hips=v.copy(a.hipBind).applyQuaternion(pivot.quaternion).add(pivot.position);
    pivot.position.z+=travel*(.048*forward-hips.z);
    const sidestep=Math.min(1,Math.abs(lateral));
    pivot.position.x+=sidestep*(.02*lateral-hips.x);
    // Close the trailing stance on a side step so wide builds can reach
    // the next plant without pulling the supporting ankle across the mat.
    style.width*=1-.74*sidestep;
  }
  if(a.rules>=39 && f.mode==="ready" && !f.salute && !f.exploring && !f.launch && !response){
    const left=regionalLegLoad(f,-1,f.legHit?.side===-1?legLoad(f,tick):0)*(.54-.46*stride);
    const right=regionalLegLoad(f,1,f.legHit?.side===1?legLoad(f,tick):0)*(.54+.46*stride);
    const imbalance=right-left;
    pivot.rotation.z+=.10*imbalance;
    pivot.position.y-=.068*Math.max(left,right);
    pivot.position.x-=.048*imbalance;
  } else if (a.rules<39 && f.mode==="ready" && f.legHit) {
    const limp=legLoad(f,tick);
    const weight=limp*(.54+.46*f.legHit.side*stride);
    pivot.rotation.z+=f.legHit.side*.10*weight;
    pivot.position.y-=.068*weight;
    pivot.position.x-=f.legHit.side*.048*weight;
  }
  if (f.mode === "ready" && f.launch) {
    if(a.rules>=39 && !a.reducedMotion){
      // The rope stops the hips before the eight-tick acceleration ramp.
      // Absorb early, then pitch into the return as the span unloads.
      const t=f.launch.age;
      const load=(.34+.66*smooth(t/3))*(1-smooth((t-3)/6));
      const drive=smooth((t-3)/5)*(1-smooth((t-8)/6));
      pivot.rotation.x+=-.22*load+.105*drive+.11*style.travel;
      pivot.position.y-=.09*load;
    }else{
      const load = Math.sin(Math.PI * Math.min(1,f.launch.age/12));
      pivot.rotation.x += -.28*load + .11*style.travel;
      pivot.position.y -= .14*load;
    }
  }
  a.tie=null;
  if (partner && (f.mode === "grip" || f.mode === "held")) {
    a.tie=tieUp(pivot, f, range, tick,a.rules);
    if(a.rules>=39 && a.tie){
      // Turn both planted stances in the same local direction. The partners
      // face each other, so the wider lead passes outside the opposite knee.
      const other=motion[partner.design?.motion]??motion[partner.id]??style;
      const lead=style.width===other.width?-1:style.width>other.width?style.lead:other.lead;
      a.tie.turn=lead*.70;
    }
    if(a.rules>=26 && !f.rear && (a.rules>=39 || !f.inside && !partner.inside)) {
      const bend=Math.max(0,-heightDelta)*smooth(f.age/10)*(a.tie?.release??1);
      pivot.position.y-=Math.min(.125,bend*.41);
      const lean=Math.min(.14,bend*.47);
      pivot.rotation.x+=lean;
      // Flex above the hips. A floor-level rotation alone slides the
      // taller wrestler's waist through the other wrestler.
      if(a.rules>=39)pivot.position.z-=lean*a.hipBind.y;
    }
    if(f.haul || partner.haul) {
      const pulled=f.mode==="held";
      const step=Math.sin((f.distance??0)*Math.PI/.38);
      const weight=smooth(f.age/8)*Math.min(1,(f.speed??0)/1.25);
      pivot.rotation.x+=(pulled?.23:-.128)*weight;
      pivot.rotation.z+=step*(pulled?.093:-.062)*weight;
      pivot.position.y-=(pulled?.096:.055)*weight;
      pivot.rotation.y+=(pulled?-.22:.16)*weight;
    }
    if (f.inside || partner.inside) loadInside(a,f,partner,tick,heightDelta);
  }
  if(pulse && held && !f.inside && !partner?.inside) {
    pivot.position.y-=.041*pulse;
    pivot.rotation.z+=pulse*.084*(f.mode==="held"?1:-1);
  }
  const air=f.flight?flightPose(a,f,a.rules>=39 && partner && f.flight.jumpHandoff ?
    Math.max(0,ringHeight(f)-ringHeight(partner)):0):null;
  if(f.spring)springPose(a,f,wind);
  if(a.rules>=39)objectBody(a,f,gear,!!card?.options?.equipmentPolicy);
  const strikeSide = air ? air.side :
    f.action === "right_hook"
      ? 1
      : f.action === "left_hook"
        ? -1
        : (kick ? (f.kicks ?? 0) : f.chain) % 2
          ? 1
          : -1;
  a.strikeSide = strikeSide;
  a.kickingSide = kick ? strikeSide : 0;
  const chest = a.bones.chest;
  if (chest) {
    chest.quaternion.copy(a.rest.get(chest));
    chest.rotateY(
      extension?.shoulder ?? (planted ? -strikeSide * extension.send * (kick ? -.19 : hook ? .54 : .37) :
      hook ? -strikeSide * drive * 0.68 :
      attack ? -strikeSide * swing * 0.36 : stride * 0.09),
    );
    chest.rotateX(
      held ? 0.11 : style.lean * 0.53 * neutral + rise * 0.13 * recovery.brace,
    );
    chest.rotateY(style.twist * neutral * 0.58);
    chest.rotateZ(style.sway * 0.44 * neutral + strikeSide * ((planted?.12:.28) * drive + 0.36 * reachUp));
    chest.rotateX(level * 0.15);
  }
  const head = a.bones.head;
  if (head) {
    head.quaternion.copy(a.rest.get(head));
    head.rotateY(-style.twist * 0.68 * neutral + (extension?.sight ?? (planted ?
      -.85*extension.turn + strikeSide*extension.send*(kick ? -.19 : hook ? .45 : .29) :
      strikeSide * drive * 0.62)));
    head.rotateX(
      (style.guard * 0.12 - style.lean * 0.34 + style.breath * 0.024) * neutral,
    );
    head.rotateZ(
      -strikeSide * (0.23 * drive + 0.26 * reachUp) - style.sway * 0.58 * neutral + style.lead * recovery.brace * 0.16,
    );
  }
  if (f.mode === "grip" || f.mode === "held") {
    const pulse = Math.sin(tick * .133);
    head?.rotateX(-.19 + .055 * pulse);
    chest?.rotateY((f.mode === "grip" ? .15 : -.14) + .06 * pulse);
  }
  if(f.missedLift) {
    const slip=Math.sin(Math.PI*smooth((u+.19)/1.19));
    pivot.rotation.x+=.44*slip;
    pivot.rotation.z+=f.missedLift*.27*slip;
    pivot.position.y-=.19*slip;
    chest?.rotateY(f.missedLift*.52*slip);
    head?.rotateY(-f.missedLift*.32*slip);
  }
  if(bounce || cable) {
    chest?.rotateY(-style.lead*(.17*bounce+.18*cable));
    head?.rotateY(.06*style.lead*bounce);
    head?.rotateX(.088*bounce);
    chest?.rotateX(-.113*cable);
  }
  if(travel) {
    chest?.rotateY(-.205*stride*forward-.12*lateral);
    head?.rotateY(.081*stride*forward+.136*lateral);
    head?.rotateX(-.06*forward-.088*sprint);
  }
  if(f.mode==="thrown" && throws[f.action]?.since===32) {
    const cast=throws[f.action];
    const curl=Math.sin(Math.PI*smooth((flightTime-.32)/.68));
    chest?.rotateX(.28*curl);
    head?.rotateX(.37*curl);
    chest?.rotateZ(cast.side*.18*curl);
    head?.rotateY(-cast.side*.24*curl);
  }
  a.sparring=gear||response?null:sparring(a,f,partner,tick,range,venues[card?.options?.venue]);
  const phrase=a.guardPhrase=a.rules>=39 && !gear && !response
    ? guardPhrase(f,style,tick,range) : null;
  if(phrase) {
    const turn=phrase.side*(.112*phrase.check-.087*phrase.roll);
    chest?.rotateY(turn);
    chest?.rotateZ(phrase.side*.091*phrase.roll);
    chest?.rotateX(.046*phrase.exhale);
    head?.rotateY(-.84*turn);
    head?.rotateZ(-phrase.side*.052*phrase.roll);
    head?.rotateX(-.034*phrase.exhale+.048*phrase.check);
  }
  const postureFree=a.rules>=31 && !gear && !f.salute && !f.exploring && !f.guard;
  a.handStyle=postureFree && (attack || f.mode==="ready") ?
    (attack ? strikes[f.action]?.style??a.discipline : a.discipline) : undefined;
  a.effort=attack?rhythm.push:0;
  if(a.handStyle!=null && !f.flight && !f.airFrom && !a.turning && f.action!=="headbutt")
    shoulderLine(chest,head,a.handStyle,attack?strikeSide:style.lead,tick,a.effort,
      attack || response?0:neutral*(1-sprint));
  const brow=a.rules>=39 && !gear && !press && extension && f.action==="headbutt"
    ? browDelivery(f,Math.ceil(wind*60),heightDelta):null;
  if(brow){
    if(a.qualification)a.qualification.browDelivery=brow.kind;
    const intensity=a.reducedMotion?.54:1;
    pivot.position.y-=brow.drop*intensity;
    // Hinge through the waist. Rotating about the floor alone sends
    // the pelvis through the front boot and leaves both feet airborne.
    const lift=smooth(heightDelta/.19);
    const brace=(1-1.62*lift)*smooth(f.age/(60*wind))*smooth((f.duration-1-f.age)/14);
    pivot.rotation.x+=.105*brace;
    pivot.position.z-=.174*brace;
    pivot.position.y+=.054*brace;
    chest?.rotateY(brow.turn*intensity);
    chest?.rotateZ(brow.roll*intensity);
    head?.rotateX(brow.tilt*intensity);
    head?.rotateY(-brow.turn*.65*intensity);
  }
  if (attack && f.action==="headbutt" && extension) {
    head?.rotateX(.24*extension.reach-.15*extension.load);
    if(a.rules>=31) {
      const uncoil=Math.sin(Math.PI*smooth((phase-wind-.024)/.231));
      head?.rotateX(-.177*uncoil);
      head?.rotateY(strikeSide*.119*uncoil);
      chest?.rotateZ(-strikeSide*(.083*extension.load+.094*uncoil));
      chest?.rotateX(-.072*extension.load-.084*uncoil);
    }
  }
  if(a.rules>=33 && press) {
    const effort=press.cross*(.76+.24*press.pressure);
    head?.rotateY(press.side*(press.owner?-.50:.39)*effort);
    head?.rotateX((press.owner?-.29:.135)*effort);
    chest?.rotateZ(press.side*(press.owner?-.088:.094)*effort);
  }
  if(mat?.protect && a.rules>=31) {
    head?.rotateY(.305*hurtSide*mat.protect);
    head?.rotateX(.173*mat.protect);
    chest?.rotateX(.098*mat.protect);
    chest?.rotateY(-.091*hurtSide*mat.protect);
    if(slam) {
      const wince=mat.protect*(.55+slam.weight)*(.72+.28*style.breath);
      chest?.rotateX(.115*wince);
      head?.rotateZ(-hurtSide*.14*wince);
    }
  }
  if(slamBeat)yieldSpine(a.bones,slamBeat);
  if (low) head?.rotateX(throwing ? -.21 * arc : .35 * arc);
  if (press) {
    if(press.owner && a.rules>=23) {
      const effort=Math.sin(Math.PI*smooth((press.t-.52)/.48));
      head?.rotateX(-.18*press.cross-.16*effort);
      chest?.rotateZ(press.side*.115*press.cross);
    }
    head?.rotateX(press.owner ? (a.rules>=39?-.55:-.43) * press.cross : 0.23 * press.bridge);
    head?.rotateY(press.side * (press.owner ? (a.rules>=39?-.46:-.76) * press.drop : 0.39 * press.lift));
    chest?.rotateY(press.side * (press.owner ? -0.12 * press.cross : 0.21 * press.bridge));
  }
  if (attack && f.action==="rail_cross") chest?.rotateY(-strikeSide*.14*rhythm.push);
  if (response) {
    head?.rotateY(response.yaw);
    head?.rotateX(response.nod);
    chest?.rotateX(response.spine);
    chest?.rotateY(response.twist);
    if(a.rules>=22){head?.rotateZ(response.whip);chest?.rotateZ(response.tilt);}
  }
  if(a.rules>=39&&a.matBeat?.brow&&!a.matBeat.receiver){
    head?.rotateX(.26*a.matBeat.punch);
    chest?.rotateX(.14*a.matBeat.punch);
  }
  if(a.diveReaction && f.mode==="down"){
    const {age,side,roll,fold}=a.diveReaction;
    const hit=smooth(age/5)*(1-smooth((age-5)/18));
    chest?.rotateZ(side*roll*hit);
    chest?.rotateX(fold*hit);
    head?.rotateY(-side*hit*roll*.7);
  }
  if(a.matBeat?.receiver) {
    const {shock,tug,side,body,arch,follow}=a.matBeat;
    if(follow){
      chest?.rotateZ(side*.18*follow.roll);
      chest?.rotateX(.24*follow.fold);
      head?.rotateY(-side*.31*follow.neck);
    }
    head?.rotateY((body?.11:.48)*shock*side);
    head?.rotateX(-.24*shock-.19*tug);
    chest?.rotateX((body?.46:.22)*shock+.25*tug-.19*arch);
    chest?.rotateZ(side*.25*shock);
  }
  if(skid){pivot.position.y-=skid.drop;pivot.rotation.x+=skid.pitch;pivot.rotation.z+=skid.roll;}
  if(landing && !a.responsive){pivot.position.y-=landing.drop;pivot.rotation.x+=landing.pitch;}
  if(pivoting){pivot.position.y-=pivoting.drop;pivot.rotation.x+=pivoting.pitch;pivot.rotation.z+=pivoting.roll;pivot.rotation.y+=pivoting.yaw;}
  const fist = attack && !kick && !/chop|slap|grapple|spear|rebound/.test(f.action)
    ? Math.max(drive, rhythm.push) : drive;
  const objectCurl=a.rules>=39 && a.objectPose ?
    f.action==="prop_throw" && f.age>=a.objectPose.release ? .18 :
    f.mode==="pickup" ? .18+.52*smooth(f.age/15) : .7 : null;
  const matHand=a.matBeat?.groundBeat;
  const hammer=matHand?.kind==="hammer",doubleFist=matHand?.kind==="double";
  const grip=objectCurl??(f.flight?.finish ? .16+.29*swing : throws[f.action] ? .27+.42*Math.sin(Math.PI*smooth(throwStage(f)/.85))
      : attack && strikes[f.action] && /palm|slap/.test(f.action) ? .24-.18*swing
      : a.handStyle===0 && !attack ? .22
      : a.handStyle===2 && !attack ? .41
      : f.exploring
      ? 0.25
      : held
        ? 0.65
        : f.mode === "thrown" ? .55-.38*smooth((flightTime-.31)/.29)
        : flat || press
          ? 0.14
          : style.gesture === "claw"
            ? Math.max(fist, 0.4 + 0.22 * style.accent)
            : Math.max(fist, 0.79 + 0.14 * style.guard));
  // Fold the striking fingers during the windup. Only the single hammer
  // posts an open hand on the canvas. Both fists close for the smash.
  const closure=hammer||doubleFist?matHand.load:0;
  applyFingerCurl(a.fingers,closure?grip+(1-grip)*closure:grip,q,
    hammer?{side:-a.matBeat.side,check:closure}:phrase);
  a.root.updateMatrixWorld(true);
  for (const j of a.limb) {
    const s = j.side === "left" ? -1 : 1,
      lead = strikeSide === s,
      beat = stride * s;
    let x, y, z;
    if (j.parent === "UpperArm") {
      x = s * 0.25;
      y = -0.94;
      z = 0.27;
      if (flat) {
        x = s * 0.64;
        z = 0.05;
      } else if (f.guard) {
        x = s * 0.25;
        y = -0.28;
        z = 0.82;
      } else if (held) {
        x = s * 0.19;
        y = throwing ? 0.4 * arc : -0.28;
        z = 1;
      } else if (f.mode === "taunt") {
        x = s * 0.65;
        y = arc;
        z = 0.15;
      } else if (attack && !kick && lead) {
        y = -0.62 + 0.83 * swing;
        z = 0.38 + 1.7 * swing;
        x = s * (0.25 - 0.16 * swing);
      } else if (moving) {
        z += beat * 0.35;
      }
    } else if (j.parent === "Forearm") {
      x = -s * 0.21;
      y = 0.65;
      z = 0.72;
      if (flat) {
        x = s * 0.34;
        y = -0.9;
        z = 0.02;
      } else if (f.guard) {
        x = -s * 0.45;
        y = 1;
        z = 0.2;
      } else if (held) {
        x = -s * 0.4;
        y = 0.15 + arc * 0.38;
        z = 0.75;
      } else if (f.mode === "taunt") {
        x = s * 0.2;
        y = 1;
        z = 0.04;
      } else if (attack && !kick && lead) {
        x = -s * 0.15;
        y = 0.65 - 0.59 * swing;
        z = 0.6 + 1.6 * swing;
      }
    } else if (j.parent === "Thigh") {
      x = s * 0.13;
      y = -1;
      z = flat ? 0.04 : 0.12 + 0.58 * beat;
      if (attack && kick && lead) {
        const bend = 0.12 + swing * 1.39;
        z = Math.sin(bend);
        y = -Math.cos(bend);
      }
      if (carried) {
        x += s * 0.58 * carried;
        z += 1.3 * carried;
        y += 0.89 * carried;
      }
      if (held || f.guard) {
        z += 0.16;
      }
    } else {
      x = s * 0.03;
      y = -1;
      z = flat ? 0.01 : -0.14 - 0.55 * Math.max(0, -beat) - 0.38 * carried;
      if (attack && kick && lead) {
        const bend = -0.14 + 1.75 * swing - 0.42 * Math.sin(Math.PI * Math.max(0, swing));
        z = Math.sin(bend);
        y = -Math.cos(bend);
      }
    }
    const arm = j.parent === "UpperArm" || j.parent === "Forearm";
    if (sprint && arm) {
      const upper = j.parent === "UpperArm";
      const mix=a.rules>=32?sprint:1;
      const drive=travel?beat*forward:beat;
      x+=((s*(upper?.17:-.12)-.16*lateral)-x)*mix;
      y+=((upper?-.8:.34+.45*drive)-y)*mix;
      z+=((upper?-.12-.90*drive:.86-.43*drive)-z)*mix;
    }
    if(travel && arm && !f.guard) {
      const upper=j.parent==="UpperArm";
      x+=s*(upper?.10:-.21)*travel*(1-sprint);
      z-=(upper?.38:.21)*beat*forward*(1-sprint);
      y+=(upper?.04:.16)*beat*travel;
    }
    if (arm && neutral && !f.guard) {
      const [wide, high, reach] = handAccent(style, s);
      const front = s === style.lead,
        weight = neutral * (attack && lead ? 0.32 : 1) * (1 - sprint);
      if (j.parent === "UpperArm") {
        x += s * (wide + style.width) * weight;
        y += (style.guard * 0.83 + high + (front ? 0.08 : 0)) * weight;
        z += (style.guard * 0.36 + reach + (front ? 0.17 : -0.08)) * weight;
      } else {
        x += s * (wide * 0.51 - style.guard * 0.08) * weight;
        y += (style.guard * 0.43 + high) * weight;
        z += (reach * 0.7 - style.guard * 0.48) * weight;
      }
    }
    if (f.exploring && arm) {
      const swing = moving ? beat * (0.27 + style.width * 0.35) : 0;
      if (j.parent === "UpperArm") {
        x = s * (0.14 + style.width * 0.18);
        y = -0.96;
        z = 0.06 - swing;
      } else {
        x = -s * 0.12;
        y = -0.81;
        z = 0.32 - swing * 0.62;
      }
    }
    if (arm && response) {
      const open = response.zone === "head" ? 1 : response.zone === "body" ? -.6 : .65;
      const jerk = response.flinch * (s === response.side ? .72 : 1);
      x += s * jerk * open * (j.parent === "UpperArm" ? .53 : .32);
      y -= jerk * (response.zone === "leg" ? -.25 : .34);
      z -= jerk * (j.parent === "UpperArm" ? .37 : .14);
    }
    if(arm && response && a.rules>=22) {
      x+=s*response.spread*(s===response.side?.64:1);
      z-=response.spread*(j.parent==="UpperArm"?.48:.23);
    }
    if (arm && response && s === response.side) {
      const brace = response.brace;
      if (j.parent === "Forearm") {
        y += brace * (response.zone === "head" ? 0.92 : -0.52);
        z -= brace * 0.35;
        x -= s * brace * 0.4;
      } else {
        z += brace * 0.19;
        x -= s * brace * 0.22;
      }
    }
    if(arm && cable) {
      const upper=j.parent==="UpperArm";
      x+=(s*(upper?1.17:.38)-x)*cable;
      y+=((upper?-.39:.31)-y)*cable;
      z+=((upper?-.51:.62)-z)*cable;
    }
    if(arm&&brokenGuard){
      const w=brokenGuard.weight*(s===brokenGuard.side?1:.65);
      x+=s*.31*w;z-=.36*w;y-=.19*w;
    }
    if (arm && guardYield && s === -f.guardContact.side) {
      z -= guardYield * (j.parent === "Forearm" ? 0.64 : 0.36);
      y += guardYield * 0.22;
    }
    if (arm && sore && f.mode === "ready" && s === f.sell.side) {
      x -= s * 0.24 * sore;
      y -= 0.26 * sore;
      z += 0.11 * sore;
    }
    if (arm && rise > 0) {
      z += recovery.brace * (s === style.lead ? 0.83 : 0.27);
      y -= recovery.brace * 0.53;
    }
    if (j.parent === "Thigh" && rise > 0)
      z += recovery.knee * (s === style.lead ? 1.45 : 0.52);
    if (strike && lead) {
      if (j.parent === "UpperArm" || j.parent === "Forearm") {
        y += strike.handY;
        x += s * strike.handX;
        z += strike.handZ;
      }
      if (j.parent === "Thigh") {
        x += s * strike.kneeX;
        y += strike.kneeY;
      }
      if (j.parent === "Shin" && strike.kneeFold) {
        y -= strike.kneeFold * 0.7;
        z -= strike.kneeFold * 1.6;
      }
    }
    if (["over-rope", "apron", "climb-in", "spilling"].includes(f.mode)) {
      if (arm) {
        x = s * 0.37;
        y = j.parent === "UpperArm" ? -0.35 : 0.14;
        z = 0.96;
      } else if (j.parent === "Thigh") {
        const kick=f.mode==="apron"?s*.32*Math.sin(u*Math.PI)*Math.sin(f.age*.23):0;
        z += .62+kick;
        y += .27;
      } else z -= 0.54;
    }
    if(f.salute&&arm&&(f.salute.double||s===f.salute.lead)){
      const u=f.salute.amount;
      x=x*(1-u)+s*(.24+f.salute.spread)*u;
      y=y*(1-u)+(j.parent==="UpperArm"?.68:1.1)*u;
      z=z*(1-u)+.14*u;
    }
    if((f.mode==="trapped"||f.mode==="lock"||(f.mode==="held"&&f.rear))&&arm){
      x=s*(f.mode==="trapped"?.5:.31);
      y=j.parent==="UpperArm"?-.25:.7;
      z=j.parent==="UpperArm"?.63:.49;
    }
    if (f.mode === "carried") {
      if (arm) {
        y -= 0.52;
        z += 0.38;
      } else if (j.parent === "Thigh") {
        z += 0.82;
        y += 0.3;
      } else z -= 0.64;
    }
    if (f.mode === "carrier" && arm) {
      x = s * 0.65;
      z = 0.48;
      y = j.parent === "UpperArm" ? 0.59 : 0.81;
    }
    if(f.mode==="perched"&&a.rules>=39){
      const pose=climbPose,lead=s===style.lead;
      const step=lead?pose.leadKnee:pose.trailKnee;
      if(arm){
        const upper=j.parent==="UpperArm";
        // The wrestler backs up the post facing the ring. Reach down and
        // out along the two top cables before the hand fit takes over.
        x+=(s*(upper?.62:.43)-x)*pose.reach;
        y+=((upper?-.64:-.76)-y)*pose.reach;
        z+=((upper?-.20:.44)-z)*pose.reach;
        x+=s*.13*pose.spread*(1-pose.reach);
        [x,y,z]=cornerThreatArm(threat,s,upper,x,y,z);
      }else if(j.parent==="Thigh"){
        z+=(lead?.95:.46)*step;y+=.30*step;
      }else{
        z-=.40*step*pose.reach;y+=.12*step*pose.reach;
      }
    }else if (f.mode === "perched" && j.parent === "Thigh") {
      z += s === style.lead ? 0.95 : 0.46;
      y += 0.3;
    }
    if (attack && move?.category === "aerial") {
      const flight = Math.sin(Math.PI * Math.min(1, phase / wind));
      if (f.action === "aerial" && arm) {
        x += s * 1.7 * flight;
        y += flight * 0.52;
      }
      if (f.action === "aerial_kick" && !arm) {
        z += 2.3 * flight;
        y += 0.98 * flight;
      }
    }
    if (a.rules<39 && gear && arm && s === 1) {
      const sweep =
        attack && f.action === "prop" ? Math.sin(Math.PI * u * 2) : 0;
      x += 0.28 * sweep;
      z += 0.34 + 0.48 * Math.max(0, -sweep);
      y += 0.18 + 0.85 * Math.max(0, sweep);
    }
    if (a.rules<39 && f.mode === "pickup" && arm && s === 1) {
      y -= 0.78 * arc;
      z += arc * 0.59;
    }
    if(a.ropeControl && f.mode==="whipped" && f.whip && arm){
      const load=f.whip.returning?1-smooth((tick-f.whip.returnTick)/12):1-smooth(f.whip.remaining/1.08);
      x+=s*.47*load;y+=.23*load;z-=.21*load;
    }
    if (f.mode === "cornered" && arm) {
      x = s * 0.92;
      y = 0.13;
      z = -0.3;
    }
    if (f.mode === "rush" && arm && u > 0.48) {
      const check=f.rush?.check;
      const spread = check?smooth((check.age/f.duration-.48)/.28)*(1-smooth((f.age-check.age)/12)):
        smooth((u - 0.48) / 0.28);
      x += s * spread * 1.32;
      y += spread * 0.65;
      z += spread * 0.53;
    }
    if (crossing(f) && a.rules>=39) {
      const rope=ropeTravel(u,f.mode==="ring-in",style.lead);
      const near=s===style.lead,upper=j.parent==="UpperArm",thigh=j.parent==="Thigh";
      if(arm){
        [x,y,z]=ropeArmVector(rope,near,upper,s,x,y,z);
      }else{
        const tuck=Math.max(near?rope.leadLeg:rope.trailLeg,rope.step*.30);
        y+=tuck*(thigh?.40:.17);
        z+=rope.glide*(.05-z)+tuck*(thigh?.83:-.62);
      }
    } else if (crossing(f)) {
      const glide = smooth(u / .34) * (1 - smooth((u-.63)/.37));
      if (arm) {
        x = s*.27;
        y += (1-y)*glide;
        z += (.08-z)*glide;
      } else z += (.04-z)*glide;
    }
    if (kick && lead && strike?.backTurn && !arm) {
      // Keep the line of the kick in the attacker's original frame as the
      // pelvis turns through it. Fold the knee before completing the turn.
      const chamber = rhythm.push;
      const extend = Math.max(0, swing);
      const thigh = j.parent === "Thigh";
      x = s * (0.14 + 0.16 * (chamber - extend));
      y = -1 + (thigh ? 0.97 : 0.88) * extend;
      z = thigh ? 0.12 + extend : -0.14 + 1.14 * extend;
      const yaw = extension?.yaw ?? strike.turn;
      const side = x * Math.cos(yaw) - z * Math.sin(yaw);
      z = x * Math.sin(yaw) + z * Math.cos(yaw);
      x = side;
    }
    if(plantIn && !arm) {
      // Lift the lead knee first. Bring the trail foot under the hips
      // before the separate paired throw clock takes over.
      const wave=Math.sin(Math.PI*smooth((strideIn-(s===style.lead?0:.39))/.61));
      const thigh=j.parent==="Thigh";
      z+=wave*(thigh?.45:-.28)+.18*plantIn*s*style.lead;
      y+=wave*(thigh?.17:.07);
    }
    if (attack && (f.action==="grapple_miss" || move?.category==="finisher") && arm) {
      x=s*(.2+.33*swing);
      y=(j.parent==="UpperArm"?-.67:.53)*(1-swing);
      z=.5+.72*swing;
    }
    if (attack && (extension || f.action==="aerial_elbow"))
      [x,y,z] = strikeLimb(f.action,j.parent,s,f.action==="aerial_elbow"?s===style.lead:lead,
        extension??rhythm,elbow,x,y,z);
    if(brow && arm){
      const cover=brow.cover+(s===brow.side?.24:-.17);
      const amount=brow.weight*(a.reducedMotion?.48:1);
      if(j.parent==="UpperArm"){
        x+=s*(.13-.18*cover)*amount;
        z+=cover*.30*amount-.24*extension.reach;
      }else{
        x-=s*cover*.19*amount;
        y+=cover*.44*amount;
        z-=cover*.21*amount+.37*extension.reach;
        y+=.47*extension.reach;
      }
    }
    if (splash) [x,y,z] = splashLimb(splash,j.parent,s);
    if (mat && arm) {
      const recover = smooth((rise-.52)/.48);
      const opening = Math.sin(mat.fall*Math.PI);
      x = s * (.58+.46*opening-.33*recover);
      y = j.parent==="UpperArm" ? -.9+.28*opening : -.91+1.72*recover;
      z = .06+.39*opening+.18*mat.recoil+recover*(j.parent==="UpperArm"?.5:.38);
    }
    if (arm && a.rules>=31 && mat?.protect && s===hurtSide) {
      const upper=j.parent==="UpperArm", face=!slam && f.reaction?.zone==="head";
      const amount=mat.protect;
      x+=((upper?.21:-.73)*s-x)*amount;
      y+=((upper?(face?-.23:-.89):(face?.96:.38))-y)*amount;
      z+=((upper?.77:.22)-z)*amount;
    }
    if (low && !throwing) [x,y,z] = fallLimb(f,u,j.parent,s);
    if (f.mode==="thrown" && !f.rear && !low && arm)
      [x,y,z] = releaseArms(flightTime,s,j.parent==="UpperArm",x,y,z);
    if(f.mode==="thrown" && throws[f.action]?.since===32 && !arm) {
      const side=throws[f.action].side;
      const tuck=Math.sin(Math.PI*smooth((flightTime-(s===side?.18:.09))/.72));
      const snap=Math.sin(Math.PI*smooth((flightTime-.67)/.33));
      x+=s*(.23*tuck+.14*snap);
      z+=(j.parent==="Thigh"?.63:-.76)*tuck*(s===side?1:.64);
      y+=j.parent==="Thigh"?.39*tuck:.44*snap;
    }
    if(slamBeat)[x,y,z]=breakfallLimb(slamBeat,s,j.parent,x,y,z);
    if(f.releaseMove?.escape && f.mode==="thrown") {
      const r=f.releaseMove;
      const start=Math.max(.53,r.escape/f.duration);
      const open=smooth((u-start)/(1-start));
      if(arm) {
        x+=(s*.87-x)*open;
        z+=((j.parent==="UpperArm"?-.57:.64)-z)*open;
        y+=(-.2-y)*open;
      } else {
        const thigh=j.parent==="Thigh",front=s===r.side;
        x+=(s*.18-x)*open;
        y+=((thigh?.23:-.13)-y)*open;
        z+=((thigh?(front?.74:.48):-.91)-z)*open;
      }
    }
    if (press) [x, y, z] = pressLimb(press, j.parent, s, x, y, z);
    if(air)[x,y,z]=airborneLimb(air,j.parent,s,[x,y,z]);
    if(f.mode==="jump" && !arm) {
      const high=(s===style.lead?1:.52)*(kineticJump?.tuck??arc);
      y+=high*(j.parent==="Thigh"?.59:.23);
      z+=high*(j.parent==="Thigh"?1.05:-.85);
      if(kineticJump)z+=kineticJump.landing*(j.parent==="Thigh"?.16:-.24);
    }
    if(kineticJump&&arm){
      const upper=j.parent==="UpperArm",swing=kineticJump.arm;
      x+=s*.12*swing;y+=swing*(upper?.35:.48);
      z+=swing*(s===style.lead?.46:.19)-.25*kineticJump.load+.18*kineticJump.landing;
    }
    if(skid&&arm){x+=s*.18*skid.weight;z+=.20*skid.weight;y+=.16*skid.weight;}
    if(landing&&arm){x+=s*.14*landing.weight;z+=.16*landing.weight;}
    if(pivoting&&arm){x+=s*.13*pivoting.weight;z+=s*pivoting.yaw*.6;}
    aim(a, j, x, y, z);
  }
  // A taller runner ducks into a brace while recovering from the
  // parried rush. Bend before planting, then let the hit unwind the
  // brace. Only the live reversal owns this pose, never a free strike.
  if(a.rules>=39 && (partner?.action==="wheel_kick" || partner?.action==="check_hook") && partner.returning &&
     partner.target===f.slot && (f.mode==="attack" && f.hit || f.mode==="stun" && partner.confirmed)){
    const height=fighters[f.id].physics.standingHeightM-fighters[partner.id].physics.standingHeightM;
    const shape=smooth((height-.08)/.27);
    const contact=Math.ceil(moveAt(partner.action,a.rules).anticipationDuration*60);
    const brace=(partner.action==="check_hook"?.55:1)*shape*smooth((partner.age-2)/(contact-2))*(1-smooth((partner.age-contact)/7));
    if(brace>0){
      a.pivot.position.y-=.166*brace;
      a.bones.abdomen?.rotateX(.11*brace);
      a.bones.chest.rotateX(.215*brace);
    }
  }
  const interrupted=a.cornerDismount?.kind==="interrupted"?a.cornerDismount:null;
  const groundHeight=a.pivot.position.y;
  const blend = smooth(
    (tick - previous.since) / previous.duration,
  );
  if (blend < 1) {
    // Blend a rising counter around its pelvis. A linear interpolation of
    // the pivot origin would swing the hips in an arc through the mat.
    const rising=previous.diveCounter || (a.rules>=39 && f.flight && (f.action==="spring_uppercut"||f.action==="backspin_sweep"));
    const hip=rising?a.hipBind.clone().applyQuaternion(a.pivot.quaternion).add(a.pivot.position)
      .lerp(a.hipBind.clone().applyQuaternion(previous.rotation).add(previous.position),1-blend):null;
    a.pivot.position.lerp(previous.position, 1 - blend);
    a.pivot.quaternion.slerp(previous.rotation, 1 - blend);
    if(hip){
      // Carry the splash past the countering shoulder while recoiling.
      // The slight outward turn peaks midway and ends before support.
      if(previous.diveCounter==="frog_splash" && !a.reducedMotion){
        const yaw=-style.lead*.28*Math.sin(Math.PI*smooth((tick-previous.since)/5));
        a.pivot.quaternion.premultiply(fallYaw.setFromAxisAngle(fallYawAxis,yaw));
      }
      a.pivot.position.copy(hip).sub(a.hipBind.clone().applyQuaternion(a.pivot.quaternion));
    }
    for (const [bone, rot] of previous.joints)
      bone.quaternion.slerp(rot, 1 - blend);
    a.root.updateMatrixWorld(true);
  }
  // The ten-tick return to idle used to mask most of a three-tick
  // touchdown. Apply the planted load once, after the outgoing air pose.
  if(landing && a.responsive){
    pivot.position.y-=landing.drop;
    pivot.rotation.x+=landing.pitch;
    a.root.updateMatrixWorld(true);
  }
  if(interrupted){
    a.pivot.position.y=cornerInterruptionHeight(interrupted,tick,groundHeight);
    a.root.updateMatrixWorld(true);
  }
  if(f.rack?.origin && f.age<20) {
    const from=f.rack.origin;
    matBody(a,from,matPhase(from,style),style);
    groundGather(a,f);
    a.root.updateMatrixWorld(true);
  }
  if(a.rules>=26)variationPose(a,f);
  if(a.rules>=39 && chest && slamRecoil) {
    chest.rotateX(.17*slamRecoil);
    a.pivot.position.y-=.064*slamRecoil;
    a.root.updateMatrixWorld(true);
  }
  if(a.guardRead){
    guardBody(a,a.guardRead,heightDelta);
    a.root.updateMatrixWorld(true);
  }
  // Keep the authored headbutt above the waist, but give the feet
  // the same committed strike step as a standing hand attack.
  a.browRise=brow?smooth(heightDelta/.19):0;
  if(brow)a.planted=true;
  plantFeet(a, f, tick);
  matSupport(a,f,blend);
  if (!gear && f.mode !== "taunt") shapeGuard(a, f, Math.max(blend * (1 - sprint),a.guardRead?.load??0));
  if(a.rules>=39)objectHands(a,f,gear,card?.options?.equipmentPolicy?range:Infinity);
  if(a.rules>=39 && f.ropeLine)anchorApron(a,f,u);
}

// Use the same bounded arm solver as guards. Blend the catch and release
// without dragging the root or extending the fighter's reach.
const railPalm=new T.Vector3(),railPole=new T.Vector3(),railStart=new T.Vector3();
function anchorApron(actor,f,u){
  const weight=f.mode==="apron"?1:f.mode==="over-rope"?smooth((u-.76)/.24):
    f.mode==="climb-in"?1-smooth(u/.32):f.mode==="spilling"?1-smooth(u/.18):0;
  if(weight<=0)return;
  const {nx,nz,x,z}=f.ropeLine;
  for(const {side,arm} of actor.contacts){
    if(!arm)continue;
    arm.tip.getWorldPosition(railStart);
    railPalm.set(x-nz*side*.27,1.33,z+nx*side*.27).lerp(railStart,1-weight);
    railPole.set(nx*.35-nz*side*.65,-1,nz*.35+nx*side*.65);
    solveChain(arm,railPalm,railPole);
  }
}
