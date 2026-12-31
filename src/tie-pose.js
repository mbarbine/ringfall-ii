// src/tie-pose.js
import {risingKnee} from "./drive-pose.js";
import {posture} from "./fight-performance.js";
import { blendFor } from "./spotbook.js";
import { Quaternion, Vector3 } from "three";
import { smooth } from "./motion.js";
import { insideTiming } from "./inside.js";
import { solveChain, aimAt } from "./contact.js";
import { applyFingerCurl } from "./heritage/handPose.js";
import {jointReach} from "./joint-constraints.js";
import {guideRaisedGuard,recoverGuardPole} from "./guard-pole.js";
import {boundedPalmCorrection} from "./pair-motion-audit.js";

const aim = new Vector3(), wrist = new Vector3(), pole = new Vector3();
const load = new Vector3(), elbow = new Vector3(), base = new Vector3();
const local = new Vector3(), shoulder = new Vector3(), turn = new Quaternion();

import {palmCenter,patchError} from "./contact-patches.js";
const surface=new Vector3(),error=new Vector3(),normal=new Vector3();
// Several reach solves can leave both endpoints in place but accumulate
// opposing rolls at the shoulder and forearm. Re-aim from the fitted bind
// pose before fitting the sleeve. No history is carried across seeks.
const startUpper=new Quaternion(),startLower=new Quaternion(),sleeveWorld=new Quaternion();
const sleeveElbow=new Vector3(),sleeveWrist=new Vector3();
function alignSleeve(actor,{upper,lower,tip},weight){
  const restUpper=actor.rest?.get(upper),restLower=actor.rest?.get(lower);
  if(!restUpper||!restLower)return;
  startUpper.copy(upper.quaternion);
  startLower.copy(lower.quaternion);
  lower.getWorldPosition(sleeveElbow);
  tip.getWorldPosition(sleeveWrist);
  upper.quaternion.copy(restUpper);
  lower.quaternion.copy(restLower);
  aimAt(upper,lower,sleeveElbow);
  aimAt(lower,tip,sleeveWrist);
  if(weight<1){
    // Blend the axial correction over the existing approach and release.
    // Restore the wrist direction after changing the elbow's parent frame.
    lower.getWorldQuaternion(sleeveWorld);
    upper.quaternion.slerp(startUpper,1-weight);
    lower.quaternion.copy(upper.getWorldQuaternion(startUpper).invert().multiply(sleeveWorld))
      .slerp(startLower,1-weight);
    aimAt(lower,tip,sleeveWrist);
  }
}

function fit(a,chain,goal,side,w,spread,name) {
  if(name==='sleeve'&&a.rules>=39)alignSleeve(a,chain,w);
  reach(a,chain,goal,side,w,spread);
  if(a.rules<26)return;
  // Correct in wrist space, leaving elbow limits and bone lengths intact.
  for(let i=0;i<2;i++){
    error.copy(goal).sub(palmCenter(chain,surface));
    const gain=a.rules>=39?boundedPalmCorrection(error.length(),w):w;
    if(!gain)break;
    chain.tip.getWorldPosition(wrist).addScaledVector(error,gain);
    solveChain(chain,wrist,pole);
  }
  if(a.qualification&&a.rules>=39){
    const residual=error.copy(goal).sub(palmCenter(chain,surface)).length();
    // An offline re-solve can move the opposing arm. Keep a value copy of
    // the original world target so it cannot silently follow the new pose.
    (a.qualification.gripPatches??=[]).push({name,side,weight:w,residual,goal:goal.toArray()});
  }
  if(a.patchSample) {
    normal.set(0,0,-1).applyQuaternion(a.root.quaternion);
    a.patchSample(name,side,patchError(chain,goal,normal));
  }
}

function reach(actor,arm,target,side,weight,wide=.6) {
  arm.tip.getWorldPosition(wrist).lerp(target,weight);
  pole.set(side*wide,-.82,-.24).applyQuaternion(actor.root.quaternion);
  solveChain(arm,wrist,pole);
}

