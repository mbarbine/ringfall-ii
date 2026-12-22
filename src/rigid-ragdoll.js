// src/rigid-ragdoll.js
import {Vector3,Quaternion} from 'three';
import {integrateBodies,rigidLink} from './rigid-solver.js';
import {landingContact,landingObstacle,impactSurface} from './material-impact.js';
import {venues} from './league.js';
import {lowThrow} from './chain.js';
import {throwStage} from './performance.js';
import {fallTicks} from './landing-response.js';
import {clamp,smooth} from './support-map.js';

const at=bone=>bone.getWorldPosition(new Vector3());
export function fitBodies(a){
  a.root.updateWorldMatrix(true,true);
  const links=[],byName={},bones=a.bones;
  const scale=clamp(Math.cbrt(a.mass/100),.83,1.22);
  function link(name,next,radius,fraction,cone,twist,hinged=false){
    const bone=bones[name],start=at(bone),parent=byName[bone.parent.name];
    const end=typeof next==='string'?at(bones[next]):next;
    const b=rigidLink(name,start,end,radius*scale,fraction*a.mass,parent,{cone,min:-twist,max:twist});
    if(hinged){
      const angle=parent.axis.angleTo(b.axis);
      const hinge=parent.axis.clone().cross(b.axis);
      if(hinge.lengthSq()<.001)hinge.set(1,0,0).applyQuaternion(bone.getWorldQuaternion(new Quaternion()));
      b.hinge=hinge.normalize();
      b.min=Math.max(-.83,.025-angle);b.max=Math.min(1.18,2.59-angle);
    }
    b.bone=bone;b.bind=bone.getWorldQuaternion(new Quaternion());
    links.push(b);byName[name]=b;
  }
  link('pelvis','abdomen',.123,.16,.31,.25);
  link('abdomen','chest',.118,.12,.31,.21);
  link('chest','head',.136,.196,.28,.26);
  const head=at(bones.head);
  link('head',head.clone().addScaledVector(head.clone().sub(at(bones.chest)).normalize(),.095),.107,.08,.47,.42);
  for(const side of ['left','right']){
    link(side+'UpperArm',side+'Forearm',.067,.032,.94,.52);
    link(side+'Forearm',side+'Hand',.052,.019,.095,0,true);
    link(side+'Hand',at(bones[side+'Middle1']),.042,.007,.48,.32);
    link(side+'Thigh',side+'Shin',.089,.10,.76,.38);
    link(side+'Shin',side+'Foot',.067,.052,.063,0,true);
    const foot=bones[side+'Foot'];
    link(side+'Foot',at(foot).add(new Vector3(0,-.036,.144).applyQuaternion(foot.getWorldQuaternion(new Quaternion()))),
      .051,.012,.44,.22);
  }
  return links;
}

function applyBodies(a,links,weight,floor){
  const q=new Quaternion(),parent=new Quaternion(),base=new Quaternion(),offset=new Vector3(),pt=new Vector3();
  const hips=links[0];
  offset.copy(hips.origin).applyQuaternion(hips.q).add(hips.center).sub(hips.origin).sub(hips.home);
  // Preserve the simulation's ring position. The dynamic pelvis is free to
  // translate within the contact envelope, then hands back to the get-up.
  offset.clampLength(0,.24).applyQuaternion(a.root.getWorldQuaternion(q).invert());
  a.pivot.position.addScaledVector(offset,weight);
  for(const b of links){
    b.bone.parent.getWorldQuaternion(parent);
    q.copy(b.bind).premultiply(b.q).premultiply(parent.invert());
    // World-space blending avoids compounding independent parent offsets.
    q.slerp(base.copy(b.bind).premultiply(parent),1-weight);
    b.bone.quaternion.copy(q);
  }
  if(floor===-Infinity)return;
  // Skinning uses exactly connected joints. Correct any residual projection
  // error after transfer, including when a limb is only partly released.
  let lift=0;
  for(const b of links){
    b.bone.getWorldPosition(pt);
    b.bone.getWorldQuaternion(q).multiply(parent.copy(b.bind).invert());
    const dy=offset.copy(b.axis).applyQuaternion(q).y;
    const bottom=pt.y+dy*b.origin.length()-Math.abs(dy)*b.half-b.radius;
    lift=Math.max(lift,floor-bottom);
  }
  a.pivot.position.y+=lift;
}

