// src/landing-pose.js
import { Matrix4, Vector3 } from "three";
import { choreography } from "./movebook.js";
import { throwStage } from "./performance.js";
import { tableGap, tableSize } from "./table.js";
import { venues } from "./league.js";
import { smooth } from "./motion.js";
import { pelvisRelease } from "./contact.js";

const point=new Vector3();
const trunk=[["head",.16],["chest",.165],["pelvis",.142]];
const knees=[["leftShin",.091],["rightShin",.091],["leftFoot",.085],["rightFoot",.085]];

// Store rigid scalp and hair vertices once in head space. A tall groom
// can pass the edge after the head joint already cleared it. No skeleton
// readback or per-frame skinning of the whole character is needed.
export function fitCrown(body,head) {
  const parts=[], bind=new Matrix4();
  body.traverse(mesh=>{
    if (!mesh.isSkinnedMesh || !["hair","skin-and-ring-gear"].includes(mesh.material.name)) return;
    const bone=mesh.skeleton.bones.indexOf(head);
    if (bone<0) return;
    bind.multiplyMatrices(mesh.skeleton.boneInverses[bone],mesh.bindMatrix);
    const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
    let count=0;
    for(let i=0;i<position.count;i++)
      if(skinIndex.getX(i)===bone && skinWeight.getX(i)>.999) count++;
    const points=new Float32Array(count*3);
    for(let i=0,j=0;i<position.count;i++) {
      if(skinIndex.getX(i)!==bone || skinWeight.getX(i)<=.999) continue;
      point.fromBufferAttribute(position,i).applyMatrix4(bind).toArray(points,j);
      j+=3;
    }
    parts.push(points);
  });
  return parts;
}

function clearCrown(actor,table,top,dy) {
  const e=actor.bones.head.matrixWorld.elements;
  // Reject distant poses before projecting any vertices. Hair tips
  // outside the board release progressively over the rounded edge.
  if(e[13]+dy>top+.38 || Math.abs(e[12]-table.x)>1.38 || Math.abs(e[14]-table.z)>.94) return dy;
  for (const p of actor.crown) {
    for (let i=0;i<p.length;i+=3) {
      const x=p[i],y=p[i+1],z=p[i+2];
      const delta=top+.008-(e[1]*x+e[5]*y+e[9]*z+e[13]);
      if (delta<=dy) continue;
      const dx=Math.max(0,Math.abs(e[0]*x+e[4]*y+e[8]*z+e[12]-table.x)-tableSize.width*.5);
      const dz=Math.max(0,Math.abs(e[2]*x+e[6]*y+e[10]*z+e[14]-table.z)-tableSize.depth*.5);
      dy=Math.max(dy,delta-9*(dx*dx+dz*dz));
    }
  }
  return dy;
}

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
    // The shoulder seam crosses last on broad builds. Keep the extra
    // clearance only over the board so the chest settles flat on turf.
    const shoulder=name==="chest" && vertical ? .024*support/tableSize.height : 0;
    dy=Math.max(dy,floor+(crown?.132:radius)+support+shoulder-point.y);
  }
  // Branched releases blend onto their articulated floor constraints. Keep
  // ordinary cast support intact and transfer gradually, so an already raised
  // pivot cannot drop when the late limb layer first becomes active.
  const jointFloor=pelvisRelease(f,m.version) && !actor.lightRig &&
    f.releaseMove?.lane && !f.releaseMove.escape;
  const jointWeight=jointFloor?smooth((phase-.65)/.16):0;
  for(const [name,radius] of knees) {
    actor.bones[name].getWorldPosition(point);
    const foot=m.version>=39 && name.endsWith("Foot") ? actor.contacts[name.startsWith("left")?0:1] : null;
    dy=Math.max(dy,(floor+Math.max(radius,foot?.ankle.y??0)-point.y)*(1-jointWeight));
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
  if(surface>0 && vertical) dy=clearCrown(actor,table,floor+surface,dy);
  if(dy>0) {
    actor.pivot.position.y+=dy;
    actor.pivot.updateWorldMatrix(false,true);
  }
}
