// src/rigid-solver.js
// Metres, kg, seconds, world-space angular velocities. q is the rotation
// from the fitted world pose, so arbitrary bind axes need no retarget table.
import {Vector3,Quaternion} from 'three';

const v=()=>new Vector3(),rot=()=>new Quaternion();
const limit=(x,a,b)=>Math.min(b,Math.max(a,x));
const up=new Vector3(0,1,0);
const axis=v(),torque=v(),ra=v(),rb=v(),normal=v(),tmp=v(),turn=rot(),delta=rot();

export function rigidLink(key,origin,end,radius,mass,parent=null,limits={}){
  const span=v().subVectors(end,origin),length=span.length();
  const center=origin.clone().addScaledVector(span,.5);
  return {key,mass,inv:1/mass,radius,center,home:center.clone(),old:v(),q:rot(),oldQ:rot(),
    spin:v(),velocity:v(),parent,axis:span.normalize(),origin:origin.clone().sub(center),
    half:Math.max(0,length*.5-radius*.38),bound:length*.5+radius,
    across:12/(mass*(length*length+3*radius*radius)),axial:2/(mass*radius*radius),
    arm:parent&&origin.clone().sub(parent.center),...limits};
}

// Apply the inverse inertia tensor of a solid cylinder about its current axis.
function inertia(b,t){
  axis.copy(b.axis).applyQuaternion(b.q);
  const along=t.dot(axis);
  return t.multiplyScalar(b.across).addScaledVector(axis,(b.axial-b.across)*along);
}
function rotate(b,omega,dt){
  const angle=omega.length();
  if(angle<1e-10)return;
  axis.copy(omega).divideScalar(angle);
  b.q.premultiply(turn.setFromAxisAngle(axis,limit(angle*dt,-.24,.24))).normalize();
}
function weight(b,r,n){
  torque.crossVectors(r,n);
  tmp.copy(torque);
  return b.inv+torque.dot(inertia(b,tmp));
}
function project(b,r,n,lambda){
  b.center.addScaledVector(n,b.inv*lambda);
  rotate(b,inertia(b,torque.crossVectors(r,n)),lambda);
}
function connect(b){
  if(!b.parent)return;
  const a=b.parent;
  ra.copy(b.arm).applyQuaternion(a.q);
  rb.copy(b.origin).applyQuaternion(b.q);
  normal.subVectors(b.center,a.center).add(rb).sub(ra);
  const d=normal.length();
  if(d>1e-7){
    normal.divideScalar(d);
    const lambda=d/(weight(a,ra,normal)+weight(b,rb,normal));
    project(a,ra,normal,lambda);project(b,rb,normal,-lambda);
  }

  // Relative rotation in the reference frame. Separate twist from swing.
  // For a hinge the twist axis is the fitted plane normal of the bent limb.
  delta.copy(a.q).invert().multiply(b.q);
  const sign=delta.w<0?-1:1;
  normal.set(delta.x,delta.y,delta.z).multiplyScalar(sign);
  const size=normal.length();
  if(size<1e-8)return;
  normal.multiplyScalar(2*Math.atan2(size,Math.abs(delta.w))/size);
  const along=normal.dot(b.hinge??b.axis);
  normal.addScaledVector(b.hinge??b.axis,-along);
  const swing=normal.length();
  normal.multiplyScalar(Math.max(0,1-b.cone/Math.max(swing,1e-9)));
  normal.addScaledVector(b.hinge??b.axis,along-limit(along,b.min,b.max));
  const error=normal.length();
  if(error<1e-7)return;
  normal.divideScalar(error).applyQuaternion(a.q);
  const left=normal.dot(inertia(a,tmp.copy(normal)));
  const right=normal.dot(inertia(b,tmp.copy(normal)));
  const lambda=error/(left+right);
  rotate(a,inertia(a,tmp.copy(normal)),lambda);
  rotate(b,inertia(b,tmp.copy(normal)),-lambda);
}

