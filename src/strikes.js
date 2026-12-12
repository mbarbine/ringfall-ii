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
  if (id==="uppercut") {
    pivot.position.y += .053*reach - .133*load;
    pivot.rotation.x += .11*load-.092*reach;
    pivot.rotation.z += side*(.105*load-.066*reach);
    pivot.position.z += reach*clamp((range-.57)*.4,.02,.185);
    pivot.rotation.y -= side*(.27*reach+.13*follow);
  } else if (id==="headbutt") {
    // Keep the brow ahead of the chest and avoid pitching through a short target.
    const drive = smooth((time/wind-.31)/.69)*(1-smooth((time-wind-.04)/.26));
    const lean = clamp((range-.49)/1.68,.08,.37);
    pivot.rotation.x += (lean-pivot.rotation.x)*drive - .095*load;
    pivot.position.z += .096*drive - .05*load;
    pivot.position.y += drive*clamp(height*.76,-.22,.09);
    pivot.rotation.y *= 1-drive;
  } else if (id==="spear") {
    const drive = reach+.75*follow;
    pivot.position.y -= .15*load+.22*drive;
    pivot.position.z -= .54*drive;
    pivot.rotation.x += .59*drive;
    pivot.rotation.y += side*.43*drive;
  } else if (id==="high_kick") {
    pivot.position.z += .44*reach;
    pivot.position.y += .125*reach;
    pivot.rotation.x -= .42*reach;
    pivot.rotation.z -= side*.19*reach;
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
  if (arm && id==="uppercut")
    return upper ? [side*.18,-.77+.71*reach-.17*load,.41+.59*reach] :
      [-side*.2,.51+.56*reach-.53*load,.62-.19*reach-.47*follow];
  if (arm && id==="rebound") {
    const sweep = .66*reach+.34*follow;
    return [side*(.17+.96*sweep),upper?-.69+.72*reach:.68-.58*reach,.44+.54*reach];
  }
  if (!arm && /kick|roundhouse/.test(id) && !/spin|back|jump|knee/.test(id)) {
    const zone = strikeZone(id);
    const fold = load+.65*follow;
    const angle = (zone==="head"?1.89:zone==="leg"?.86:1.43)*reach;
    const bend = thigh ? .13+angle+.87*fold : -.15+angle-.71*fold;
    return [side*(.12+.19*fold),-Math.cos(bend),Math.sin(bend)];
  }
  return [x,y,z];
}
