// src/variation-pose.js
import {variation} from "./variations.js";
import {moveAt} from "./league.js";
import {actions} from "./mat-exchange.js";
import {smooth} from "./motion.js";

// Wind and follow-through envelope is zero at contact. Keep the IK target
// independent of the free shoulder, transfer at the waist and trailing knee.
export function variationPose(a,f) {
  const profile=variation(f);
  if(!profile)return;
  const {entry,yaw,bank,reach,fold,family}=profile;
  const wind=family==="mat"?actions[f.action].contact:
    f.mode==="throw"?f.duration*.55:moveAt(f.action,a.rules).anticipationDuration*60;
  const phase=f.age/wind,side=f.flight?.side || f.spring?.side || f.matPlay?.side || a.strikeSide || 1;
  const draw=Math.sin(Math.PI*smooth(phase/.83));
  const lead=Math.sin(Math.PI*smooth((phase-.18)/.82));
  const returnTime=Math.max(5,Math.min(19,f.duration-wind));
  const after=Math.sin(Math.PI*smooth((f.age-wind)/returnTime));
  const swing=(entry==="draw"?-draw+.56*lead:entry==="wheel"?2*lead-draw:lead)-after*.45;
  const air=family==="post" || family==="run" && !!f.flight;
  const trunk=a.bones.chest;
  const miss=after*(f.hit?.14:.48);
  trunk.rotateY(side*yaw*swing);
  trunk.rotateZ(side*bank*(draw-after));
  trunk.rotateX((entry==="dip"?.22:entry==="tuck"?.35:entry==="spread"?-.14:.035)*draw+miss*.34);
  a.bones.head.rotateY(-side*yaw*swing*.46);
  for(const limb of a.contacts) {
    const leadSide=limb.side===side;
    const arm=limb.arm;
    if(arm && (!leadSide || air || family==="mat")) {
      arm.upper.rotateZ(limb.side*reach*(entry==="spread"?1.5:entry==="tuck"?-.9:.78)*lead);
      arm.upper.rotateX(reach*(entry==="post"?-1:.64)*draw);
      arm.lower.rotateX(reach*(entry==="draw"?.74:-.69)*swing);
    }
    if(air && limb.leg) {
      const high=entry==="split"?(leadSide?1:-.54):entry==="tuck"?1.32:leadSide?.42:.82;
      limb.leg.upper.rotateX(-fold*high*draw);
      limb.leg.lower.rotateX(fold*high*.92*draw);
      limb.leg.upper.rotateZ(limb.side*bank*lead);
    }
  }
  a.root.updateMatrixWorld(true);
}
