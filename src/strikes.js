// src/strikes.js
import { smooth } from "./motion.js";
import { strikeZone } from "./impact.js";

const clamp = (n,lo,hi) => Math.max(lo, Math.min(hi,n));

// The clock drives both preparation and contact. No frame-dependent random
// offsets: a paused replay must show the same leading shoulder and knee.
export function loadStrike(pivot,id,side,time,wind,range,height,rhythm) {
  const reach = Math.max(0,rhythm.reach);
  const load = rhythm.coil/.16;
  const follow = smooth((time-wind)/.14)*(1-smooth((time-wind-.14)/.2));
  if(id==="return_high_cross") {
    pivot.position.x+=side*(.067*load-.047*reach);
    pivot.position.y-=.076*load;
    pivot.position.z+=clamp((range-.71)*.57,.025,.17)*reach;
    pivot.rotation.z-=side*(.16*load-.09*reach);
    pivot.rotation.y+=side*(.24*load-.35*reach-.1*follow);
  } else if(id==="check_hook") {
    pivot.position.x-=side*(.094*load+.055*follow);
    pivot.position.y-=.085*load;
    pivot.position.z+=.12*reach;
    pivot.rotation.z+=side*(.23*load-.12*reach);
    pivot.rotation.y-=side*(.41*reach+.23*follow);
  } else if(id==="corkscrew_uppercut") {
    pivot.position.y+=.065*reach-.183*load;
    pivot.position.z+=.17*reach;
    pivot.rotation.y+=side*(.27*load-.48*reach-.11*follow);
    pivot.rotation.x+=.19*load-.11*reach;
    pivot.rotation.z+=side*(.16*load-.085*reach);
  } else if (id==="jab" || id==="rail_cross" || id==="high_punch" || id==="shovel_hook") {
    const cross = id==="rail_cross", low = id==="shovel_hook";
    const shift = clamp((range-.75)*.49,0,id==="jab" ? .05 : .16);
    pivot.position.z += shift*reach - .045*load;
    pivot.position.y += (low?-.12:.025)*reach - (low?.14:.05)*load;
    pivot.rotation.x += (low?.105:.035)*reach;
    pivot.rotation.y -= side*((cross?.23:.11)*reach+.07*follow);
  } else if (id==="step_kick" || id==="front_kick" || id==="arc_kick") {
    const high = id==="arc_kick";
    pivot.position.z += (high?.4:.28)*reach;
    pivot.rotation.x -= (high?.36:.24)*reach;
    pivot.rotation.z -= side*.14*reach;
    pivot.position.y += (high?.155:.06)*reach-.06*load;
  } else if (id==="uppercut") {
    pivot.position.y += .053*reach - .133*load;
    pivot.rotation.x += .11*load-.092*reach;
    pivot.rotation.z += side*(.105*load-.066*reach);
    pivot.position.z += reach*clamp((range-.57)*.4,.02,.185);
    pivot.rotation.y -= side*(.27*reach+.13*follow);
  } else if (id==="head_bop") {
    pivot.rotation.x += .082*reach-.095*load;
    pivot.position.z += .068*reach;
  } else if (/knee|wizard/.test(id)) {
    pivot.position.z += clamp(range-.455,.18,.42)*reach;
    pivot.rotation.x -= .08*reach;
    pivot.position.y += .078*reach;
  } else if (id==="headbutt") {
    // Keep the brow ahead of the chest and avoid pitching through a short target.
    const drive = smooth((time/wind-.31)/.69)*(1-smooth((time-wind-.04)/.26));
    const lean = clamp((range-.394)/1.68,.08,.38);
    pivot.rotation.x += (lean-pivot.rotation.x)*drive - .095*load;
    pivot.position.z += .096*drive - .05*load;
    pivot.position.y += drive*clamp(height*.76,-.22,.09);
    pivot.rotation.y *= 1-drive;
  } else if (id==="spear") {
    const drive = reach+.75*follow;
    pivot.position.y -= .15*load+.095*drive;
    pivot.position.z -= .42*drive;
    pivot.rotation.x += .59*drive;
    pivot.rotation.y += side*.43*drive;
  } else if (/high_kick|superkick|wheel_kick|heel_drop|crescent|axe|roundhouse|hook_kick/.test(id)) {
    // A fixed forward drive crowded the kicker into the other torso
    // after a close parry. Leave room for the bent knee to open.
    const rise = Math.max(0,height - .10);
    // A full turn carries the striking hip back during the wind-up.
    const turning = /^(spinning_roundhouse|spinning_hook_kick|heel_hook_kick)$/.test(id);
    pivot.position.z += (turning ? .43 : clamp(range - .56 + rise,.16,.43))*reach;
    pivot.position.y += .155*reach;
    pivot.rotation.x -= .38*reach;
    pivot.rotation.z -= side*.155*reach;
  } else if (/side_kick|thrust_kick|dropkick|back_kick/.test(id)) {
    pivot.position.z += .21*reach;
    pivot.rotation.x -= .16*reach;
  } else if (id==="rebound") {
    pivot.rotation.y -= side*(.48*reach+.33*follow);
    pivot.position.z += .063*reach;
    pivot.rotation.x += .075*reach;
  }
  return {reach,load,follow};
}

