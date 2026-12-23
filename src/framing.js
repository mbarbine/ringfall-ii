// src/framing.js
import { Box3, Vector3 } from "three";
import { venues } from "./league.js";
import { equipment } from "./environment.js";

const bounds = new Box3(), position = new Vector3(), direction = new Vector3();
const landmarks = ["head", "pelvis", "leftFoot", "rightFoot", "leftHand", "rightHand"];

// Fit both heads after recoil and roll. Correct a short frame with a small
// pan first. Pull back only when the two padded heads cannot fit together.
export function frameFaces(camera,actors){
  camera.updateMatrixWorld(true);
  const yLimit=Math.tan(camera.fov*Math.PI/360)*.88,xLimit=yLimit*camera.aspect;
  let xMin=-Infinity,xMax=Infinity,yMin=-Infinity,yMax=Infinity;
  for(const actor of actors){
    actor.bones.head.getWorldPosition(position).applyMatrix4(camera.matrixWorldInverse);
    const {x,y,z}=position;
    xMin=Math.max(xMin,x+.17+z*xLimit);
    xMax=Math.min(xMax,x-.17-z*xLimit);
    yMin=Math.max(yMin,y+.21+z*yLimit);
    yMax=Math.min(yMax,y-.17-z*yLimit);
  }
  const dolly=Math.max(0,(xMin-xMax)/(2*xLimit),(yMin-yMax)/(2*yLimit));
  camera.translateX(Math.max(xMin-dolly*xLimit,Math.min(0,xMax+dolly*xLimit)));
  camera.translateY(Math.max(yMin-dolly*yLimit,Math.min(0,yMax+dolly*yLimit)));
  camera.translateZ(dolly);
}

