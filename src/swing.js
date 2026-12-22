// src/swing.js
// The unassisted path is the same for a whiff and a hit. Contact IK adds
// the final adjustment only while the limb is in reach of the opponent.
import {standingDetail,handPath} from "./standing-strike-detail.js";
import {strikes} from "./spotbook.js";
import {traceKick,kickLane} from "./footwork.js";
import {kickChoreography} from "./kick-choreography.js";
import {kickRecovery} from "./kick-performance.js";
import {Vector3} from "three";
import {contactZone} from "./impact.js";

const saturate=t=>Math.max(0,Math.min(1,t));
function ease(t) {
  t=saturate(t);
  return t*t*(3-2*t);
}
const home=new Vector3(),start=new Vector3(),end=new Vector3(),hand=new Vector3();
const local=new Vector3(),pole=new Vector3(),anchor=new Vector3();

export function freeSwing(actor,f,move,solve) {
  if (!move || !["quick","heavy"].includes(move.category) ||
      ["spear","headbutt","stiff_arm"].includes(f.action)) return;
  const side=actor.strikeSide;
  const limb=actor.contacts[side<0?0:1];
  const wind=move.anticipationDuration, time=f.age/60, phase=time/wind;
  const out=time-wind;
  const zone=contactZone(f.action);
  const kick=!!actor.kickingSide;
  const chain=kick?limb.leg:limb.arm;
  if (!chain) return;
  const reach=chain.first+chain.second;
  const quick=f.action==="jab" || f.action==="high_punch" || strikes[f.action]?.since===31;
  const rise=ease(phase/(quick?.21:.34));
  const extend=quick ? ease(phase) : ease((phase-.31)/.69);
  const retract=ease((out-(kick?.052:.036))/(kick?.26:.185));
  const finish=ease((out-.02)/.12);
  const through=extend*(1-retract);
  if (!rise) return;
  chain.upper.getWorldPosition(start);
  actor.root.worldToLocal(start);
  chain.tip.getWorldPosition(hand);

  if (f.action==="rebound") {
    // Open the arm even on a clean miss. The forearm sweeps through
    // shoulder height before folding back to the guard.
    const arc=1.49-2.46*ease((phase-.39)/1.19);
    const lowering=ease((out-.074)/.19);
    end.set(side*Math.sin(arc),.01-.47*lowering,Math.cos(arc));
    end.normalize().multiplyScalar(reach*.96).add(start);
    actor.root.localToWorld(end);
    hand.lerp(end,ease(phase/.58)*(1-ease((out-.153)/.17)));
    pole.set(side,.14,-.23);
  } else if (f.action==="diving_forearm") {
    const cross=ease((phase-.27)/.91);
    end.set(side*(.74-1.18*cross),.18+.18*cross,.54+.38*cross);
    end.normalize().multiplyScalar(reach*(.69+.20*through)).add(start);
    actor.root.localToWorld(end);
    hand.lerp(end,rise*(1-ease((out-.09)/.23)));
    pole.set(side,.14,-.43);
  } else if (kick) {
    if (/knee|wizard/.test(f.action) || (f.hit && out<.045)) return;
    // Fold the heel toward the hamstring, fan out on a round kick and
    // refold the knee before the next step. Preserve the takeoff on leaps.
    const arc=/roundhouse|hook|arc_|crescent|tornado|spin|calf|sweep/.test(f.action);
    const chamber=ease(phase/.57)*(1-ease((out-.14)/.22));
    const tuck=chamber*(1-through);
    const lift=zone==="head"?.83:zone==="leg"?-.56:.34;
    const distance=Math.sqrt(1-lift*lift);
    end.set(side*(arc?.38:.085)*(1-extend)-side*(arc?.31:.04)*finish,lift,distance);
    end.normalize().multiplyScalar(.997*reach).add(start);
    local.copy(start);
    local.x+=side*(.09+tuck*(arc?.36:.12));
    local.z+=.08+.28*tuck;
    if (actor.turning) {
      // Keep the heel folded beside the turning hip until the last
      // quarter turn. Let the boot cut across on the follow-through.
      const arc=side*Math.PI*ease(phase/.79);
      local.x+=.26*Math.sin(arc)*tuck;
      local.z-=.46*Math.sin(Math.abs(arc))*tuck;
    }
    local.y+=reach*(-.95+.70*tuck);
    local.lerp(end,through);
    traceKick(local,f.action,side,phase);
    // Current-rules standing kicks use family-specific chamber and recoil.
    // Flight and spinning paths keep their own authored takeoff.
    const detail=actor.rules>=39 && !actor.turning && !actor.runningStrike && !f.flight && !f.airFrom
      ?kickChoreography(kickLane(f.action),zone,phase,out,side,reach):null;
    const recovery=detail && kickRecovery(kickLane(f.action),zone,f.age,f.duration,wind,side,reach);
    if(detail){
      local.x+=detail.x+recovery.x;local.y+=detail.y+recovery.y;
      local.z+=detail.z+recovery.z;
    }
    const gain=rise*(1-ease((out-.22)/.16));
    if (gain > .5 && !f.hit) actor.kickTarget = actor.transition.tick;
    actor.root.localToWorld(local);
    // Keep the early part of a spin independent from the trunk's full turn.
    hand.lerp(local,gain*(f.hit ? retract : 1));
    pole.set(side*(arc?.58:.18)+(detail?.poleX??0)+(recovery?.poleX??0),.63+(detail?.poleY??0),1+(detail?.poleZ??0));
  } else {
    const hook=/hook|heavy|slap/.test(f.action);
    const rising=f.action.endsWith("uppercut") || f.action==="shovel_hook";
    const over=f.action==="head_bop" || f.action==="chop";
    const face=zone==="head";
    const draw=quick ? 0 : Math.sin(Math.PI*ease(phase/.79));
    actor.bones.head.getWorldPosition(home);
    actor.root.worldToLocal(home);
    home.x+=side*.168;
    home.y-=.10;
    home.z+=actor.planted ? .147 : .205;
    // Pull back to the ribs for an uppercut, outside the shoulder for a
    // hook, and above the brow for an overhand. Then unwind on a curve.
    local.copy(home);
    local.x+=side*(hook?.205:.055)*draw;
    local.y+=(over?.22:rising?-.41:-.096)*draw;
    local.z-=draw*(hook?.15:.10);
    end.set(-side*(hook?.31+.42*finish:.18),
      rising?.26+.46*finish:over?.19-.36*finish:face?.30:-.11,1);
    end.normalize().multiplyScalar(reach*(hook?.91:.995)).add(start);
    if(f.action==="corkscrew_uppercut")local.x+=side*.19*draw;
    if(f.action==="check_hook")local.y-=.148*draw;
    local.lerp(end,through);
    const bend=4*through*(1-through);
    local.x+=side*(hook?.245:.041)*bend*(out<0?1:-.44);
    if (rising) local.y-=.17*bend*(out<0?1:-.6);
    if (over) local.y+=.18*bend;
    pole.set(side*(hook?1.18:.61),hook?-.24:-1,-.30);
    handPath(local,pole,standingDetail(actor,f),f,Math.ceil(wind*60),side,reach,actor.motion?.width??0,hook);
    actor.root.localToWorld(local);
    hand.lerp(local,rise*(1-ease((out-.195)/(actor.planted?.116:.19))));
  }
  const accent=strikes[f.action];
  if(accent) {
    const arc=Math.sin(Math.PI*ease(phase))-.57*Math.sin(Math.PI*ease(out/.23));
    local.set(side*accent.bow,accent.arc,-Math.abs(accent.bow)*.44);
    hand.addScaledVector(local.applyQuaternion(actor.root.quaternion),arc);
    pole.x+=side*accent.coil*arc;
    if(accent.entry) {
      const arc2=Math.sin(2*Math.PI*ease(phase)),prep=Math.sin(Math.PI*ease(phase/.58));
      if(accent.since===31) {
        // A second short arc around the shoulder or knee, zero at contact.
        const flick=accent.entry==="flick", low=accent.entry==="skim";
        local.set(side*(low?.11:flick?-.04:.075)*arc2,
          (low?-.093:flick?.052:.11)*prep,(flick?.12:-.055)*prep);
        hand.add(local.applyQuaternion(actor.root.quaternion));
      }
      const reverse=accent.entry==="switch" || accent.entry==="draw";
      local.set(side*(reverse?.155*arc2:0),accent.entry==="dip"?-.13*prep:
        accent.entry==="sail"?.14*arc2:0,accent.entry==="check"?.19*prep:-.083*prep);
      hand.add(local.applyQuaternion(actor.root.quaternion));
    }
  }
  anchor.copy(pole).applyQuaternion(actor.root.quaternion);
  solve(chain,hand,anchor);
}
