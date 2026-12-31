// src/ensemble.js
import {groundRoll} from "./ground-roll.js";
import {surfaceContact} from './surface-contact.js';
import {supportBrokenTable} from './board-footing.js';
import {climbPose} from "./climb-pose.js";
import {chairPose} from "./chair-spot.js";
import {prepareRagdoll,resolveRagdolls,rigidWindow} from './rigid-ragdoll.js';
import {extended,freeClimb,meshClimb} from "./support-map.js";
import {settleLanding} from "./landing-response.js";
import {activeBody,support} from "./active-body.js";
import {clearCarryArms,clearCarryLegs,clearThrow,releaseTwist,clearChamber,limitDrive,openStance} from './carry-clearance.js';
import {resolveClothContact} from "./cloth-contact.js";
import {kinetic,responsive,timing} from "./kinetic-recovery.js";
import {ropeControl,rearControl} from "./grip-policy.js";
import {fitDive,supportSplash} from "./dive-pose.js";
import {diveResponse} from "./aerial-response.js";
import {impactAccent} from "./impact-accent.js";
import {sellRelease} from "./release-weight.js";
import { poseCard as poseRules30 } from "./legacy/rules30/src/ensemble.js";
import { poseCard as poseRules31 } from "./legacy/rules31/src/ensemble.js";
import { poseCard as poseRules32 } from "./legacy/rules32/src/ensemble.js";
import { poseCard as poseRules33 } from "./legacy/rules33/src/ensemble.js";
import { poseCard as poseRules34 } from "./legacy/rules34/src/ensemble.js";
import { poseCard as poseRules35 } from "./legacy/rules35/src/ensemble.js";
import { poseCard as poseRules36 } from "./legacy/rules36/src/ensemble.js";
import { poseCard as poseRules37 } from "./legacy/rules37/src/ensemble.js";
import { poseCard as poseRules38 } from "./legacy/rules38/src/ensemble.js";
import { fallMotion } from "./fall-motion.js";
import {fitLiftSupport,braceLiftReceiver,separateSignatureHeads,clearRecoveryHeads} from "./lift-support.js";
import {anticipateRail,releaseRail,articulatedFall,articulatedMatReaction} from "./articulated-response.js";
import {fitGroom} from "./closeup.js";
import { reactingGuard, clearGuards, facingGuard, poseTie, poseClutch, poseInside, redirectVisitor } from "./tie-pose.js";
import {matLimbs} from "./mat-pose.js";
import {fitLegDrop} from "./leg-drop-contact.js";
import { gripAnkle } from "./matwork.js";
import { fitAerialElbow,fitFrogSplash } from "./aerial-contact.js";
import { lariatFall, lariatContact, reactToFall } from "./fall-pose.js";
import { pose } from "./actors.js";
import {powerbombRecoil} from "./powerbomb-recoil.js";
import {conditionBreath} from "./condition-presentation.js";
import {impactSettle} from "./impact-settle.js";
import {applySpineRecoil} from "./spine-recoil.js";
import {fitCornerContacts,seatCorner} from "./corner-contact-fit.js";
import {fitCornerReach} from "./corner-reach-fit.js";
import {venues} from "./league.js";
import {contactEnd} from "./exchange.js";
import {moveAt} from "./league.js";
import { carryReceiver, pelvisRelease, releaseReceiver, followKick, followThrough, finishContacts, flightSupport, lockHands, strikeContact } from "./contact.js";
import { supportFlight } from "./landing-pose.js";
import { bracePress,fitGroundContact } from "./press-pose.js";
import { nearest, throwFamily } from "./simulation.js";
import { heldPiece } from "./environment.js";
import {combatPresentationFrame} from './combat-presentation.js';

// Both front pickups brace against the loaded arms. In the reverse
// booking the receiver is visited first, when those elbows are still
// following the unpaired animation. Always fit the lifter first, even
// on a seek where no previous grip was sampled.
function braceAfterLoad(f){
  return f.mode==="thrown" && !f.rear && !f.rack && !f.fromCarry &&
    (f.action==="dockyard_powerslam" || f.action==="foundry_spinebuster");
}