export function rigidWindow(a,f,m){
  if(f.wake||f.matPlay||f.crawl?.roll||m.pin||m.lock||f.eliminated||a.mat?.rise>.12)return;
  if(f.mode==='thrown'){
    if(lowThrow(f.action)||f.releaseMove?.escape)return;
    const stage=throwStage(f);
    if(stage<=.68)return;
    return {air:true,age:(stage-.68)*f.duration,weight:smooth((stage-.68)/.12)*smooth((1-stage)/.1)};
  }
  if(f.mode!=='down'||a.mat?.catchFall)return;
  const impact=f.dropHeight!=null?fallTicks(f.dropHeight):f.landed?0:24;
  const age=f.age-impact;
  const fade=smooth((f.duration-f.age-6)/17)*(1-smooth((a.mat?.rise??0)/.12));
  if(age<0)return {air:true,age:f.age,weight:smooth(f.age/7)*smooth(-age/5)*fade};
  if(age<68)return {air:false,age,weight:smooth(age/4)*(1-smooth((age-36)/32))*fade};
}

// Reconstruct the short physical response on the fitted FK sample. Fixed
// substeps give paused, skipped and fractional samples the same solve without
// replaying a wall-clock physics world or serializing renderer state.
export function prepareRagdoll(a,f,m,window){
  if(!window?.weight)return;
  const {age,air,weight}=window;
  const hit=landingContact(m.events,f.slot,m.tick,f.age);
  const venue=venues[m.options.venue];
  const material={...impactSurface(venue.floor,venue.ring,f.outside),...landingObstacle(m.events,hit)};
  const force=clamp((f.dropHeight!=null?Math.sqrt(19.62*f.dropHeight)/3.45:
    hit?.impulse??f.sell?.impulse??f.reaction?.impulse??.88)*Math.sqrt(100/a.mass),.35,1.85);
  const side=hit?.side??f.sell?.side??a.motion.lead;
  const angle=hit?.landingAxis??f.reaction?.angle??a.root.rotation.y;
  const forward=new Vector3(Math.sin(angle),0,Math.cos(angle)),right=new Vector3(forward.z,0,-forward.x);
  const links=fitBodies(a),floor=air?-Infinity:a.root.position.y;
  for(const b of links){
    const sign=b.key.startsWith('left')?-1:b.key.startsWith('right')?1:0;
    const leg=/Thigh|Shin|Foot/.test(b.key);
    const load=sign===side?1:.57;
    b.velocity.copy(forward).multiplyScalar(-.53*force).addScaledVector(right,sign*.29*force);
    b.velocity.y=force*(air?(leg?.88:-.26)*load:sign?(leg?1.42:.96)*load:-2.25);
    b.spin.copy(right).multiplyScalar((sign?(leg?4.1:-3.4)*load:1.72)*force);
    b.spin.addScaledVector(forward,force*(sign||side)*material.coupling*(leg?1.2:2.9));
  }
  return {actor:a,links,air,weight,layer:f.outside,seconds:Math.min(age/60,.33),
    floor,material,gravity:air?0:9.81,passes:a.lightRig?3:5,drive:air?.74:1};
}

export function resolveRagdolls(bodies){
  const results=integrateBodies(bodies);
  for(const [i,{actor,links,weight,floor,air}] of bodies.entries()){
    applyBodies(actor,links,weight,floor);
    if(actor.qualification)actor.qualification.rigid={...results[i],air,weight,bodies:links.length};
  }
}

// Single-character previews have no other body to couple.
export function ragdoll(actor,fighter,match,window){
  const body=prepareRagdoll(actor,fighter,match,window);
  if(body)resolveRagdolls([body]);
}