// Once the owner has laid both arms across the torso, the defender can
// catch those actual wrists. Alternate the load with each credited effort.
export function poseClutch(owner,defender,f,tick) {
  if(!owner || !defender)return;
  const effort=f.breakout;
  const pulse=effort?.points?Math.max(0,1-(tick-effort.last)/10):0;
  const flex=Math.sin(Math.PI*2*f.age/42);
  for(const [i,{arm,side}] of defender.contacts.entries()){
    const other=owner.contacts[i].arm;
    if(!other || !arm)continue;
    const w=smooth((f.age-i*2)/9);
    const pull=(effort?.points??0)%2===i?pulse:0;
    other.tip.getWorldPosition(aim);
    other.lower.getWorldPosition(elbow);
    let along=.39+.04*side*flex+.17*pull;
    base.set(.058*side,.024+.018*pull,.024).applyQuaternion(defender.root.quaternion);
    if(defender.rules>=39) {
      // Slide the catch along the real forearm when the nominal palm point
      // would fold the defender's elbow past its anatomical limit.
      arm.upper.getWorldPosition(shoulder);
      local.copy(aim).add(base).sub(shoulder);
      load.subVectors(elbow,aim);
      const radius=jointReach(arm,0)+.026;
      normal.copy(local).addScaledVector(load,along);
      if(normal.lengthSq()<radius*radius) {
        const a=load.lengthSq(),b=2*local.dot(load),c=local.lengthSq()-radius*radius;
        const discriminant=b*b-4*a*c;
        if(a>1e-9 && discriminant>=0) {
          const root=Math.sqrt(discriminant),candidates=[(-b-root)/(2*a),(-b+root)/(2*a)]
            .filter(t=>t>=.04 && t<=.96);
          if(candidates.length)along=candidates.reduce((best,t)=>Math.abs(t-along)<Math.abs(best-along)?t:best);
        }
      }
    }
    aim.lerp(elbow,along);
    aim.add(base);
    fit(defender,arm,aim,side,w,.88+.21*pull,"clutch");
  }
  applyFingerCurl(defender.fingers,(.47+.28*pulse)*smooth(f.age/9),turn);
}