// Shared by the broadcast view, the tabletop and headless rig measurements.
// No match outcomes or random draws depend on rendering order.
export function poseCard(actors, m, blood = true, reduced = false) {
  m=combatPresentationFrame(m);
  if(!extended(m))surfaceContact(actors,m);
  if(m.version<39)for(const actor of actors)if(actor?.ringwear?.cloth.visible){
    actor.ringwear.cloth.visible=false;
    actor.ringwear.contact.clear();
  }
  if (m.version === 30) return poseRules30(actors, m, blood);
  if (m.version === 31) return poseRules31(actors, m, blood);
  if (m.version === 32) return poseRules32(actors, m, blood);
  if (m.version === 33) return poseRules33(actors, m, blood);
  if (m.version === 34) return poseRules34(actors, m, blood);
  if (m.version === 35) return poseRules35(actors, m, blood);
  if (m.version === 36) return poseRules36(actors, m, blood);
  if (m.version === 37) return poseRules37(actors, m, blood);
  if (m.version === 38) return poseRules38(actors, m, blood);
  for (const [i, actor] of actors.entries()) {
    const f = m.players[i];
    if (!f) continue;
    const partner = f.target == null ? nearest(m, f) : m.players[f.target];
    actor.rules=m.version;
    actor.rearControl=rearControl(m);
    actor.kinetic=kinetic(m);
    actor.responsive=responsive(m);
    actor.timing=timing(m);
    actor.ropeControl=ropeControl(m);
    if(actor.qualification)actor.qualification={};
    actor.discipline=m.version>=31 && f.slot===0?m.options?.discipline:f.cornerStyle;
    const gear=heldPiece(m,f.slot);
    actor.diveReaction=reduced?null:diveResponse(m,f);
    actor.reducedMotion=reduced;
    actor.impactAccent=reduced?null:impactAccent(m,f);
    pose(actor,f,m.tick,partner,blood,gear,reduced?0:powerbombRecoil(f,m),m);
    if(m.version>=39)seatCorner(actor,f,venues[m.options.venue],m.tick);
    if(actor.qualification&&actor.cornerDismount)actor.qualification.cornerDismount={...actor.cornerDismount};
    if(m.version>=39&&!reduced&&!gear){
      conditionBreath(actor,f,m.tick);
      sellRelease(actor,f,m);
      // Keep the existing fall/paired/contact solvers authoritative. The
      // attacker's secondary recoil starts after its authored contact window.
      const move=f.mode==="attack"?moveAt(f.action,m.version):null;
      const after=move?f.actionStartedAt+Math.floor(contactEnd(move)*60)+1:null;
      if(f.mode==="stun"||move&&Number.isFinite(after)){
        const s=impactSettle(f,m.events,m.tick,after);
        applySpineRecoil(actor,s,f.mode==="stun"?f.reaction?.zone:undefined);
      }
    }
    if(m.version>=39 && !["down","thrown"].includes(f.mode))followThrough(actor,m.tick);
    if(m.version>=39 && f.mode==="perched")fitCornerContacts(actor,f,venues[m.options.venue]);
  }
  if(m.version>=23)for(const f of m.players)
    if(f.target!=null)fitGroundContact(actors[f.slot],actors[f.target],f);
  if(m.version>=21)for(const [i,actor] of actors.entries()) {
    const f=m.players[i];
    if(f && !heldPiece(m,f.slot))facingGuard(actor,f,nearest(m,f),m.tick);
  }
  if(m.version>=39)for(const a of m.players) {
    if(a.mode!=="ready" || a.eliminated || reactingGuard(a,m.tick) || a.salute || a.exploring || heldPiece(m,a.slot))continue;
    for(const b of m.players) {
      if(actors[a.slot]?.responsive && b.mode==="stun" && !b.reaction && !b.eliminated &&
         b.outside===a.outside && actors[b.slot] && Math.hypot(a.x-b.x,a.z-b.z)<=1.15 && !heldPiece(m,b.slot) &&
         m.events.findLast(e=>e.t===b.actionStartedAt && e.type==="reversal" && e.slot===a.slot && e.target===b.slot))
        clearRecoveryHeads(actors[a.slot],actors[b.slot]);
      if(a.slot>=b.slot || b.mode!=="ready" || b.eliminated || reactingGuard(b,m.tick) || b.salute ||
          b.exploring || b.outside!==a.outside || Math.hypot(a.x-b.x,a.z-b.z)>1.15 ||
          heldPiece(m,b.slot) || !actors[a.slot] || !actors[b.slot])continue;
      if(actors[a.slot].responsive)clearRecoveryHeads(actors[a.slot],actors[b.slot]);
      clearGuards(actors[a.slot],actors[b.slot]);
    }
  }
  for (const [i, actor] of actors.entries()) {
    const f = m.players[i];
    if (f?.mode === "thrown" || f?.mode === "carried" || f?.rack?.exit)
      carryReceiver(actor, actors[f.target], f, throwFamily(f.action ?? ""));
    if(m.version>=21 && f) {
      lariatFall(actor,f,actors[f.target]);
      if((m.version<39 || actor.lightRig) && (m.version===21 || f.mode!=="down" || (!f.landed && f.age<=24)))
        reactToFall(actor,f,m);
    }
    if (f?.mode==="thrown" && m.version>=12 && !pelvisRelease(f,m.version)) supportFlight(actor,f,m);
    if (actor.press && !actor.press.owner) bracePress(actor, actors[f.target]);
  }
  if(m.version>=21)for(const f of m.players)
    if(f.target!=null){
      fitAerialElbow(actors[f.slot],f,actors[f.target],m.players[f.target]);
      if(m.version>=39)fitFrogSplash(actors[f.slot],f,actors[f.target],m.players[f.target]);
    }
  if(m.version>=39)for(const f of m.players)
    if(f.mode==="throw" && f.target!=null){
      fitLiftSupport(actors[f.slot],actors[f.target],f,m.players[f.target]);
      separateSignatureHeads(actors[f.slot],actors[f.target],f);
    }
  if(m.version>=39)for(const f of m.players)if(pelvisRelease(f,m.version)) {
    releaseReceiver(actors[f.slot],actors[f.target],f);
    supportFlight(actors[f.slot],f,m);
  }
  if(extended(m))for(const f of m.players){
    if(f.mode==="carried"&&f.rack)clearCarryLegs(actors[f.slot],actors[f.target]);
    if(f.mode==="thrown")clearThrow(actors[f.slot],actors[f.target],f,m.players[f.target]);
    // Body dives and held items have their own contact targets.
    if(f.mode==="attack"&&!f.flight&&!f.airFrom&&f.action!=="spear"&&!heldPiece(m,f.slot)&&
        f.target!=null&&m.players[f.target]?.mode==="ready"&&f.outside===m.players[f.target].outside)
      limitDrive(actors[f.slot],actors[f.target]);
  }
  for (const [i, actor] of actors.entries()) {
    const f = m.players[i];
    if (f?.target == null) continue;
    const partner = actors[f.target];
    if (actor.press?.owner) bracePress(actor, partner);
    if(m.version<39 || !braceAfterLoad(f))lockHands(actor,f,partner);
    gripAnkle(actor, f, partner);
    const receiver=m.players[f.target];
    // A clean strike can put a standing rival down in this very tick.
    // Fractional room/replay samples still belong to that first impact
    // tick. Do not retarget recovery to an older fall or another strike.
    const contactAt=receiver?.reaction?.t;
    const freshKnockdown=m.version>=39 && f.hit && f.confirmed && receiver?.mode==="down" &&
      Number.isFinite(contactAt) && m.tick>=contactAt && m.tick<contactAt+1 &&
      contactAt>=(f.actionStart??f.actionStartedAt) && contactAt>=f.actionStartedAt &&
      m.events.some(e=>e.t===contactAt&&e.outcome==="hit"&&e.attacker===f.slot&&
        e.defender===receiver.slot&&e.move===f.action&&
        (e.actionInstance==null||e.actionInstance===f.actionInstance));
    strikeContact(actor, f, partner, receiver, freshKnockdown);
    if(m.version>=39 && f.action==="grapple_miss")fitCornerReach(actor,partner,f,m.players[f.target],m);
    if(m.version>=21)lariatContact(actor,f,partner);
  }
  for (const f of m.players) {
    if(m.version>=39 && f.mode==="thrown"){
      if(braceAfterLoad(f))lockHands(actors[f.slot],f,actors[f.target]);
      braceLiftReceiver(actors[f.slot],actors[f.target],f);
    }
    if(m.version>=26 && f.mode==="trapped" && m.players[f.target]?.mode==="lock")
      poseClutch(actors[f.target],actors[f.slot],f,m.tick);
    if(m.version>=21 && f.mode==="grip" && m.players[f.target]?.mode==="held")
      poseTie(actors[f.slot],actors[f.target],f,m.players[f.target],m.tick);
    if (f.mode==="grip" && f.inside && m.players[f.target]?.mode === "held")
      poseInside(actors[f.slot],actors[f.target],f.inside,m.tick,f.rear);
  }
  for(const mode of ["grounded","mat"])for(const f of m.players)
    if(f.mode===mode && f.matPlay)matLimbs(actors[f.slot],f,actors[f.target],m.players[f.target]);
  if(m.version>=39 && !reduced)for(const f of m.players)
    if(f.mode==="mat" && f.action==="leg_drop")fitLegDrop(actors[f.slot],f,actors[f.target],m.players[f.target],m);
  if(m.version>=39)for(const f of m.players){
    if(f.mode==="stun"||f.airFrom&&f.target!=null)fitDive(actors[f.slot],f,actors[f.target],m.players[f.target],m);
  }
  redirectVisitor(actors,m);
  const bodies=[];
  for (const [i,actor] of actors.entries()) {
    const f=m.players[i];
    const soleWeight=followKick(actor,m.tick,f,m);
    // The fallback already models post-impact tip motion. Applying the
    // previous sample's velocity limit a second time makes a rewind diverge.
    const settling=f.mode==="down" && f.age<(f.landed?5:24);
    if(m.version<39 || actor.lightRig && (settling || f.mode==="thrown"))followThrough(actor,m.tick);
    if(m.version>=39 && f.mode==="thrown")anticipateRail(actor,f,m);
    const rigid=!reduced&&meshClimb(m)&&rigidWindow(actor,f,m);
    if(rigid)actor.articulatedContacts=0;
    else if(m.version>=39 && !actor.lightRig)articulatedFall(actor,f,m,reduced);
    else if(m.version>=22)fallMotion(actor,f,m);
    if(m.version>=39 && !reduced && !rigid)activeBody(actor,f,m);
    if(m.version>=39 && f.mode==="grounded"){
      const limbs=articulatedMatReaction(actor,f,m);
      if(actor.qualification)actor.qualification.matLimbs=limbs;
    }
    if(m.version>=39){
      releaseRail(actor,f,m);
      flightSupport(actor,f);
      finishContacts(actor,m.tick,f,soleWeight);
      if(!reduced)groundRoll(actor,f,m.tick);
      if(extended(m)&&f.mode==="carried"&&f.rack)clearCarryArms(actor);
      if(extended(m)&&f.mode==="throw"&&!f.rack)openStance(actor,f);
      if(extended(m)&&["throw","thrown","carried","carrier"].includes(f.mode))releaseTwist(actor);
      const attack=extended(m)&&f.mode==="attack"?moveAt(f.action,m.version):null;
      if(attack?.animationKey==="kick"){
        const knee=/knee|wizard/.test(f.action);
        if(actor.bracedKnee!==m.tick&&(!knee||!f.hit))
          clearChamber(actor);
        releaseTwist(actor);
      }
    }
    if(f?.climb || f?.dropHeight || f?.mode==='unseat')climbPose(actor,f,reduced,m.players,freeClimb(m));
    if(rigid){
      const body=prepareRagdoll(actor,f,m,rigid);
      if(body)bodies.push(body);
    }
    else if(!reduced && freeClimb(m) && settleLanding(actor,f,m))support(actor);
  }
  if(bodies.length){
    if(extended(m))resolveRagdolls(bodies);
    else for(const body of bodies)resolveRagdolls([body]);
  }
  for(const [i,actor] of actors.entries()){
    const f=m.players[i];
    if(meshClimb(m)&&m.table?.broken)supportBrokenTable(actor,f,m,reduced);
    fitGroom(actor,actors[f?.target]);
  }
  if(m.version>=39){
    for(const f of m.players)if(f.mode==="attack" && f.action==="frog_splash" && f.target!=null)
      supportSplash(actors[f.slot],f,actors[f.target],m.players[f.target],m.tick);
    // Solve the seated partner first in either player order.
    for(const f of m.players)if(f.mode==="seated" || f.mode==="chair-turn" || f.mode==="down"&&f.reaction?.seatFall)
      chairPose(actors[f.slot],f,actors,reduced);
    for(const f of m.players)if(f.mode==="seating")chairPose(actors[f.slot],f,actors,reduced);
  }
  // Both partners must have finished their pose before mapping palm pressure.
  if(m.version>=39)for(const f of m.players){
    const actor=actors[f.slot];
    actor.ringwear?.update(f,m.tick,reduced,actor.lightRig,actors[f.target]?.bones,true);
  }
  if(m.version>=39)resolveClothContact(actors,meshClimb(m),extended(m)&&!reduced?m.tick:null);
  if(extended(m))surfaceContact(actors,m,reduced);
}
