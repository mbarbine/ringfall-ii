// src/ground-roll.js
import {Vector3,Quaternion} from 'three';
import {solveChain} from './contact.js';
import {jointReach} from './joint-constraints.js';
import {smooth} from './motion.js';
import {rollTicks} from './crawl.js';
import {actions,clearsMatContact} from './mat-exchange.js';

const hip=new Vector3(),after=new Vector3(),tip=new Vector3(),goal=new Vector3();
const pole=new Vector3(),localHip=new Vector3(),rotation=new Quaternion();
const originalPole=new Vector3(),origin=new Vector3();
const postTarget=new Vector3(),postElbow=new Vector3();
const surface={tip:0,bend:0};

// A late roll can be caught. Keep that contact on the original fitted
// body instead of moving the defender a second time after the strike fit.
export function clearsDrop(g){
  return !!g?.evade && (g.landed==null
    ? clearsMatContact(actions[g.id]?.contact-g.evade) : !g.landed);
}

// Evades cross the mat in fifteen ticks. A steered get-up covers less
// ground and transfers weight onto a posting elbow before the knee rises.
export function rollPhase(f,tick){
  if(f.mode==='down'&&f.crawl?.roll&&Number.isFinite(tick)){
    // The dive dodge travels 1.52 m over the authority's whole roll.
    const t=(tick-f.crawl.t+1)/rollTicks;
    if(t<=0||t>=1)return;
    return {side:f.crawl.roll.side,angle:2*Math.PI*smooth(t),load:Math.sin(Math.PI*t),evade:true};
  }
  const g=f.matPlay;
  if(f.mode==='grounded'&&clearsDrop(g)){
    const t=(f.age-g.evade)/15;
    if(t<=0||t>=1)return;
    return {side:g.roll,angle:2*Math.PI*smooth(t),load:Math.sin(Math.PI*t),evade:true};
  }
  if(f.mode!=='down'||!f.wake)return;
  const {x,z,start}=f.wake;
  const t=(f.age-start)/Math.min(34,f.duration-start);
  if(!(t>0&&t<1))return;
  const effort=Math.min(1,Math.hypot(x,z));
  if(effort<.1)return;
  const across=x*Math.cos(f.angle)-z*Math.sin(f.angle);
  const side=Math.sign(Math.abs(across)>.12?across:x*Math.sin(f.angle)+z*Math.cos(f.angle))||1;
  const load=effort*Math.sin(Math.PI*smooth(t));
  return {side,angle:1.52*load,load,evade:false};
}

export function groundRoll(actor,f,tick){
  const phase=rollPhase(f,tick);
  if(!phase||actor.reducedMotion)return;
  const {side,angle,load,evade}=phase;
  const {pivot,bones,root}=actor;
  const recoveryPost=!evade && actor.contacts.find(c=>c.side!==actor.motion.lead);
  if(recoveryPost){
    // matSupport already fitted this contact before the shoulders rotate.
    recoveryPost.arm.tip.getWorldPosition(postTarget);
    recoveryPost.arm.lower.getWorldPosition(postElbow);
  }
  bones.pelvis.getWorldPosition(hip);
  // The local Y axis follows the spine even during an angled fall.
  pivot.rotateY(side*angle);
  bones.pelvis.getWorldPosition(after);
  pivot.position.add(root.worldToLocal(localHip.copy(hip)).sub(root.worldToLocal(after)));
  bones.chest.rotateY(.24*side*load);
  bones.head.rotateX(.22*load);
  const floor=root.position.y;
  let lift=0;
  for(const [name,r] of [['pelvis',.13],['chest',.145],['head',.107],['leftUpperArm',.074],['rightUpperArm',.074]]){
    lift=Math.max(lift,floor+r-bones[name].getWorldPosition(after).y);
  }
  pivot.position.y+=lift;
  root.getWorldQuaternion(rotation);
  for(const c of actor.contacts){
    const post=c.side===side;
    // After a half turn the left knee belongs on the right of the mat.
    const lateral=evade?c.side*Math.cos(angle):c.side;
    for(const chain of [c.arm,c.leg]){
      const arm=chain===c.arm;
      chain.tip.getWorldPosition(tip);
      // Gather the limbs toward the ribs. Retain matSupport's trailing
      // recovery hand, and tuck the trailing knee later in the rotation.
      const h=actor.hipBind.y;
      goal.set(lateral*(arm?.12:.17),0,arm?.18:.61).multiplyScalar(h).applyQuaternion(rotation).add(hip);
      // This pass follows contact fitting, so retain each boot's fitted support floor.
      surface.tip=floor+(arm?.045:Math.max(.078,c.ankle.y));
      surface.bend=floor+(arm?.073:.085);
      goal.y=surface.tip+(arm?(post&&!evade?0:.19):post?.055:.13)*h;
      goal.lerp(tip,1-load);
      goal.y=Math.max(surface.tip,goal.y);
      pole.set(lateral*(arm?.6:.35),arm?.15:1,arm?1:-.35).applyQuaternion(rotation);
      // Release the bend plane together with the hand and foot targets.
      // Otherwise the trailing knee flips when the get-up takes over.
      if(!evade){
        chain.lower.getWorldPosition(originalPole).sub(chain.upper.getWorldPosition(origin)).normalize();
        pole.normalize().lerp(originalPole,1-smooth(load/.55));
      }
      if(arm && c===recoveryPost){
        goal.copy(postTarget);
        chain.upper.getWorldPosition(origin);
        // Keep the fitted height when the rotated shoulder needs a closer post.
        const reach=jointReach(chain,chain.first+chain.second-.0001);
        const dx=goal.x-origin.x,dz=goal.z-origin.z;
        const distance=Math.hypot(dx,dz);
        const span=Math.sqrt(Math.max(0,reach*reach-(goal.y-origin.y)**2));
        if(distance>span){
          goal.x=origin.x+dx*span/distance;
          goal.z=origin.z+dz*span/distance;
        }
        pole.copy(postElbow).sub(origin).normalize();
      }
      solveChain(chain,goal,pole,surface);
    }
  }
}