// A collar tie has two jobs: one wrestler controls the neck and upper arm,
// the other peels that wrist and posts on the shoulder. Solving the second
// pair from the first pair's joints avoids four mirrored hands at the chin.
export function poseTie(owner,receiver,f,p,tick) {
  if(f.rear || p.rear || f.mode!=="grip" || p.mode!=="held")return;
  const weight=smooth(f.age/10)*(owner.tie?.release??1);
  if(!weight)return;
  const active=f.inside && owner.rules>=39?beats(f.inside,tick??f.inside.t).active:0;
  const settle=f.inside && owner.rules<39?0:1-(f.inside?.id==="tie_headbutt"?.32:.12)*active;
  if(owner.rules>=23 && settle && !f.rack?.exit && !p.rack?.exit) {
    // Leave a cheek-width gap between the two faces before fitting the
    // collar hands. Pivot above the waist to preserve both foot plants.
    owner.bones.head.getWorldPosition(aim);
    receiver.bones.head.getWorldPosition(base);
    const crowd=Math.max(0,.372-aim.distanceTo(base));
    if(crowd)for(const a of [owner,receiver]) {
      a.bones.chest.rotateX(-Math.min(.22,crowd*1.47)*weight*settle);
      a.bones.head.rotateY(a.motion.lead*.13*weight*settle);
      a.root.updateMatrixWorld(true);
    }
  }
  const side=owner.motion.lead, collar=side<0?0:1, check=1-collar;
  const upper=owner.contacts[collar].arm, lower=owner.contacts[check].arm;
  const facing=receiver.contacts[check].arm, post=receiver.contacts[collar].arm;
  if(owner.rules>=39 && settle){
    upper.upper.getWorldPosition(shoulder);
    receiver.bones.head.getWorldPosition(aim);
    aim.add(local.set(side*.105,-.125,-.018).applyQuaternion(owner.root.quaternion));
    const space=Math.max(0,jointReach(upper,0)+.025-shoulder.distanceTo(aim));
    // Make elbow room above the planted hips when the collar is inside the fold limit.
    if(space)owner.bones.chest.rotateZ(-side*Math.min(.30,space*4)*weight*settle);
    if(space)owner.root.updateMatrixWorld(true);
  }
  owner.root.getWorldQuaternion(turn);
  receiver.bones.head.getWorldPosition(aim);
  aim.add(local.set(side*.105,-.125,-.018).applyQuaternion(turn));
  fit(owner,upper,aim,side,weight,.67,"collar");
  facing.upper.getWorldPosition(shoulder);
  facing.lower.getWorldPosition(aim).lerp(shoulder,.43);
  aim.add(local.set(-side*.054,.018,-.065).applyQuaternion(turn));
  if(owner.rules<26)reach(owner,lower,aim,-side,weight,.77);
  // The receiver's near hand follows the controlling forearm as pressure
  // changes. The free hand braces the opposite shoulder rather than copying it.
  upper.tip.getWorldPosition(aim).lerp(upper.lower.getWorldPosition(shoulder),.27);
  aim.add(local.set(side*.028,.035,-.045).applyQuaternion(turn));
  fit(receiver,facing,aim,-side,weight,.56,"forearm");
  lower.upper.getWorldPosition(aim);
  aim.add(local.set(-side*.035,-.055,.075).applyQuaternion(turn));
  fit(receiver,post,aim,side,weight,.48,"shoulder");
  if(owner.rules>=26) {
    // The receiver faces the opposite way. Follow the posted upper arm
    // on this side of the tie after it has settled onto the shoulder.
    post.upper.getWorldPosition(shoulder);
    post.lower.getWorldPosition(aim).lerp(shoulder,.43);
    aim.add(local.set(-side*.054,.018,-.065).applyQuaternion(turn));
    fit(owner,lower,aim,-side,weight,.77,"sleeve");
  }
  // Keep the fingers wrapped around a contact instead of forming two fists.
  applyFingerCurl(owner.fingers,.53,turn);
  applyFingerCurl(receiver.fingers,.42,turn);
}

// A block record can outlive its visible recoil. Only the active reaction
// owns the arms; afterwards the close guard can fit both hands again.
export function reactingGuard(f,tick) {
  const c=f.guardContact;
  return !!c && (tick-c.t<17 || tick<=c.until);
}

function guardReach(actor,arm,target,side,weight,width){
  if(!actor.timing||actor.guardRead?.load)return reach(actor,arm,target,side,weight,width);
  arm.tip.getWorldPosition(wrist).lerp(target,weight);
  pole.set(side*width,-.82,-.24);
  guideRaisedGuard(arm,wrist,pole);
  pole.applyQuaternion(actor.root.quaternion);
  // Close cover can already be fully committed. Otherwise finish the
  // swivel with the current pose transition, even at the edge of range.
  const tr=actor.transition;
  if(tr&&tr.duration>0&&tr.tick<tr.since+tr.duration)
    recoverGuardPole(arm,wrist,pole,Math.max(weight,smooth((tr.tick-tr.since)/tr.duration)));
  solveChain(arm,wrist,pole);
}