// Root coordinates are at the heels. A grounded fighter's head can be nearly
// two metres away. Frame the actual skeletons, including when scrubbing.
export function replayFrame(actors, target, eye, aspect, axis, floor) {
  bounds.makeEmpty();
  for (const actor of actors)
    for (const name of landmarks)
      bounds.expandByPoint(actor.bones[name].getWorldPosition(position));
  bounds.getCenter(target);
  const height = bounds.max.y - bounds.min.y;
  const span = Math.hypot(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
  const distance = Math.max(3.6, (height + 0.64) * 2.15, (span + 0.6) * 2 / aspect);
  target.y -= 0.14;
  const low = Math.max(0, 1 - (target.y - floor));
  eye.set(Math.sin(axis) * distance, 0.9 + low * 1.66, Math.cos(axis) * distance).add(target);
}

// Fit each point to the safe part of the frustum. Dolly out along the optical
// axis immediately if contact leaves frame, then ease back toward the shot.
export function hudLimit(height,compact,team) {
  const pixels=compact?(team?118:82):(team?146:126);
  return Math.max(.51,Math.min(.83,1-2*pixels/Math.max(1,height)));
}

export function controlFrameState(state,{spectator=false,replay=false,tabletop=false,result=false,snap=false}={}) {
  if(snap)state.pan=0;
  if(!state.enabled||spectator||replay||tabletop||result){state.pan=0;return null;}
  return state;
}

export function clearance(camera, actors, dt, prior, replay, upper=.83, closeHands=0, controls=null) {
  // When the overlay closes, return to the original shot and its original
  // per-landmark allowances; an old constrained pan must not hold the lens.
  const releasing=controls&&!replay&&controls.lower==null&&controls.pan;
  if(releasing){
    controls.pan*=Math.exp(-3.6*dt);
    if(Math.abs(controls.pan)<1e-8)controls.pan=0;
    camera.translateY(controls.pan);
  }
  camera.updateMatrixWorld(true);
  const tan = Math.tan(camera.fov * Math.PI / 360);
  let retreat = prior * Math.exp(-3.6 * dt);
  // Measured lower controls can leave an asymmetric viewing band. Shift the
  // existing lens in its own vertical plane before adding any extra dolly.
  const lower=controls?.lower??.79;
  const panControls=controls && !replay && controls.lower!=null && upper+lower>0;
  let panMin=-Infinity,panMax=Infinity;
  for (const actor of actors) {
    for (const name of landmarks) {
      actor.bones[name].getWorldPosition(position).applyMatrix4(camera.matrixWorldInverse);
      const { x, y, z } = position;
      const pad = name === "head" ? 0.19 : name.endsWith("Foot") && y > 0 ? .235 : .11;
      retreat=Math.max(retreat,z+(Math.abs(x)+pad)/(tan*camera.aspect*.89));
      if(panControls){
        panMin=Math.max(panMin,y+pad+z*tan*upper);
        panMax=Math.min(panMax,y-pad-z*tan*lower);
      }else{
        const limit = y < 0 ? (replay ? 0.63 : 0.79+(name.endsWith("Foot")?.52*closeHands:0)) : upper;
        retreat=Math.max(retreat,z+(Math.abs(y)+pad)/(tan*limit));
      }
    }
  }
  if(panControls && panMin!==-Infinity){
    retreat=Math.max(retreat,(panMin-panMax)/(tan*(upper+lower)));
    const release=(controls.pan??0)*Math.exp(-3.6*dt);
    controls.pan=Math.max(panMin-retreat*tan*upper,Math.min(release,panMax+retreat*tan*lower));
    camera.translateY(controls.pan);
  }else if(controls&&!releasing)controls.pan=0;
  camera.position.addScaledVector(camera.getWorldDirection(direction), -retreat);
  return retreat;
}

// Test each candidate against the whole set. Projecting out one prop at
// a time used to push the official back into the table beside the rail.
export function clearOfficial(point, m, avoidPlayers=true) {
  const v = venues[m.options.venue];
  const limitX = v.x-.54, limitZ = v.z-.54;
  function blocked(x,z) {
    if (Math.abs(x)>limitX || Math.abs(z)>limitZ) return true;
    if (!v.ring && !m.table.broken &&
        Math.abs(x-m.table.x)<1.56 && Math.abs(z-m.table.z)<.96) return true;
    for (const o of m.objects ?? []) {
      if (o.outside || o.brokenAt != null || o.owner != null || o.flight) continue;
      const { rx, rz } = equipment[o.kind];
      if (Math.abs(x-o.x)<rx+.43 && Math.abs(z-o.z)<rz+.43) return true;
    }
    if (!avoidPlayers) return false;
    for (const f of m.players) {
      if (f.outside || f.eliminated) continue;
      const dx=x-f.x, dz=z-f.z;
      if (f.mode==="covered" || f.mode==="down") {
        const u=Math.sin(f.angle), w=Math.cos(f.angle);
        const t=Math.min(1.8,Math.max(0,-dx*u-dz*w));
        if ((dx+t*u)**2+(dz+t*w)**2<.61**2) return true;
      } else if (dx*dx+dz*dz<.77**2) return true;
    }
    return false;
  }
  if (!blocked(point.x,point.z)) return point;
  for (let r=.10;r<=4;r+=.10) {
    for (const [dx,dz] of rays) {
      const x=point.x+dx*r,z=point.z+dz*r;
      if (!blocked(x,z)) return point.set(x,point.y,z);
    }
  }
  return point;
}
const rays=Array.from({length:24},(_,i)=>[Math.sin(i*Math.PI/12),Math.cos(i*Math.PI/12)]);

const detailBounds = new Box3();
const feature = new Vector3();
// Ground exchanges need their real shoulders and hips centered, not heel roots.
export function groundFrame(actors,target,eye,aspect,axis) {
  detailBounds.makeEmpty();
  for(const actor of actors)for(const name of landmarks)
    detailBounds.expandByPoint(actor.bones[name].getWorldPosition(feature));
  detailBounds.getCenter(target);
  target.y=Math.max(target.y,.28);
  const span=Math.hypot(detailBounds.max.x-detailBounds.min.x,detailBounds.max.z-detailBounds.min.z);
  const range=Math.max(3.65,span*.87+1.2,span*1.16/Math.max(.72,aspect));
  eye.set(Math.sin(axis)*range,1.8,Math.cos(axis)*range).add(target);
}
// The close camera follows the actual lift. Choose a fixed side for the
// gather and give the landing back to the full-body angle before impact.
export function liftFrame(owner, receiver, target, eye, aspect, axis, phase, fullBody=false) {
  detailBounds.makeEmpty();
  for (const actor of [owner,receiver]) {
    for (const name of ["head","pelvis","leftHand","rightHand"]) {
      actor.bones[name].getWorldPosition(feature);
      detailBounds.expandByPoint(feature);
    }
  }
  // Use a continuous envelope through inversion. Switching landmarks
  // at belt height caused a one-frame change of centre and distance.
  const belt = receiver.bones.pelvis.getWorldPosition(feature).y;
  let inverted = false;
  for (const name of ["leftFoot", "rightFoot"]) {
    receiver.bones[name].getWorldPosition(feature);
    if (feature.y > belt) inverted = true;
    if (fullBody || feature.y > belt) detailBounds.expandByPoint(feature);
  }
  if (fullBody || inverted) {
    for (const name of ["leftFoot","rightFoot"])
      detailBounds.expandByPoint(owner.bones[name].getWorldPosition(feature));
  }
  detailBounds.getCenter(target);
  target.y += .034;
  const height = detailBounds.max.y - detailBounds.min.y;
  const span = Math.hypot(detailBounds.max.x-detailBounds.min.x,detailBounds.max.z-detailBounds.min.z);
  const distance = Math.max(3.08, (height+.57)*2.05, (span+.55)*1.94/aspect);
  const yaw = axis + (phase-.48)*.41;
  eye.set(Math.sin(yaw)*distance, -.19+.32*phase, Math.cos(yaw)*distance).add(target);
  return inverted;
}

// The rules close the pin on the third slap. Keep its final picture
// for the results frame and for a spectator seeking directly to the bell.
export function countView(m) {
  if (m.pin) return m.pin;
  if (m.result?.method!=="Pinfall" && m.intermission?.method!=="Pinfall") return null;
  const d=m.players.find(f=>f.mode==="covered" && f.pressSide);
  return d ? {defender:d.slot,age:180,entry:36,path:{duration:36,side:d.pressSide}} : null;
}

// Both shoulders are well behind the defender's root. Take the open
// side opposite the covering hips, leaving the counting hand in view.
export function pinFrame(d, side, target, eye, fixed, aspect=16/9, phone=false) {
  const x = Math.sin(d.angle), z = Math.cos(d.angle);
  const floor = d.outside ? -.67 : 0;
  const azimuth = fixed ? Math.atan2(eye.x-target.x,eye.z-target.z) : d.angle - side*2.25;
  const elevation = fixed ? Math.max(.46,Math.atan2(eye.y-target.y,
    Math.hypot(eye.x-target.x,eye.z-target.z))) : .81;
  const narrow=Math.max(0,Math.min(1,(1-aspect)*2));
  const landscape=phone && aspect>1;
  const range = (fixed ? 4.78 : 4.16)+narrow*1.85+(landscape?.99:0);
  const dist = range*Math.cos(elevation);
  // Leave room for the referee along the head side in portrait.
  const depth=1.16+.28*narrow, offset=.14-.2*narrow;
  target.set(d.x-depth*x-offset*side*z, floor+(landscape?.28:.36), d.z-depth*z+offset*side*x);
  eye.set(Math.sin(azimuth)*dist, range*Math.sin(elevation), Math.cos(azimuth)*dist).add(target);
}

// A low camera looking across the deck can lose a receiver behind the
// apron even when the whole skeleton fits in the frustum. Raise the pitch
// around the existing aim, preserving lens distance and horizontal bearing.
export function clearApronView(eye,target,live,venue){
  if(!venue.ring || live.length!==2 || !live.every(f=>f.outside))return;
  const receiver=live.find(f=>f.mode==="thrown" || f.mode==="down" && f.landed);
  if(!receiver)return;
  const dx=eye.x-target.x,dz=eye.z-target.z,dy=eye.y-target.y;
  const span=Math.hypot(dx,dz),radius=Math.hypot(span,dy);
  if(span<.01)return;
  const current=Math.atan2(dy,span);
  let pitch=current;
  for(const axis of ["x","z"]){
    const side=Math.sign(receiver[axis]),edge=venue[axis];
    if(side*target[axis]<=edge || side*eye[axis]>=edge ||
       !live.every(f=>side*f[axis]>=edge))continue;
    // At the apron plane clear the deck by 8 cm on the ray toward a
    // point 12 cm outside and 55 cm below it. Solve for the minimum tilt.
    const slope=.63/.12;
    const a=slope*side*(target[axis]-eye[axis])/span;
    const b=(.08-target.y+slope*(edge-side*target[axis]))/radius;
    pitch=Math.max(pitch,Math.atan(a)+Math.asin(Math.max(-1,Math.min(1,b/Math.hypot(1,a)))));
  }
  if(pitch<=current)return;
  // Ease into the view during pickup, before the head drops below deck.
  const u=receiver.mode==="thrown"?Math.min(1,receiver.age/Math.max(1,.55*receiver.duration)):1;
  const tilt=current+(pitch-current)*u*u*(3-2*u);
  const scale=radius*Math.cos(tilt)/span;
  eye.set(target.x+dx*scale,target.y+radius*Math.sin(tilt),target.z+dz*scale);
}
