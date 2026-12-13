// src/ensemble.js
import { poseInside, redirectVisitor } from "./tie-pose.js";
import {matLimbs} from "./mat-pose.js";
import { gripAnkle } from "./matwork.js";
import { pose } from "./actors.js";
import { carryReceiver, followKick, followThrough, lockHands, strikeContact } from "./contact.js";
import { supportFlight } from "./landing-pose.js";
import { bracePress } from "./press-pose.js";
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
    pose(actor, f, m.tick, partner, blood, heldPiece(m, f.slot));
  }
  for (const [i, actor] of actors.entries()) {
    const f = m.players[i];
    if (f?.mode === "thrown" || f?.mode === "carried" || f?.rack?.exit)
      carryReceiver(actor, actors[f.target], f, throwFamily(f.action ?? ""));
    if (f?.mode==="thrown" && m.version>=12) supportFlight(actor,f,m);
    if (actor.press && !actor.press.owner) bracePress(actor, actors[f.target]);
  }
  for (const [i, actor] of actors.entries()) {
    const f = m.players[i];
    if (f?.target == null) continue;
    const partner = actors[f.target];
    if (actor.press?.owner) bracePress(actor, partner);
    lockHands(actor, f, partner);
    gripAnkle(actor, f, partner);
    strikeContact(actor, f, partner, m.players[f.target]);
  }
  for (const f of m.players) {
    if (f.mode==="grip" && f.inside && m.players[f.target]?.mode === "held")
      poseInside(actors[f.slot],actors[f.target],f.inside,m.tick);
  }
  for(const mode of ["grounded","mat"])for(const f of m.players)
    if(f.mode===mode && f.matPlay)matLimbs(actors[f.slot],f,actors[f.target]);
  redirectVisitor(actors,m);
  for (const actor of actors) {
    followKick(actor, m.tick);
    followThrough(actor, m.tick);
  }
}