// At close range the lead hand measures distance and the rear forearm covers
// the cheek. This uses the opponent only for facing; it does not invent a grip.
export function facingGuard(actor,f,p,tick) {
  if(f.mode!=="ready" || !p || f.salute || f.exploring ||
      (actor.rules>=39?reactingGuard(f,tick):f.guardContact) ||
      f.outside!==p.outside || Math.hypot(f.x-p.x,f.z-p.z)>1.55)return;
  // Let the thrower's hands return from the bridge before raising guard.
  const recover=actor.rearControl && p.mode==="down" && p.landed?smooth(p.age/10):1;
  // Returning from an elbow or splash starts with the palms near the
  // floor. Ease back to guard instead of snapping directly to the cheek.
  const hands=actor.transition?.diveReturn?smooth((tick-actor.transition.since)/8):1;
  // Retain face clearance at rest. Yield to the incoming shield only as
  // the visible wind-up loads it, before fitting the attacking limb.
  // Ease back to cheek height when the rib shield releases.
  const last=f.guardContact;
  const resume=actor.rules>=39 && risingKnee(last?.read?.move)
    ? smooth((tick-Math.max(last.t+17,last.until??0))/4):1;
  const weight=hands*recover*resume*smooth((1.55-Math.hypot(f.x-p.x,f.z-p.z))/.5)*(1-(actor.guardRead?.load??0));
  actor.root.getWorldQuaternion(turn);
  for(const {arm,side} of actor.contacts) {
    const lead=side===actor.motion.lead, guard=f.guard?1:actor.motion.guard;
    actor.bones.head.getWorldPosition(aim);
    local.set(side*(lead?.205:.132),lead?-.16:-.075,
      (lead?.145:.085)+.03*guard);
    if(actor.rules>=39) {
      local.y-=f.guard?.025:lead?.045:.052;
      if(p.mode==="ready" && !reactingGuard(p,tick)) {
        const close=smooth((1.04-Math.hypot(f.x-p.x,f.z-p.z))/.38);
        local.z-=close*(lead?.055:.026);
        local.x+=side*close*(lead?.026:.017);
        local.y+=close*(lead?-.025:.018);
      }
    }
    if(actor.discipline!=null && !f.guard) {
      base.copy(local);
      posture(local,actor.discipline,side,lead,tick);
      if(actor.timing&&!actor.guardRead?.load){
        // Preserve the stance direction, but keep a close measuring hand
        // within reach of cover. Switching guard removes the style offset
        // in one tick. Bound that offset spatially instead of remembering
        // a previous render sample that a replay seek might never visit.
        const distance=local.distanceTo(base),limit=.18*arm.first;
        if(distance>limit)local.lerp(base,weight*(1-limit/distance));
      }
    } else if(actor.rules>=22 && !f.guard && p.mode==="ready" && Math.hypot(f.x-p.x,f.z-p.z)>1.32) {
      const [kung,ginga,grapple,brawl]=blendFor(f);
      local.x+=side*(.007*grapple+.046*actor.motion.pulse*ginga/10);
      local.y-=.011*grapple+.008*ginga-.007*brawl;
      local.z+=lead?.014*kung+.008*grapple:-.003*brawl;
    }
    if(actor.rules>=33 && !f.guard) {
      const sway=Math.sin(tick*.107+actor.motion.tempo*3+side*1.21);
      local.y+=lead?.025*sway:-.022+.013*sway;
      local.z+=lead?.035*actor.motion.pulse:-.019;
      local.x+=side*(lead?.012:-.008)*sway;
    }
    local.applyQuaternion(turn);
    aim.add(local);
    guardReach(actor,arm,aim,side,weight,lead?.62:.34);
  }
}

// Split only the palm overlap. Re-solve from the current posed landmarks
// so sparse packets and replay seeks cannot accumulate separation drift.
export function clearGuards(a,b) {
  clearGuardPalms(a,b);
  if(!(a.rules>=39 && b.rules>=39))return;
  clearGuardHeads(a,b);
  clearGuardHeads(b,a);
}

// Exit overlapping exclusions along the hand's authored outward side. A
// radial push away from one head can move the palm into the other head.
function guardRayExit(origin,direction,actor,other) {
  const radius=.113,count=2+other.contacts.length;
  let travel=0;
  // Each advancing round exits at least one fixed sphere interval. There
  // are only two heads and the opposing palms, so the work is bounded.
  for(let pass=0;pass<count;pass++) {
    let next=travel;
    for(let target=0;target<count;target++) {
      if(target<2)(target?other:actor).bones.head.getWorldPosition(base);
      else {
        const arm=other.contacts[target-2].arm;
        if(!arm)continue;
        palmCenter(arm,base);
      }
      local.copy(origin).addScaledVector(direction,travel).sub(base);
      if(local.lengthSq()>=radius*radius)continue;
      local.subVectors(origin,base);
      const along=local.dot(direction);
      const exit=-along+Math.sqrt(Math.max(0,along*along-local.lengthSq()+radius*radius));
      next=Math.max(next,exit);
    }
    if(next===travel)break;
    travel=next;
  }
  return travel;
}

