// src/matwork.js
import { Euler, Quaternion, Vector3 } from "three";
import { solveChain } from "./contact.js";
import { smooth } from "./motion.js";
import {cornerTakeoffHeight} from "./paired-motion.js";
import {directionalFall,directionalFallForPose} from "./strike-fall.js";
import {clearedCollapsePlan,allowsDirectionalFallback} from "./fall-presentation.js";

const localYaw=new Vector3(0,1,0), across=new Vector3(1,0,0);
const fallTurn=new Quaternion(),fallRecovery=new Quaternion();
const fallEuler=new Euler(0,0,0,"YXZ"), fallHip=new Vector3();
const wristSurface={tip:0,bend:0};

const point = new Vector3(), pole = new Vector3(), current = new Vector3();
const wrist = new Vector3(), elbow = new Vector3(), shoulder = new Vector3();
const surface = {tip:0,bend:0};
const rest = new Quaternion(), world = new Quaternion();
const fallTwist=new Quaternion(),fallBank=new Quaternion();
const up=new Vector3(0,1,0),forwardAxis=new Vector3(0,0,1);
const mix = (a,b,t) => a + (b-a)*t;

// Rotate around the pelvis instead of letting the heels describe a large arc.
// Lengths are in units of the fitted wrestler's own neutral hip height.
function place(actor, y, z, pitch, yaw, roll) {
  const pivot = actor.pivot, h = actor.hipBind.y;
  pivot.rotation.set(pitch,yaw,roll,"YXZ");
  point.copy(actor.hipBind).applyQuaternion(pivot.quaternion);
  pivot.position.set(-point.x,h*y-point.y,h*z-point.z);
  pivot.rotation.reorder("XYZ");
}

export function matPhase(f, style) {
  const catchFall = f.mode === "caught";
  if (!catchFall && f.mode !== "down") return null;
  const ticks = Math.max(1,Math.min(style.recoveryTicks+19,59,f.duration-(f.landed?10:24)));
  const rise = catchFall ? 0 : Math.max(0, 1-(f.duration-f.age)/ticks);
  const impact = catchFall ? f.age-46 : f.landed ? f.age : f.age-24;
  const fall = f.landed && !catchFall ? 1 : smooth(1+impact/(catchFall?21:24));
  const recoil = impact < 0 || impact > 18 ? 0 : Math.sin(impact*Math.PI/18)*Math.exp(-impact/10);
  const sit = smooth(rise/.43), kneel = smooth((rise-.27)/.43), drive = smooth((rise-.6)/.4);
  const lift = Math.sin(Math.PI*smooth(rise));
  // Keep the protecting hand through the first rolling get-up frame.
  // Clearing it on the input tick sends the wrist straight across the ribs.
  const rolling=f.rules>=39 && f.wake && (f.wake.x||f.wake.z);
  const protect=catchFall || f.wake && !rolling ? 0 : smooth((impact-4)/17)*(1-smooth(rise/.35))*
    (.81+.13*Math.sin(impact*.179)+.06*Math.cos(impact*.27));
  // The sit-up takes over the lift already supplied by the crawl. Otherwise
  // both poses pitch the trunk forward while the last stroke winds down.
  const plant=f.wake?.plant;
  const effort=f.crawl?.weight??(plant?plant.weight*(1-smooth((f.age-f.wake.start)/16)):0);
  const phase=f.crawl?.phase??plant?.phase??0;
  const crawl=effort*(1-sit);
  const strikePlan=clearedCollapsePlan(f);
  // Manual wake can shorten a knockdown at age 24; never retime an active fall.
  const initialDuration=Math.min(strikePlan?.downDuration??f.duration,84);
  const initialRecovery=Math.max(1,Math.min(style.recoveryTicks+19,59,initialDuration-24));
  const directionalEnd=Math.max(24,Math.min(36,initialDuration-initialRecovery));
  const directional=directionalFall(strikePlan,f.age,directionalEnd);
  return {rise,fall,sit,kneel,drive,lift,recoil,catchFall,protect:protect*(1-effort),crawl,
    phase,stroke:crawl?Math.sin(phase):0,...(strikePlan?{strikePlan,directionalEnd,directional}:{})};
}

