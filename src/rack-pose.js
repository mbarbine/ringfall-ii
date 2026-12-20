// src/rack-pose.js
import { Euler, Quaternion, Vector3 } from "three";
import { smooth } from "./motion.js";
import {rackClearance} from "./rack-clearance.js";

// The receiver starts crosswise on the shoulders. Rotate about the belt,
// independently of the path of the feet in match space. Each release has
// its own balance point, time under load and vertical clearance.
const shapes={
  powerbomb:         {pitch:.12,  yaw:0,   roll:.04, high:.08, apex:.32, drop:.46, lean:.56},
  running_powerslam: {pitch:-.74, yaw:.25, roll:.51, high:0,   apex:.26, drop:.33, lean:.77},
  side_toss:         {pitch:-.56, yaw:1.3, roll:1.1, high:.09, apex:.40, drop:.45, lean:.32},
  death_valley_driver:{pitch:-.61,yaw:.13, roll:1.9, high:.04, apex:.37, drop:.39, lean:.67},
  gorilla_press_slam:{pitch:-.59, yaw:.06, roll:1.5, high:.43, apex:.33, drop:.54, lean:.38},
  jackhammer:        {pitch:-2.91,yaw:0,   roll:.18,high:.32, apex:.38, drop:.56, lean:.79},
  olympic_slam:      {pitch:-1.03,yaw:1.7, roll:.91,high:.21, apex:.34, drop:.46, lean:.42},
  suplex:            {pitch:-2.78,yaw:0,   roll:.12,high:.44, apex:.43, drop:.42, lean:-.85},
};
const angle=new Euler(), middle=new Quaternion(), flat=new Quaternion().setFromEuler(angle.set(-Math.PI/2,0,0));
const load=new Quaternion().setFromEuler(angle.set(-.24,0,1.43));
const start=new Vector3(), belt=new Vector3(), end=new Vector3(), head=new Vector3();
const spine=new Vector3(), closest=new Vector3();
const lateral=new Vector3(), clearanceOffset=new Vector3();
export function releasePose(pivot,f,t,receiver) {
  const shape=shapes[f.action], side=f.rack.side;
  const spin=f.action==="side_toss" || f.action==="olympic_slam";
  const rise=smooth(t/shape.apex), fall=smooth((t-shape.apex)/(1-shape.apex));
  if(receiver) {
    middle.setFromEuler(angle.set(shape.pitch,shape.yaw*side,shape.roll));
    pivot.quaternion.copy(load).slerp(middle,rise).slerp(flat,fall);
    pivot.position.set(0,.145,0);
  } else {
    const gather=Math.sin(Math.PI*rise);
    const launch=smooth((t-.22)/.58);
    const wind=spin ? -.46*gather+1.06*launch : .11*gather;
    const drive=Math.sin(Math.PI*smooth((t-.28)/.9));
    const roll=f.action==="death_valley_driver" ? -.39 : -.11;
    pivot.rotation.set(.14+.14*gather+shape.lean*drive,side*wind,side*roll*drive);
    pivot.position.set(0,-.13*gather-.17*drive,0);
  }
}

// Preserve the mat pose in world space while the simulation turns the
// rider to face the lift. Rotating about the ankle here sweeps the head
// through the carrier before either hand has taken the load.
const up=new Vector3(0,1,0), offset=new Vector3(), yaw=new Quaternion();
const extremities=["leftFoot","rightFoot","leftShin","rightShin","leftHand","rightHand","head"];
export function groundGather(actor,f) {
  const from=f.rack.origin;
  const {pivot,hipBind}=actor;
  yaw.setFromAxisAngle(up,from.angle-f.angle);
  offset.copy(hipBind).applyQuaternion(pivot.quaternion).add(pivot.position).applyQuaternion(yaw);
  offset.add(start.set(from.x-f.x,0,from.z-f.z).applyAxisAngle(up,-f.angle));
  pivot.quaternion.premultiply(yaw).slerp(load,smooth(f.age/20));
  pivot.position.copy(offset).sub(start.copy(hipBind).applyQuaternion(pivot.quaternion));
}