function clearGuardHeads(actor,other) {
  for(const {arm,side} of actor.contacts) {
    if(!arm)continue;
    palmCenter(arm,surface);
    actor.bones.head.getWorldPosition(base);
    const own=surface.distanceToSquared(base);
    other.bones.head.getWorldPosition(base);
    if(own>=.113**2 && surface.distanceToSquared(base)>=.113**2)continue;
    normal.set(side,0,0).applyQuaternion(actor.root.quaternion);
    // Wrist-space feedback accounts for the actual palm offset after the
    // existing anatomical solver, without changing head or root positions.
    for(let pass=0;pass<2;pass++) {
      palmCenter(arm,surface);
      const travel=guardRayExit(surface,normal,actor,other);
      if(!travel)break;
      arm.tip.getWorldPosition(aim).addScaledVector(normal,travel);
      guardReach(actor,arm,aim,side,1,side===actor.motion.lead?.62:.34);
    }
  }
}

function clearGuardPalms(a,b) {
  for(const left of a.contacts)for(const right of b.contacts) {
    if(!left.arm || !right.arm)continue;
    for(let pass=0;pass<2;pass++) {
      palmCenter(left.arm,aim);
      palmCenter(right.arm,base);
      const gap=aim.distanceTo(base);
      if(gap>=.113)break;
      normal.subVectors(aim,base);
      if(gap<.001)normal.subVectors(a.root.position,b.root.position);
      normal.normalize().multiplyScalar((.113-gap)*.5);
      left.arm.tip.getWorldPosition(aim).add(normal);
      right.arm.tip.getWorldPosition(base).sub(normal);
      guardReach(a,left.arm,aim,left.side,1,left.side===a.motion.lead?.62:.34);
      guardReach(b,right.arm,base,right.side,1,right.side===b.motion.lead?.62:.34);
    }
  }
}

function beats(beat, tick) {
  const {contact,release:normalRelease}=insideTiming[beat.id];
  const release=beat.readyAt==null?normalRelease:beat.readyAt-beat.t;
  const age=tick-beat.t;
  const t=Math.max(0,age/contact);
  const chamber=Math.sin(Math.PI*smooth(t/.85));
  const push=smooth((t-.21)/.79)*(1-smooth((age-contact-1)/(release-contact-2)));
  const shock=beat.outcome==="hit"||beat.outcome==="block" ?
    smooth((age-contact)/4)*(1-smooth((age-contact-4)/(release-contact-5))) : 0;
  const active=smooth(age/5)*(1-smooth((age-release+6)/6));
  return {push,chamber,shock,t,age,release,active};
}

