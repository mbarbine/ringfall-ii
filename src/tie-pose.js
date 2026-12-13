// src/tie-pose.js
import { blendFor } from "./spotbook.js";
import { Quaternion, Vector3 } from "three";
import { smooth } from "./motion.js";
import { insideTiming } from "./inside.js";
import { solveChain, aimAt } from "./contact.js";
import { applyFingerCurl } from "./heritage/handPose.js";

const aim = new Vector3(), wrist = new Vector3(), pole = new Vector3();
const load = new Vector3(), elbow = new Vector3(), base = new Vector3();
const local = new Vector3(), shoulder = new Vector3(), turn = new Quaternion();

function reach(actor,arm,target,side,weight,wide=.6) {
  arm.tip.getWorldPosition(wrist).lerp(target,weight);
  pole.set(side*wide,-.82,-.24).applyQuaternion(actor.root.quaternion);
  solveChain(arm,wrist,pole);
}

// A collar tie has two jobs: one wrestler controls the neck and upper arm,
// the other peels that wrist and posts on the shoulder. Solving the second
// pair from the first pair's joints avoids four mirrored hands at the chin.
export function poseTie(owner,receiver,f,p) {
  if(f.rear || p.rear || f.mode!=="grip" || p.mode!=="held")return;
  const weight=smooth(f.age/10)*(owner.tie?.release??1);
  if(!weight)return;
  const side=owner.motion.lead, collar=side<0?0:1, check=1-collar;
  const upper=owner.contacts[collar].arm, lower=owner.contacts[check].arm;
  const facing=receiver.contacts[check].arm, post=receiver.contacts[collar].arm;
  owner.root.getWorldQuaternion(turn);
  receiver.bones.head.getWorldPosition(aim);
  aim.add(local.set(side*.105,-.125,-.018).applyQuaternion(turn));
  reach(owner,upper,aim,side,weight,.67);
  facing.upper.getWorldPosition(shoulder);
  facing.lower.getWorldPosition(aim).lerp(shoulder,.43);
  aim.add(local.set(-side*.054,.018,-.065).applyQuaternion(turn));
  reach(owner,lower,aim,-side,weight,.77);
  // The receiver's near hand follows the controlling forearm as pressure
  // changes. The free hand braces the opposite shoulder rather than copying it.
  upper.tip.getWorldPosition(aim).lerp(upper.lower.getWorldPosition(shoulder),.27);
  aim.add(local.set(side*.028,.035,-.045).applyQuaternion(turn));
  reach(receiver,facing,aim,-side,weight,.56);
  lower.upper.getWorldPosition(aim);
  aim.add(local.set(-side*.035,-.055,.075).applyQuaternion(turn));
  reach(receiver,post,aim,side,weight,.48);
  // Keep the fingers wrapped around a contact instead of forming two fists.
  applyFingerCurl(owner.fingers,.53,turn);
  applyFingerCurl(receiver.fingers,.42,turn);
}

// At close range the lead hand measures distance and the rear forearm covers
// the cheek. This uses the opponent only for facing; it does not invent a grip.
export function facingGuard(actor,f,p) {
  if(f.mode!=="ready" || !p || f.salute || f.exploring || f.guardContact ||
      f.outside!==p.outside || Math.hypot(f.x-p.x,f.z-p.z)>1.55)return;
  const weight=smooth((1.55-Math.hypot(f.x-p.x,f.z-p.z))/.5);
  actor.root.getWorldQuaternion(turn);
  for(const {arm,side} of actor.contacts) {
    const lead=side===actor.motion.lead, guard=f.guard?1:actor.motion.guard;
    actor.bones.head.getWorldPosition(aim);
    local.set(side*(lead?.205:.132),lead?-.16:-.075,
      (lead?.145:.085)+.03*guard);
    if(actor.rules>=22 && !f.guard && p.mode==="ready" && Math.hypot(f.x-p.x,f.z-p.z)>1.32) {
      const [kung,ginga,grapple,brawl]=blendFor(f);
      local.x+=side*(.007*grapple+.046*actor.motion.pulse*ginga/10);
      local.y-=.011*grapple+.008*ginga-.007*brawl;
      local.z+=lead?.014*kung+.008*grapple:-.003*brawl;
    }
    local.applyQuaternion(turn);
    aim.add(local);
    reach(actor,arm,aim,side,weight,lead?.62:.34);
  }
}

function beats(beat, tick) {
  const {contact,release}=insideTiming[beat.id];
  const age=tick-beat.t;
  const t=Math.max(0,age/contact);
  const chamber=Math.sin(Math.PI*smooth(t/.85));
  const push=smooth((t-.21)/.79)*(1-smooth((age-contact-1)/(release-contact-2)));
  const shock=beat.outcome==="hit"||beat.outcome==="block" ?
    smooth((age-contact)/4)*(1-smooth((age-contact-4)/(release-contact-5))) : 0;
  return {push,chamber,shock,t,age,release};
}

// Stage the two torsos before either arm reaches for the other shoulder.
export function loadInside(a,f,p,tick,heightDelta) {
  const owner=f.mode==="grip";
  const beat=owner ? f.inside : p.inside;
  if (!beat) return;
  const {push,chamber,shock}=beats(beat,tick);
  const knee=beat.id==="tie_knee";
  const body=a.pivot;
  if (owner) {
    body.position.y-=chamber*(knee?.076:.115);
    body.position.z+=push*(knee ? .174+.34*heightDelta : .036)-.048*chamber;
    body.rotation.x+=chamber*.1-push*(knee?.27:.09);
    body.rotation.y+=beat.side*(chamber*.23-push*.29);
    body.rotation.z-=beat.side*.086*push;
  } else {
    const hit=shock*(beat.outcome==="block"?.38:1);
    body.position.z-=.125*hit;
    body.position.y-=.093*hit;
    body.rotation.x+=.24*hit;
    body.rotation.z+=.117*beat.side*hit;
  }
}

export function poseInside(source,victim,beat,tick) {
  const {push,chamber,t,age,release}=beats(beat,tick);
  const s=beat.side, knee=beat.id==="tie_knee";
  const part=source.contacts[s<0?0:1];
  victim.bones.chest.getWorldPosition(aim);
  aim.y = knee ? Math.max(victim.bones.pelvis.getWorldPosition(base).y+.03,
    Math.min(aim.y-.12,part.leg.upper.getWorldPosition(elbow).y+part.leg.first*.48)) : aim.y-.083;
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
  if (knee) {
    const leg=part.leg;
    leg.lower.getWorldPosition(elbow);
    load.set(s*.07,.04,-.14).applyQuaternion(axis);
    elbow.addScaledVector(load,chamber).lerp(aim,push);
    aimAt(leg.upper,leg.lower,elbow);
    leg.lower.getWorldPosition(elbow);
    leg.tip.getWorldPosition(wrist);
    load.set(s*.115,-.9,-.51).applyQuaternion(axis).add(elbow);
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
    load.add(base.set(s*.20,-.27,.12).applyQuaternion(axis));
    wrist.lerp(load,chamber).lerp(aim,push);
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