export function rackSupport(receiver,owner,f) {
  if(!owner)return;
  const airborne=f.mode==="thrown", exit=f.rack.exit;
  const t=airborne?Math.min(1,f.age/f.duration):0;
  const shape=shapes[f.action];
  const weight=airborne?1:exit?1-smooth(f.age/17):smooth(f.age/(f.rack.origin?20:18));
  const release=airborne?smooth((t-shape.drop)/(1-shape.drop)):0;
  if((!weight && !f.rack.origin) || release===1)return;
  owner.bones.chest.getWorldPosition(start);
  owner.root.worldToLocal(start);
  start.x=receiver.rules>=33?-.078:-.035;
  start.y+=receiver.rules>=33?.25:.22;
  start.z+=.28;
  if(airborne) {
    const effort=smooth(t/shape.apex);
    start.y+=shape.high*effort;
    if(f.action==="suplex") {
      // Roll over one shoulder, passing alongside the crown before
      // the arch. A change of projection axis here creates a visible pop.
      start.x+=.45*f.rack.side*smooth(t/.32);
      start.z-=.46*smooth((t-.17)/.33);
    } else start.z+=.21*effort;
  }
  owner.root.localToWorld(start);
  receiver.bones.pelvis.getWorldPosition(belt);
  end.copy(belt);
  if(airborne) {
    // Land at the simulation footprint, with the spine parallel to the
    // floor. The turn and descent have separate clocks.
    end.copy(receiver.hipBind).applyQuaternion(flat);
    end.y+=.145;
    receiver.root.localToWorld(end);
    const travel=smooth((t-.24)/.76);
    start.x+=(end.x-start.x)*travel;
    start.z+=(end.z-start.z)*travel;
    start.y+=(end.y-start.y)*release;
  }
  if(exit) {
    // Move through the open side with the turn behind. Interpolating
    // two already-rotated pelvis offsets crosses the owner's head.
    end.copy(receiver.hipBind);
    end.y-=.11;
    receiver.root.localToWorld(end);
    start.lerp(end,1-weight).lerp(belt,smooth((f.age-9)/8));
  } else start.lerp(belt,1-weight);

  // Keep the nearest point on the trunk clear of the carrier's crown.
  // The arch passes overhead. Pushing it forwards would reverse its arc.
  owner.bones.head.getWorldPosition(head);
  receiver.bones.chest.getWorldPosition(spine).sub(belt);
  const h=closest.subVectors(head,start).dot(spine)/Math.max(1e-6,spine.lengthSq());
  closest.copy(start).addScaledVector(spine,Math.max(0,Math.min(1.42,h))).sub(head);
  const margin=receiver.rules>=33?.376:.34;
  if(closest.lengthSq()<margin*margin) {
    const length=closest.length();
    // A taller rider can still be folded toward a shorter carrier on the
    // first step out of a tie. Protect the trunk before taking the weight.
    const guard=receiver.rules>=26 && !airborne && !exit && !f.rack.origin ? .315 : 0;
    if(receiver.rules>=39){
      lateral.set(f.rack.side===-1?-1:1,0,0).applyQuaternion(owner.root.quaternion);
      if(rackClearance(clearanceOffset,closest,spine,lateral,margin,weight,guard))
        start.add(clearanceOffset);
    }else{
      const correction=Math.max(guard-length,(margin-length)*smooth(weight*4));
      if(length>1e-6)start.addScaledVector(closest,correction/length);
    }
  }
  if(f.rack.origin && f.age<20) {
    // Apply the same translation to all joints when a bent knee or a
    // hand would pass through the mat while rolling up to the shoulder.
    let clearance=0;
    for(const name of extremities) {
      receiver.bones[name].getWorldPosition(end);
      const radius=name==="head"?.135:name.endsWith("Hand")?.046:.084;
      clearance=Math.max(clearance,receiver.root.position.y+radius-end.y);
    }
    start.y=Math.max(start.y,belt.y+clearance);
  }
  receiver.root.worldToLocal(start);
  receiver.root.worldToLocal(belt);
  receiver.pivot.position.add(start.sub(belt));
  receiver.pivot.updateWorldMatrix(false,true);
}