// Stage the two torsos before either arm reaches for the other shoulder.
export function loadInside(a,f,p,tick,heightDelta) {
  const owner=f.mode==="grip";
  const beat=owner ? f.inside : p.inside;
  if (!beat) return;
  const {push,chamber,shock}=beats(beat,tick);
  const {knee,turn:twist=.23,duck,zone,power}=insideTiming[beat.id];
  const body=a.pivot;
  if(a.rules>=39 && !f.rear){
    // Rotate about the pelvis, not the floor. Use a shorter braced
    // reaction on guard and follow the incoming side on a clean hit.
    const hip=local.copy(a.hipBind).applyQuaternion(body.quaternion);
    if(owner){
      const butt=beat.id==="tie_headbutt";
      const high=zone==="head";
      body.position.y-=chamber*(duck??(knee?.076:.095));
      if(high)body.position.y+=push*Math.max(-.045,Math.min(.06,.14*heightDelta));
      body.position.z+=(butt?.02:knee?.084:.022)*push-(butt?.095:.034)*chamber;
      body.rotation.x+=butt?.055*push-.115*chamber:.09*chamber-(knee?.19:.065)*push;
      body.rotation.y+=beat.side*(chamber*twist-push*(butt?.075:.15+twist*.48));
      body.rotation.z-=beat.side*(butt?.04:.078)*push;
    }else{
      const force=shock*power*(beat.outcome==="block"?.35:1);
      const high=zone==="head",hook=insideTiming[beat.id].swing??.12;
      body.position.z-=(high?.036:.082)*force;
      body.position.y-=(high?.042:knee?.086:.062)*force;
      body.rotation.x+=(high?-.17:knee?.215:.175)*force;
      body.rotation.y+=beat.side*(high?.185+hook*.25:.09+hook*.19)*force;
      body.rotation.z+=beat.side*(high?.045:knee?.084:.14)*force;
    }
    body.position.add(hip).sub(base.copy(a.hipBind).applyQuaternion(body.quaternion));
    return;
  }
  if(owner && beat.id==="tie_headbutt") {
    body.position.z+=.088*push-.085*chamber;
    body.position.y+=Math.max(-.11,Math.min(.11,heightDelta*.48))*push-.048*chamber;
    body.rotation.x+=.157*push-.149*chamber;
    body.rotation.y+=beat.side*(.12*chamber-.086*push);
    return;
  }
  if (owner) {
    body.position.y-=chamber*(duck??(knee?.076:.115));
    if(zone==="head")body.position.y+=push*Math.min(.095,.04+.13*heightDelta);
    body.position.z+=push*(knee ? (a.rules>=39&&f.rear?.34+.25*heightDelta:.174+.34*heightDelta) : .036)-.048*chamber;
    body.rotation.x+=chamber*.1-push*(knee?.27:.09);
    body.rotation.y+=beat.side*(chamber*twist-push*(.175+twist*.5));
    body.rotation.z-=beat.side*.086*push;
  } else {
    const hit=shock*(beat.outcome==="block"?.38:1);
    if(zone==="head") {
      body.rotation.x-=.19*hit*power;
      body.rotation.y+=.23*beat.side*hit;
      body.position.y-=.05*hit;
      body.position.z-=.036*hit;
      return;
    }
    body.position.z-=.125*hit;
    body.position.y-=.093*hit;
    body.rotation.x+=.24*hit;
    body.rotation.z+=.117*beat.side*hit;
  }
}

// Work on the fixed-length thigh sphere. A direction toward the belly
// alone can put a long femur through a shorter opponent. Fan out to
// the striking side as the knee rises, keeping the shin free to fold.
function kneeClearance(leg,victim,axis,side,push) {
  leg.upper.getWorldPosition(shoulder);
  victim.bones.pelvis.getWorldPosition(base);
  victim.bones.chest.getWorldPosition(load).sub(base);
  const length=load.lengthSq();
  if(length<1e-6)return;
  local.copy(elbow).sub(shoulder).setLength(leg.first).add(shoulder);
  const radius=.168*push;
  for(let i=0;i<4;i++){
    normal.subVectors(local,base);
    normal.addScaledVector(load,-Math.max(0,Math.min(1,normal.dot(load)/length)));
    const depth=radius-normal.length();
    if(depth<=.001)break;
    // A small lateral bias also resolves a centerline collision.
    normal.y=Math.min(0,normal.y);
    normal.add(wrist.set(side*.16,-.015,-.035).applyQuaternion(axis)).normalize();
    local.addScaledVector(normal,depth*1.12).sub(shoulder).setLength(leg.first).add(shoulder);
  }
  elbow.copy(local);
}

