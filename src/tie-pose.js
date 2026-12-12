// src/tie-pose.js
import { Vector3 } from "three";
import { smooth } from "./motion.js";
import { insideTiming } from "./inside.js";
import { solveChain, aimAt } from "./contact.js";

const aim = new Vector3(), wrist = new Vector3(), pole = new Vector3();
const load = new Vector3(), elbow = new Vector3(), base = new Vector3();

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