export function matBody(actor,f,k,style) {
  const {sit,kneel,drive,lift,fall,recoil,catchFall} = k;
  const side = style.lead;
  const stance = 1+style.height/actor.hipBind.y;
  const pull = catchFall ? smooth(f.age/22)*(1-fall) : 0;
  const roll = style.recovery === "roll" ? .44 : .24;
  const lean = .52*style.lean;
  if(k.directional){
    const d=k.directional,pivot=actor.pivot,h=actor.hipBind.y;
    pivot.rotation.set(d.pitch+lean*(1-d.u),d.yaw,0,"YXZ");
    pivot.quaternion.multiply(fallTwist.setFromAxisAngle(up,d.twist*k.strikePlan.side));
    pivot.quaternion.multiply(fallBank.setFromAxisAngle(forwardAxis,side*(.065*recoil+.12*d.prone)));
    point.copy(actor.hipBind).applyQuaternion(pivot.quaternion);
    pivot.position.set(-point.x,h*(d.hip+(stance-1)*(1-d.u)+.105*recoil)-point.y,h*d.z-point.z);
    pivot.rotation.reorder("XYZ");
    return;
  }
  const height = mix(stance,.132,fall) + .07*sit + .235*kneel + (stance-.437)*drive;
  const z = -.998*fall + .246*sit + .53*kneel + .222*drive;
  const pitch = mix(lean,-Math.PI/2,fall) + 1.32*sit + .93*kneel + (lean-.68)*drive;
  // Let the posted arm carry the shoulders while the lead knee clears
  // the sternum. Return the spine to its neutral line over the planted leg.
  const post=actor.rules>=31 ? sit*(1-drive) : 0;
  // A supine crawl alternates the planted heel and opposite elbow.
  const pullUp=k.crawl*(.95+.05*k.stroke*k.stroke);
  const yaw=side*.44*lift+.15*k.stroke*pullUp, leanRoll=side*(roll*lift+.1*pull+.065*recoil)+.087*k.stroke*pullUp;
  place(actor, height+.105*recoil-.085*pull+.044*post+.052*pullUp, z-.11*pull+.12*pullUp, pitch+.16*pull-.21*post+.66*pullUp,
    yaw,leanRoll);
  const direction=allowsDirectionalFallback(f,k)?directionalFallForPose(f,actor.rules):null;
  if(!direction)return;
  // Roll around the local spine, not the deck normal. At the last sample
  // the head and boots meet the same supine pose as standard get-ups.
  const weight=1-smooth(k.rise/.3), pivot=actor.pivot;
  k.directionalBrace=direction.brace*weight;
  fallHip.copy(actor.hipBind).applyQuaternion(pivot.quaternion).add(pivot.position);
  fallHip.y+=(direction.hip-mix(1,.132,fall))*actor.hipBind.y*weight;
  fallHip.z+=(direction.z+.998*fall)*actor.hipBind.y*weight;
  fallTurn.setFromEuler(fallEuler.set(lean*(1-fall)+direction.pitch,direction.yaw,0));
  fallTurn.multiply(fallTwist.setFromAxisAngle(localYaw,direction.twist));
  // Preserve the existing get-up and recoil relative to the falling pose.
  fallRecovery.setFromAxisAngle(across,mix(lean,-Math.PI/2,fall)).invert().multiply(pivot.quaternion);
  fallTurn.multiply(fallRecovery);
  pivot.quaternion.slerp(fallTurn,weight);
  pivot.position.copy(fallHip).sub(point.copy(actor.hipBind).applyQuaternion(pivot.quaternion));
}

export function reachBody(actor, f) {
  const reach = smooth(f.age/16);
  const tug = smooth((f.age-24)/18);
  place(actor, .91-.20*reach+.05*tug, -.13*reach-.12*tug,
    .10+.59*reach-.31*tug, -.12*reach,.025*reach);
}

function bindBoot(c, weight) {
  c.leg.lower.getWorldQuaternion(rest).invert().multiply(world).multiply(c.footRest);
  c.leg.tip.quaternion.slerp(rest,weight);
}