export function poseInside(source,victim,beat,tick,rear=false) {
  const {push,chamber,t,age,release,shock:recoil}=beats(beat,tick);
  const s=beat.side,{knee,swing=0,rise=0,zone,power}=insideTiming[beat.id];
  const high=zone==="head";
  const bow=Math.sin(Math.PI*smooth(t));
  const material=beat.outcome==="block"?.34:1;
  const shock=recoil*power*material;
  if(shock && beat.chain) {
    victim.bones.head.rotateX((high?-.42:.21)*shock);
    victim.bones.head.rotateY(s*(high?.49:.16)*shock);
    victim.bones.chest.rotateZ(s*.085*shock);
    victim.root.updateMatrixWorld(true);
  }
  const part=source.contacts[s<0?0:1];
  victim.bones.chest.getWorldPosition(aim);
  aim.y = knee ? Math.max(victim.bones.pelvis.getWorldPosition(base).y+.03,
    Math.min(aim.y-.12,part.leg.upper.getWorldPosition(elbow).y+part.leg.first*.48)) : aim.y-.083;
  if(high) {
    victim.bones.head.getWorldPosition(aim);
    aim.y-=.026;
  }
  const axis=source.root.quaternion;
  base.set(s*.058,0,-.145).applyQuaternion(axis);
  aim.add(base);
  const cover=beat.outcome ? beat.outcome==="block" : beat.cover;
  if (cover) {
    const arm=victim.contacts[s<0?1:0].arm;
    arm.tip.getWorldPosition(wrist);
    aim.lerp(wrist,1-smooth(t/.67)*(1-smooth((age-release+8)/8)));
    pole.set(-s*.52,-1,-.3).applyQuaternion(victim.root.quaternion);
    solveChain(arm,aim,pole);
    arm.tip.getWorldPosition(aim);
    aim.add(base.set(0,0,-.085).applyQuaternion(axis));
  }
  if(beat.id==="tie_headbutt") {
    // Keep both collar grips. Ease the forehead into contact, constrained
    // by actual head separation, and pull back before the second beat.
    const head=source.bones.head;
    head.rotateX(.49*push-.31*chamber-.22*recoil);
    head.rotateY(-s*.17*push);
    head.getWorldPosition(wrist);
    if(source.rules>=39 && !rear){
      // Stop at the near guard or forehead. Constrain along the fighter's
      // forward axis so a taller partner cannot pull the head through them.
      if(!cover)victim.bones.head.getWorldPosition(aim);
      else victim.contacts[s<0?1:0].arm.tip.getWorldPosition(aim);
      normal.subVectors(aim,wrist).applyQuaternion(turn.copy(axis).invert());
      const drive=push;
      const stop=cover?.136:.213;
      const shift=local.set(Math.max(-.095,Math.min(.095,normal.x*.65)),
        Math.max(-.07,Math.min(.07,normal.y*.53)),
        Math.max(-.105,Math.min(.105,normal.z-stop)));
      // Share excess clearance with the upper spine rather than
      // dragging the planted boots back with the forehead.
      const lean=Math.max(-.20,Math.min(.14,(normal.z-stop-shift.z)*2.9));
      source.bones.chest.rotateX(lean*drive);
      source.pivot.position.addScaledVector(shift,drive);
      source.root.updateMatrixWorld(true);
      return;
    }
    victim.bones.head.getWorldPosition(aim);
    normal.subVectors(aim,wrist);
    const gap=normal.length();
    if(gap>.001) {
      const shift=Math.max(-.102,Math.min(.084,gap-(cover?.343:.237)));
      normal.normalize().applyQuaternion(turn.copy(axis).invert());
      source.pivot.position.addScaledVector(normal,shift*push*(1-recoil));
    }
    source.root.updateMatrixWorld(true);
    return;
  }
  if (knee) {
    const leg=part.leg;
    leg.lower.getWorldPosition(elbow);
    load.set(s*(.07+swing),.04+rise,-.14).applyQuaternion(axis);
    elbow.addScaledVector(load,chamber).lerp(aim,push);
    if(source.rules>=39&&!rear&&push>0)kneeClearance(leg,victim,axis,s,push);
    aimAt(leg.upper,leg.lower,elbow);
    if(source.rules>=39)leg.middleFixed=tick;
    leg.lower.getWorldPosition(elbow);
    leg.tip.getWorldPosition(wrist);
    load.set(s*(.115+swing),-.9,-.51+rise).applyQuaternion(axis).add(elbow);
    wrist.lerp(load,push);
    aimAt(leg.lower,leg.tip,wrist);
    leg.tip.quaternion.slerp(source.rest.get(leg.tip),push);
    if (cover && push>0) {
      const arm=victim.contacts[s<0?1:0].arm;
      const target=elbow.add(base.set(0,.038,.091).applyQuaternion(axis));
      arm.tip.getWorldPosition(wrist).lerp(target,push);
      solveChain(arm,wrist,pole);
    }
  } else {
    const arm=part.arm;
    arm.tip.getWorldPosition(wrist);
    arm.upper.getWorldPosition(load);
    load.add(base.set(s*(.20+swing*.5),-.27+rise,.12).applyQuaternion(axis));
    if(source.rules>=39&&!rear){
      // A seven-tick slap cannot travel a full arm's length out and
      // back. Bound the chamber from the occupied hand and reserve the
      // last part of the stroke for the approach to contact.
      load.sub(wrist).clampLength(0,.17);
      wrist.addScaledVector(load,chamber*.74).lerp(aim,push);
      const arc=Math.min(1,insideTiming[beat.id].contact/14);
      wrist.addScaledVector(base.set(s*swing*.68,rise*.5,0).applyQuaternion(axis),bow*arc);
    }else{
      wrist.lerp(load,chamber).lerp(aim,push);
      wrist.addScaledVector(base.set(s*swing,rise*.65,0).applyQuaternion(axis),bow);
    }
    if(beat.chain)applyFingerCurl(source.fingers,beat.id==="collar_slap"?.18-.11*push:beat.id==="gate_palm"?.35:.53+.41*push,turn);
    pole.set(s,-.45,-.35).applyQuaternion(axis);
    solveChain(arm,wrist,pole);
  }
}