const u=v(),w=v(),diff=v();
// Closest points of two capsule axes, including parallel and point capsules.
function collide(a,b){
  const radius=a.radius+b.radius;
  if(a.center.distanceToSquared(b.center)>(a.bound+b.bound)**2)return;
  u.copy(a.axis).applyQuaternion(a.q);w.copy(b.axis).applyQuaternion(b.q);
  diff.subVectors(a.center,b.center);
  const dot=u.dot(w),x=diff.dot(u),z=diff.dot(w);
  const s=limit((dot*z-x)/Math.max(1e-10,1-dot*dot),-a.half,a.half);
  const t=limit(z+dot*s,-b.half,b.half);
  ra.copy(u).multiplyScalar(limit(t*dot-x,-a.half,a.half));
  rb.copy(w).multiplyScalar(t);
  normal.copy(diff).add(ra).sub(rb);
  const d=normal.length();
  if(d>=radius)return;
  if(d>1e-7)normal.divideScalar(d);
  else normal.subVectors(a.home,b.home).normalize();
  const lambda=(radius-d)/(weight(a,ra,normal)+weight(b,rb,normal));
  project(a,ra,normal,lambda);project(b,rb,normal,-lambda);
  return true;
}
function ground(b,floor){
  let contact=false;
  for(let side=-1;side<=1;side+=2){
    ra.copy(b.axis).applyQuaternion(b.q).multiplyScalar(side*b.half);
    const depth=floor+b.radius-b.center.y-ra.y;
    if(depth<=0)continue;
    project(b,ra,up,depth/weight(b,ra,up));
    contact=true;
  }
  return contact;
}
function velocityImpulse(b,r,n,amount){
  b.velocity.addScaledVector(n,amount*b.inv);
  b.spin.addScaledVector(inertia(b,torque.crossVectors(r,n)),amount);
}
function contactImpulse(b,material){
  ra.copy(b.axis).applyQuaternion(b.q);
  ra.multiplyScalar(ra.y>=0?-b.half:b.half);ra.y-=b.radius;
  tmp.crossVectors(b.spin,ra).add(b.velocity);
  const bounce=b.incoming<-.72?-b.incoming*material.restitution:0;
  const lambda=Math.max(0,bounce-tmp.y)/weight(b,ra,up);
  velocityImpulse(b,ra,up,lambda);
  normal.crossVectors(b.spin,ra).add(b.velocity);normal.y=0;
  const speed=normal.length();
  if(speed<1e-7)return;
  normal.divideScalar(speed);
  const friction=material.tipFriction*Math.max(lambda,b.mass*Math.max(0,-b.incoming));
  velocityImpulse(b,ra,normal,-Math.min(friction,speed/weight(b,ra,normal)));
}

export function integrateBody(links,seconds,{floor=0,material,gravity=9.81,drive=1,passes=5}){
  const pairs=[];
  for(let i=0;i<links.length;i++)for(let j=0;j<i;j++){
    const a=links[i],b=links[j];
    if(a.parent!==b&&a.parent?.parent!==b&&b.parent!==a&&b.parent?.parent!==a)pairs.push(a,b);
  }
  let contacts=0,self=0;
  const dt=1/120;
  for(let step=0;step*dt<seconds-1e-8;step++){
    const h=Math.min(dt,seconds-step*dt),decay=Math.exp(-material.damping*h);
    for(const b of links){
      b.old.copy(b.center);b.oldQ.copy(b.q);
      b.velocity.y-=gravity*h;
      b.velocity.addScaledVector(tmp.subVectors(b.home,b.center),h*drive*(b.parent?37:125));
      b.velocity.multiplyScalar(decay);
      b.spin.addScaledVector(tmp.set(b.q.x,b.q.y,b.q.z),-h*drive*135*Math.sign(b.q.w));
      b.spin.multiplyScalar(decay);
      b.incoming=b.velocity.y;b.touch=false;
      b.center.addScaledVector(b.velocity,h);
      rotate(b,b.spin,h);
    }
    for(let pass=0;pass<passes;pass++){
      for(let j=0;j<links.length;j++)connect(links[pass%2?links.length-1-j:j]);
      if(pass%2===0)for(let j=0;j<pairs.length;j+=2)if(collide(pairs[j],pairs[j+1]))self++;
      if(floor!==-Infinity)for(const b of links)if(ground(b,floor))b.touch=true;
    }
    for(const b of links){
      b.velocity.subVectors(b.center,b.old).divideScalar(h);
      delta.copy(b.oldQ).invert().premultiply(b.q);
      b.spin.set(delta.x,delta.y,delta.z).multiplyScalar(2*Math.sign(delta.w)/h);
      if(b.touch){contactImpulse(b,material);contacts++;}
      b.spin.clampLength(0,18);b.velocity.clampLength(0,9);
    }
  }
  return {contacts,self};
}