// The ribs follow the loaded heel, the eyes stay forward. On the way up,
// transfer weight over the trailing palm before the knee drives under it.
function recoverShoulders(actor,f,k,blend) {
  const {chest,head}=actor.bones;
  const lead=actor.motion.lead;
  const pull=k.crawl*blend;
  const sweep=pull ? Math.sin(k.phase-.42)*pull : 0;
  const brace=blend*smooth(k.rise/.26)*(1-k.kneel);
  const fatigue=smooth(1-(f.stamina??100)/100);
  const push=blend*k.kneel*(1-k.drive);
  chest.rotateY(-.18*sweep+.11*lead*brace);
  chest.rotateZ(.16*lead*brace-.06*sweep);
  chest.rotateX(.055*pull+(.04+.095*fatigue)*push);
  head.rotateY(.11*sweep-.21*lead*brace);
  head.rotateZ(-.12*lead*brace+.04*sweep);
  head.rotateX(.13*pull+.12*brace-(.22-.1*fatigue)*push);
}

export function matSupport(actor,f,blend) {
  const k = actor.mat;
  if (!k || !blend) return;
  const {rise,fall,sit,kneel,drive,recoil,catchFall} = k;
  const h = actor.hipBind.y;
  actor.root.getWorldQuaternion(world);
  const recovery=actor.rules>=39 && (k.crawl>0 || rise>0);
  if(recovery) {
    recoverShoulders(actor,f,k,blend);
    surface.bend=actor.root.position.y+.091;
  }
  for (const c of actor.contacts) {
    const lead = c.side===actor.motion.lead, leg=c.leg;
    const caught = catchFall && c.side===-1 ? smooth(f.age/23)*(1-fall) : 0;
    const tuck = Math.sin(Math.PI*kneel);
    const base = c.ankle.x+c.side*actor.motion.width;
    const start = c.side*actor.motion.stagger;
    // Land asymmetrically. One boot skips, turns out and settles while
    // the other draws up before the hand post.
    const strikeAge=f.age-(f.landed?0:24);
    const settled=(catchFall?0:fall)*(1-sit);
    const shock=strikeAge>0?Math.sin(strikeAge*.26)*Math.exp(-strikeAge/15):0;
    const pull=actor.rules>=31 && lead?k.protect:0;
    const restBend=(lead?.093:.034)*settled+.123*pull;
    const z = start*(1-fall+drive)-restBend + (lead ? -.125 : -.39)*sit + (lead ? .19 : -.27)*kneel +
      (lead ? -.065 : .66)*drive + .22*caught;
    point.set(base+c.side*((lead?.06:.25)*tuck+.069*settled), c.ankle.y + h*(.014*(fall-sit)+.19*recoil+
      Math.max(0,shock)*(lead?.12:.21)*settled+
      .22*caught+.06*tuck+(lead?0:.115*(kneel-drive))), h*z);
    const press=.5+.5*k.stroke*c.side;
    if(k.crawl) {
      point.z-=h*k.crawl*(.08+.24*press);
      point.y+=.057*k.crawl*(1-press);
    }
    actor.root.localToWorld(point);
    point.lerp(leg.tip.getWorldPosition(current),1-blend);
    const open=actor.rules>=31 ? sit*(1-drive)*(lead?.43:.16)+.27*pull : 0;
    const prone=k.directional?.prone??0;
    pole.set(c.side*(.14+open+(lead?.08:.82)*tuck), .98*(fall-kneel), mix(1-.95*(fall-sit),-1,prone)).applyQuaternion(world);
    if(recovery||k.directional){
      surface.tip=actor.root.position.y+c.ankle.y;surface.bend=actor.root.position.y+.091;
    }
    solveChain(leg,point,pole,recovery||k.directional?surface:null);
    bindBoot(c,blend*(1-.95*(fall-sit)));
    if (settled>0) {
      leg.tip.rotateZ(c.side*(lead?.23:.41)*settled*blend);
      leg.tip.rotateX((.11+.18*shock)*settled*blend);
    }
    // The trailing hand takes the weight until the lead boot is underneath.
    const post = lead ? 0 : smooth(rise/.23)*(1-smooth((rise-.52)/.26));
    c.arm.tip.getWorldPosition(current);
    point.set(c.side*.4*h,.066,h*(-1+.47*kneel));
    if(post)actor.root.localToWorld(point).lerp(current,1-post);
    else point.copy(current);
    if(k.crawl) {
      wrist.set(c.side*h*(.33+.046*press),.066+.079*press,h*(-1.16-.29*press));
      point.lerp(actor.root.localToWorld(wrist),k.crawl);
    }
    const fallBrace=(k.directionalBrace??0)*blend;
    if(fallBrace){
      wrist.set(c.side*.34*h,.062,-1.31*h);
      point.lerp(actor.root.localToWorld(wrist),fallBrace);
    }
    point.y = Math.max(actor.root.position.y+.062,point.y);
    const catchWeight=(k.directional?.brace??0)*blend;
    if(catchWeight){
      wrist.set(c.side*.36*h,.075,-h*(.35+1.05*fall));
      point.lerp(actor.root.localToWorld(wrist),catchWeight);
    }
    if (post || k.crawl || catchWeight || point.y>current.y) {
      pole.set(c.side,.12,-.6).applyQuaternion(world);
      if(recovery) {
        // Release the elbow plane along with the wrist, avoiding a swivel
        // back to the authored guard on the first unsupported sample.
        c.arm.lower.getWorldPosition(elbow).sub(c.arm.upper.getWorldPosition(shoulder));
        pole.lerp(elbow.normalize(),(1-post)*(1-k.crawl));
      }
      if(fallBrace){wristSurface.tip=actor.root.position.y+.062;wristSurface.bend=actor.root.position.y+.052;}
      solveChain(c.arm,point,pole,fallBrace?wristSurface:null);
    }
  }
}

