// src/active-body.js
import {Vector3} from "three";
import {smooth} from "./motion.js";
import {fallTicks} from "./landing-response.js";
import {freeClimb} from "./support-map.js";
import {rollTicks} from "./crawl.js";

// A driven pelvis/torso/head chain. Reintegrate from the original impulse
// rather than the preceding render, so scrubbing and frame drops are safe.
// Angles are relative to the animated targets. Ground impulses are unilateral.
export function bodyResponse(age,mass,impulse,ground,drive){
  const force=Math.min(1.6,impulse*Math.sqrt(100/mass));
  let hip=0,chest=0,head=0,h=0;
  let a=force*1.65,b=force*(drive?4.8:3.4),c=force*1.8,vy=ground?force*.92:0;
  for(let i=0;i<Math.min(120,Math.ceil(age*2));i++){
    const dt=Math.min(1,age*2-i)/120;
    const brace=smooth((i-12)/32);
    const waist=68*(chest-hip)+5*(b-a),neck=55*(head-chest)+4*(c-b);
    a+=dt*(.42*waist-(90+brace*90)*hip-13*a);
    b+=dt*(.34*neck-waist-(50+brace*98)*chest-9*b);
    c+=dt*(-neck-64*head-10*c);
    hip=Math.min(.13,hip+a*dt);
    chest=Math.min(.29,chest+b*dt);
    head=Math.min(.21,head+c*dt);
    if(ground){
      vy-=9.81*dt;h+=vy*dt;
      if(h<0){h=0;vy=vy<-.42?-vy*.21:0;}
    }
  }
  return {hip,chest,head,h};
}
const point=new Vector3(),anchor=new Vector3(),axis=new Vector3(0,0,1);
export function support(a){
  const floor=a.root.position.y;
  let lift=0;
  for(const [key,r] of [['pelvis',.125],['chest',.15],['head',.12],['leftUpperArm',.08],
    ['rightUpperArm',.08],['leftHand',.04],['rightHand',.04],['leftFoot',.058],['rightFoot',.058]]){
    a.bones[key].getWorldPosition(point);
    lift=Math.max(lift,floor+r-point.y);
  }
  a.pivot.position.y+=lift;
}

export function activeBody(a,f,m){
  const ground=f.mode==="down",r=f.reaction;
  if(ground&&f.crawl?.roll){
    const u=smooth((m.tick-f.crawl.t+1)/rollTicks);
    // Rotate about the long axis through the pelvis, not the boot origin.
    a.bones.pelvis.getWorldPosition(anchor);
    a.pivot.rotateOnWorldAxis(axis,-2*Math.PI*f.crawl.roll.side*u);
    a.bones.pelvis.getWorldPosition(point);
    a.pivot.position.y+=anchor.y-point.y;
    a.pivot.position.x+=(anchor.x-point.x)*Math.cos(a.root.rotation.y)-(anchor.z-point.z)*Math.sin(a.root.rotation.y);
    support(a);
    return;
  }
  if(!ground && (f.mode!=="stun"||!r||r.t!==f.actionStartedAt))return;
  if(ground&&(f.wake||f.matPlay||m.pin||f.cornerLanding))return;
  const contact=f.dropHeight!=null && freeClimb(m)?fallTicks(f.dropHeight):f.landed?0:24;
  const age=ground?f.age-contact:m.tick-r.t;
  if(age<=0||age>=53)return;
  const hit=ground&&f.landed?f.sell:r;
  const side=hit?.side??a.motion.lead;
  const rear=hit?.rearGear;
  const weight=1-smooth((age-34)/19);
  const mix=(f.wire?.55:1)*weight*smooth((f.duration-f.age)/(ground?26:6));
  const force=hit?.impulse??(ground?.79:.48);
  const {hip,chest,head,h}=bodyResponse(age,a.mass,force,ground,rear==="drive");
  const sign=ground?.42:(rear||hit?.zone==="body")?1:-1;
  a.bones.abdomen.rotateX(sign*hip*mix);
  a.bones.chest.rotateX(sign*chest*mix);
  a.bones.head.rotateX(-sign*head*mix);
  a.bones.chest.rotateZ(side*chest*mix*(ground?.25:.49));
  a.bones.abdomen.rotateY(side*mix*(rear==="spin"?2.4:.4)*chest);
  if(ground){
    a.pivot.position.y+=h*mix;
    support(a);
  }
}