export function strikeLimb(id,bone,side,lead,phase,elbow,x,y,z) {
  const {reach,load,follow} = phase;
  const upper = bone==="UpperArm", thigh=bone==="Thigh";
  const arm = upper || bone==="Forearm";
  if (id==="aerial_elbow") {
    if (arm && lead) return upper ? [side*(.26+.69*elbow),-.65,.47] : [-side*.56,.88,.41];
    if (arm) return [side*.56,upper?-.68:.32,.56];
    return [side*.14,thigh?-.97+.22*elbow:-1,thigh?.14+.61*elbow:-.2-.63*elbow];
  }
  if (arm && id==="spear") return upper ? [side*.42,-.42,.89] : [-side*.77,.15,.62];
  if (arm && id==="headbutt")
    return upper ? [side*(.24+.38*reach),-.8,.36] : [-side*.32,.45-.48*reach,.88];
  if (arm && id==="head_bop")
    return upper ? [side*.22,-.45+.93*(reach+load),.66] : [-side*.48,1-.89*reach,.35+.65*reach];
  if (!lead) return [x,y,z];
  if (arm && ["jab","rail_cross","high_punch","low_punch","shovel_hook"].includes(id)) {
    const high = id==="rail_cross" || id==="high_punch";
    const shovel = id==="shovel_hook";
    const sweep = shovel ? .78*(load+follow*.25) : 0;
    const rise = high?.26:shovel?-.08:-.025;
    return upper ? [side*(.24+sweep-.18*reach),-.72*(1-reach)+rise*reach,.52+.5*reach-.28*load] :
      [-side*(.21+.1*reach+sweep),.82*(1-reach)+rise*reach,.46+.57*reach-.22*load];
  }
  if (arm && (id==="uppercut" || id==="corkscrew_uppercut"))
    return upper ? [side*.18,-.77+.71*reach-.17*load,.41+.59*reach] :
      [-side*.2,.51+.56*reach-.53*load,.62-.19*reach-.47*follow];
  if (arm && id==="rebound") {
    const sweep = .66*reach+.34*follow;
    return [side*(.17+.96*sweep),upper?-.69+.72*reach:.68-.58*reach,.44+.54*reach];
  }
  if (!arm && /kick|roundhouse/.test(id) && !/spin|back|jump|knee/.test(id)) {
    const zone = id==="arc_kick"?"head":strikeZone(id);
    const fold = load+.85*follow;
    const sweep = /roundhouse|arc_kick|calf|wheel_kick|heel_drop|crescent/.test(id) ? .59*fold-.22*reach : 0;
    const angle = (zone==="head"?1.89:zone==="leg"?.86:1.43)*reach;
    const bend = thigh ? .13+angle+.87*fold : -.15+angle-.71*fold;
    return [side*(.12+.19*fold+sweep),-Math.cos(bend),Math.sin(bend)];
  }
  return [x,y,z];
}

export function splashLimb({tuck,stretch,rise},bone,s) {
  if (bone==="UpperArm") return [s*(.38+.63*stretch),-.9+.33*tuck,.47-.43*stretch];
  if (bone==="Forearm") return [-s*(.26+.65*tuck),.54-1.37*stretch,.65-.33*stretch];
  const thigh=bone==="Thigh", angle = thigh ? .12+1.45*tuck+.54*Math.sin(Math.PI*rise) : -.1-1.23*tuck-.28*stretch;
  return [s*(.13+.21*stretch),-Math.cos(angle),Math.sin(angle)];
}