// Solve both hands after the receiver has planted and raised the captured boot.
export function gripAnkle(actor, f, partner) {
  if (f.mode!=="snare" || !partner?.mat?.catchFall) return;
  const weight = smooth(f.age/16)*(1-smooth((f.age-29)/15));
  actor.root.getWorldQuaternion(world);
  for (const c of actor.contacts) {
    partner.contacts[0].leg.tip.getWorldPosition(point);
    current.set(c.side*.078,.045,-.038).applyQuaternion(world);
    point.add(current).lerp(c.arm.tip.getWorldPosition(current),1-weight);
    pole.set(c.side*.72,-1,-.25).applyQuaternion(world);
    solveChain(c.arm,point,pole);
  }
}

export function elbowBody(actor,f,wind,style) {
  const fly = Math.min(1,f.age/(60*wind));
  const load = smooth(fly);
  const impact = Math.ceil(60*wind);
  const fall = f.airFrom?.grounded ? load : smooth((f.age-impact)/24);
  const recovery = smooth((f.age-impact-24)/(f.duration-impact-24));
  const land = (.53*load+.47*fall)*(1-recovery);
  const arc = Math.sin(fly*Math.PI);
  const h = actor.hipBind.y;
  const cushion = f.airFrom?.connected ? .11*fall : 0;
  const height = .91+(actor.rules>=39?(f.airFrom?.launchHeight??cornerTakeoffHeight(f.airFrom?.lift)):1.12*(f.airFrom?.lift??1))*(1-fly)/h+.84*arc/h+
    (.17*load-.72*fall+cushion)*(1-recovery);
  place(actor,height,.14*land,.17+.31*land,.16*style.lead*land,
    -style.lead*1.38*land);
  return land;
}

// Jump, draw the knees to the chest, reach outward, then land across the
// target. A miss has no supporting body and takes the full drop to the mat.
export function splashBody(actor,f,wind) {
  const t = Math.min(1,f.age/(60*wind)), arc = Math.sin(t*Math.PI);
  const tuck = smooth((t-.1)/.4)*(1-smooth((t-.53)/.34));
  const impact = f.age-Math.ceil(60*wind);
  const flat = f.airFrom?.grounded ? smooth(t) : smooth(impact/24);
  const rise = smooth((impact-24)/(f.duration-60*wind-24));
  const stretch = smooth((t-.25)/.64)*(1-rise);
  const h = actor.hipBind.y;
  const cushion = f.airFrom?.connected ? .17*flat : 0;
  const height = 1+((actor.rules>=39?(f.airFrom?.launchHeight??cornerTakeoffHeight(f.airFrom?.lift)):1.12*(f.airFrom?.lift??1))*(1-t)+1.06*arc)/h +
    (cushion-.81*flat)*(1-rise)-.13*Math.sin(Math.PI*rise);
  place(actor,height,.12*stretch,.1+(.65*stretch+.78*flat*(1-rise)),0,0);
  return {tuck,stretch,rise};
}
