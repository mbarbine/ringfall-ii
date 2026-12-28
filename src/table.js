// src/table.js
import { venues } from "./league.js";

// Dimensions of the fitted table in metres. The y axis points up.
export const tableSize = { width:1.60, depth:.665, height:.679 };
const halfX = tableSize.width/2, halfZ = tableSize.depth/2;
// The same dimensions drive the rendered halves and post-break footing.
const leafShape={lift:.085,split:.48,stagger:.13,yaw:.24,settle:.34};
function leafMotion(t){
  const drop=Math.min(1,t/.15);
  const settle=1-Math.cos(drop*Math.PI/2);
  const slide=1-(1-Math.min(1,t/leafShape.settle))**2;
  const bounce=t<.15?0:.04*Math.sin(Math.PI*Math.min(1,(t-.15)/.18));
  const tilt=.59*Math.sin(drop*Math.PI);
  const span=halfX/2;
  const top=tableSize.height-(tableSize.height-leafShape.lift)*settle;
  const center=Math.max(.077+span*Math.sin(tilt),top-span*Math.sin(tilt))+bounce;
  return {settle,slide,tilt,span,center};
}
export function boardHeight(table,x,z,age){
  if(!table?.broken||![table.x,table.z,x,z,age].every(Number.isFinite)||age<.22)return 0;
  const {slide,center,span}=leafMotion(age);
  // Only support the late settling phase, after the steep fracture tilt has
  // ended. Follow the moving panel's actual footprint and rebound, with a
  // continuous four-to-five-tick IK handoff instead of its future resting pose.
  const ease=t=>{const w=Math.max(0,Math.min(1,t));return w*w*(3-2*w);};
  const weight=ease((age-.22)/.07);
  let support=0;
  for(const side of [-1,1]){
    const theta=side*slide*leafShape.yaw;
    const dx=x-table.x-side*(span+leafShape.split*slide),dz=z-table.z-side*slide*leafShape.stagger;
    const u=Math.abs(dx*Math.cos(theta)-dz*Math.sin(theta))-span;
    const v=Math.abs(dx*Math.sin(theta)+dz*Math.cos(theta))-halfZ;
    // Preserve the rounded edge transition, even if the two supports overlap.
    support=Math.max(support,ease(1-Math.max(u,v)/.075));
  }
  const height=age>=leafShape.settle?leafShape.lift:center;
  return height*weight*support;
}
const standing = new Set(["ready","stun","attack","taunt","sidestep","dodge",
  "jump","carrier","grip","held","lock","trapped","assist","throw","pickup","whipped"]);

export function tableOnFloor(m,f) {
  return m.version>=12 && !m.table.broken && f.outside===venues[m.options.venue].ring;
}

// A segment against the top, including the width of the body when falling.
// Endpoints may both lie off the board while the chest crosses its centre.
export function cutsTable(table,a,b,margin=0) {
  let lo=0, hi=1;
  for(const axis of ["x","z"]) {
    const origin=a[axis]-table[axis], delta=b[axis]-a[axis];
    const half=(axis==="x"?halfX:halfZ)+margin;
    if(Math.abs(delta)<1e-8) {
      if(Math.abs(origin)>half)return false;
      continue;
    }
    const t1=(-half-origin)/delta,t2=(half-origin)/delta;
    lo=Math.max(lo,Math.min(t1,t2));
    hi=Math.min(hi,Math.max(t1,t2));
    if(hi<lo)return false;
  }
  return true;
}

export function bodyOnTable(m,f) {
  if(!tableOnFloor(m,f))return false;
  const head={x:f.x-1.72*Math.sin(f.angle),z:f.z-1.72*Math.cos(f.angle)};
  return cutsTable(m.table,f,head,.20);
}

export function tableGap(table,f) {
  return Math.hypot(Math.max(0,Math.abs(f.x-table.x)-halfX),
                    Math.max(0,Math.abs(f.z-table.z)-halfZ));
}

