// src/ensemble.js
import { fallMotion } from "./fall-motion.js";
import { reactingGuard, clearGuards, facingGuard, poseTie, poseClutch, poseInside, redirectVisitor } from "./tie-pose.js";
import {matLimbs} from "./mat-pose.js";
import { gripAnkle } from "./matwork.js";
import { fitAerialElbow } from "./aerial-contact.js";
import { lariatFall, lariatContact, reactToFall } from "./fall-pose.js";
import { pose } from "./actors.js";
import { carryReceiver, followKick, followThrough, lockHands, strikeContact } from "./contact.js";
import { supportFlight } from "./landing-pose.js";
import { bracePress,fitGroundContact } from "./press-pose.js";
import { nearest, throwFamily } from "./simulation.js";
import { heldPiece } from "./environment.js";

// Shared by the broadcast view, the tabletop and headless rig measurements.
// No match outcomes or random draws depend on rendering order.
export function poseCard(actors, m, blood = true) {
  for (const [i, actor] of actors.entries()) {
    const f = m.players[i];
    if (!f) continue;
    const partner = f.target == null ? nearest(m, f) : m.players[f.target];
    actor.rules=m.version;
    actor.discipline=m.version>=31 && f.slot===0?m.options?.discipline:f.cornerStyle;
    pose(actor, f, m.tick, partner, blood, heldPiece(m, f.slot));
  }
  if(m.version>=23)for(const f of m.players)
    if(f.target!=null)fitGroundContact(actors[f.slot],actors[f.target],f);
  if(m.version>=21)for(const [i,actor] of actors.entries()) {
    const f=m.players[i];
    if(f && !heldPiece(m,f.slot))facingGuard(actor,f,nearest(m,f),m.tick);
  }
  if(m.version>=30)for(const a of m.players) {
    if(a.mode!=="ready" || a.eliminated || reactingGuard(a,m.tick) || a.salute || a.exploring || heldPiece(m,a.slot))continue;
    for(const b of m.players) {
      if(a.slot>=b.slot || b.mode!=="ready" || b.eliminated || reactingGuard(b,m.tick) || b.salute ||
          b.exploring || b.outside!==a.outside || Math.hypot(a.x-b.x,a.z-b.z)>1.15 ||
          heldPiece(m,b.slot) || !actors[a.slot] || !actors[b.slot])continue;
      clearGuards(actors[a.slot],actors[b.slot]);
    }
  }
  for (const [i, actor] of actors.entries()) {
    const f = m.players[i];
    if (f?.mode === "thrown" || f?.mode === "carried" || f?.rack?.exit)
      carryReceiver(actor, actors[f.target], f, throwFamily(f.action ?? ""));
    if(m.version>=21 && f) {
      lariatFall(actor,f,actors[f.target]);
      if(m.version===21 || f.mode!=="down" || (!f.landed && f.age<=24))
        reactToFall(actor,f,m);
    }
    if (f?.mode==="thrown" && m.version>=12) supportFlight(actor,f,m);
    if (actor.press && !actor.press.owner) bracePress(actor, actors[f.target]);
  }
  if(m.version>=21)for(const f of m.players)
    if(f.target!=null)fitAerialElbow(actors[f.slot],f,actors[f.target],m.players[f.target]);
  for (const [i, actor] of actors.entries()) {
    const f = m.players[i];
    if (f?.target == null) continue;
    const partner = actors[f.target];
    if (actor.press?.owner) bracePress(actor, partner);
    lockHands(actor, f, partner);
    gripAnkle(actor, f, partner);
    strikeContact(actor, f, partner, m.players[f.target]);
    if(m.version>=21)lariatContact(actor,f,partner);
  }
  for (const f of m.players) {
    if(m.version>=26 && f.mode==="trapped" && m.players[f.target]?.mode==="lock")
      poseClutch(actors[f.target],actors[f.slot],f,m.tick);
    if(m.version>=21 && f.mode==="grip" && m.players[f.target]?.mode==="held")
      poseTie(actors[f.slot],actors[f.target],f,m.players[f.target]);
    if (f.mode==="grip" && f.inside && m.players[f.target]?.mode === "held")
      poseInside(actors[f.slot],actors[f.target],f.inside,m.tick);
  }
  for(const mode of ["grounded","mat"])for(const f of m.players)
    if(f.mode===mode && f.matPlay)matLimbs(actors[f.slot],f,actors[f.target]);
  redirectVisitor(actors,m);
  for (const [i,actor] of actors.entries()) {
    followKick(actor, m.tick);
    followThrough(actor, m.tick);
    if(m.version>=22)fallMotion(actor,m.players[i],m);
  }
}
