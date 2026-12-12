// src/landing-pose.js
import { Vector3 } from "three";
import { choreography } from "./movebook.js";
import { throwStage } from "./performance.js";
import { tableGap, tableSize } from "./table.js";
import { venues } from "./league.js";
import { smooth } from "./motion.js";

const point=new Vector3();
const trunk=[["head",.16],["chest",.165],["pelvis",.142]];
const knees=[["leftShin",.091],["rightShin",.091],["leftFoot",.085],["rightFoot",.085]];

// The pelvis is attached to the other rig until release. Measure the posed
// receiver before the arms find their grips. A correction at the pivot keeps
// the length and rotation of every bone and the match's landing tick intact.
export function supportFlight(actor,f,m) {
  const {table}=m;
  const floor=f.outside?-.67:0;
  const phase=throwStage(f);
  const kind=choreography(f.action);
  const vertical=kind==="inverted" || kind==="stall" || kind==="bridge";
  const age=table.broken?m.tick-(table.brokeAt??-999):0;
  const board=f.outside===venues[m.options.venue].ring && age<10;
  // Match the buckling top. During release the seam opens before the two
  // leaves settle. A replay seeking into that gap must find the same height.
  const surface=board?tableSize.height*(1-smooth(age/9)):0;
  let dy=0;
  for(const [name,radius] of trunk) {
    actor.bones[name].getWorldPosition(point);
    const gap=board?tableGap(table,point):Infinity;
    // A tucked crown needs less vertical room than a supine head.
    // Release that constraint as it clears the far edge. The moving
    // shoulders and belt then determine when the torso meets the top.
    const crown=vertical && name==="head";
    const support=surface*(1-smooth((gap-(crown?.08:radius))/(crown?.35:.50)));
    dy=Math.max(dy,floor+(crown?.132:radius)+support-point.y);
  }
  for(const [name,radius] of knees) {
    actor.bones[name].getWorldPosition(point);
    dy=Math.max(dy,floor+radius-point.y);
  }
  if(vertical) {
    // The crown must continue to describe an arc instead of skating along
    // the mat as the receiver unrolls from the inverted balance point.
    actor.bones.head.getWorldPosition(point);
    const release=smooth((phase-.54)/.22);
    const arc=.16+.48*(1-smooth((phase-.69)/.285));
    // Anticipate the leading edge before the falling head reaches it.
    // Preserve a single downward arc into the split instead of bouncing
    // off the near edge and then sliding flat across the timber.
    const reach=.57-.49*smooth((phase-.72)/.12);
    const near=board ? 1-smooth((tableGap(table,point)-reach)/.36) : 0;
    const landing=.132+surface+.188*(1-smooth((phase-.61)/.23));
    dy=Math.max(dy,(floor+arc-point.y)*release,
      near*(floor+landing-point.y)*smooth((phase-.48)/.16));
  }
  if(dy>0) {
    actor.pivot.position.y+=dy;
    actor.pivot.updateWorldMatrix(false,true);
  }
}