export function clearTable(m,f) {
  if(!tableOnFloor(m,f) || !standing.has(f.mode) || f.eliminated || f.airFrom)return;
  const dx=f.x-m.table.x,dz=f.z-m.table.z;
  const radius=f.outside?.34:.53;
  if(Math.abs(dx)>=halfX+radius || Math.abs(dz)>=halfZ+radius)return;
  // Project out along the nearest face or rounded corner. Remove only the
  // inward velocity so a diagonal input runs along the edge without jitter.
  let nx=dx-Math.min(halfX,Math.max(-halfX,dx));
  let nz=dz-Math.min(halfZ,Math.max(-halfZ,dz));
  const length=Math.hypot(nx,nz);
  if(length>=radius)return;
  let depth=radius-length;
  if(length>1e-8) {
    nx/=length; nz/=length;
  } else if(halfX-Math.abs(dx)<halfZ-Math.abs(dz)) {
    nx=Math.sign(dx)||1; nz=0; depth+=halfX-Math.abs(dx);
  } else {
    nx=0; nz=Math.sign(dz)||1; depth+=halfZ-Math.abs(dz);
  }
  f.x+=nx*depth;
  f.z+=nz*depth;
  if(f.mode==="ready") {
    const normal=Math.min(0,f.vx*nx+f.vz*nz);
    f.vx-=normal*nx;
    f.vz-=normal*nz;
    const speed=Math.hypot(f.vx,f.vz);
    f.distance=Math.max(0,f.distance-(f.speed-speed)/60);
    f.speed=speed;
    if(speed<.15) {
      f.runTicks=0;
      if (f.coast) f.coast=0;
    }
  }
}

// When the short path crosses the top, go round a shared end. Both
// opponents choose the same end even in a symmetric starting position.
export function skirtTable(m,f,p) {
  if(!tableOnFloor(m,f) || f.outside!==p.outside || !cutsTable(m.table,f,p,.18))return;
  const dx=f.x-m.table.x,dz=f.z-m.table.z;
  let x,z;
  if(Math.abs(dz)>=halfZ && (!f.outside || Math.abs(dx)<halfX)) {
    x=(Math.sign(dx+p.x-m.table.x)||1)*(halfX+.66)-dx;
    z=Math.sign(dz)*(halfZ+.54)-dz;
  } else {
    x=Math.sign(dx)*(halfX+(f.outside?.34:.55))-dx;
    z=(Math.sign(dz+p.z-m.table.z)||1)*(halfZ+.69)-dz;
  }
  const distance=Math.max(.01,Math.hypot(x,z));
  return {x:x/distance,z:z/distance};
}

// Use the fitted prop's wood and edging on both halves. Keep the legs
// together so they fold flat under the split top, with no new textures.
export function splitTop(table,group) {
  function part(top) {
    const mesh=table.clone();
    mesh.traverse(node=>{
      if(node.isMesh)node.visible=top===["timber","rubber"].includes(node.material.name);
    });
    mesh.visible=false;
    group.add(mesh);
    return mesh;
  }
  const base=part(false),left=part(true),right=part(true);
  base.matrixAutoUpdate=false;
  const height=tableSize.height;
  return (broken,t)=>{
    base.visible=left.visible=right.visible=broken;
    if(!broken)return;
    const {x,y,z}=table.position;
    // Replay-safe analytic motion. Each edge drops with the buckling frame,
    // the crack opens downwards and the two leaves settle with one rebound.
    const {settle,slide,tilt,span,center}=leafMotion(t);
    const h=Math.max(.038,1-settle);
    base.matrix.set(1,0,0,x, 0,h,0,y, 0,-Math.sqrt(1-h*h),1,z, 0,0,0,1);
    base.matrixWorldNeedsUpdate=true;
    for(const side of [-1,1]) {
      const leaf=side<0?left:right;
      leaf.scale.x=.5;
      leaf.rotation.set(0,side*slide*leafShape.yaw,side*tilt,"YXZ");
      const lateral=side*(span+leafShape.split*slide+height*Math.sin(tilt)*Math.cos(slide*leafShape.yaw));
      leaf.position.set(x+lateral,y+center-height*Math.cos(tilt),
        z+side*slide*leafShape.stagger-height*Math.sin(tilt)*Math.sin(slide*leafShape.yaw));
    }
  };
}