// The guarding wrestler reaches the runner only during the ejection.
// A new command cancels the gesture immediately.
export function redirectVisitor(actors,m) {
  const guest=m.visitor;
  if (!guest) return;
  if (guest.outcome==="fan-ko") {
    const actor=actors[guest.actor],f=m.players[guest.actor];
    const age=m.tick-guest.end;
    if (age<0 || age>8 || f.mode!=="attack" || f.action!==guest.move || /knee|spear|headbutt/.test(f.action)) return;
    const limb=actor.contacts[actor.strikeSide<0?0:1];
    const chain=actor.kickingSide?limb.leg:limb.arm;
    const height=guest.zone==="head"?1.56:guest.zone==="leg"?.51:1.22;
    aim.set(guest.x,height,guest.z);
    aim.add(base.set(0,0,-.128).applyQuaternion(actor.root.quaternion));
    chain.tip.getWorldPosition(wrist).lerp(aim,1-smooth(age/8));
    pole.set(actor.strikeSide*.7,actor.kickingSide?.6:-.75,actor.kickingSide?1:-.21).applyQuaternion(actor.root.quaternion);
    solveChain(chain,wrist,pole);
    return;
  }
  if(guest.outcome!=="fan-out")return;
  const t=m.tick-guest.end;
  if(t<0 || t>=26 || m.players[guest.actor].mode!=="ready") return;
  const source=actors[guest.actor],lift=smooth(t/12);
  const weight=smooth((t+1)/5)*(1-smooth((t-12)/14));
  for(const {arm,side} of source.contacts) {
    arm.tip.getWorldPosition(wrist);
    aim.set(guest.x,1.01+.98*lift,guest.z);
    aim.add(base.set(side*.16,.01,-.122-.19*lift).applyQuaternion(source.root.quaternion));
    wrist.lerp(aim,weight);
    pole.set(side*.67,-1,-.3).applyQuaternion(source.root.quaternion);
    solveChain(arm,wrist,pole);
  }
}
