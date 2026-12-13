// src/canvas-marks.js
import * as T from "three";

import { deckHeight } from "./deck.js";

// Build a single directional print with an irregular leading pool, fine
// radial trails and scattered secondary droplets. No frame-time randomness.
export function canvasMarks(group) {
  const c=document.createElement("canvas");
  c.width=c.height=256;
  const g=c.getContext("2d");
  let seed=152;
  const draw=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function dot(x,y,r,stretch,a,colour) {
    g.fillStyle=colour;
    g.beginPath();g.ellipse(x,y,r*stretch,r,a,0,Math.PI*2);g.fill();
  }
  for(let i=0;i<170;i++) {
    const a=draw()*6.28,d=draw()**2*101;
    const x=128+Math.cos(a)*d,y=143+Math.sin(a)*d;
    const r=(.8+draw()*6)*(1-d/132);
    dot(x,y,r,1+draw()*1.7,a,i%3?"#971419ee":"#740909f3");
    if(i%6===0)dot(x+Math.cos(a)*12,y+Math.sin(a)*12,r*.38,4.1,a,"#a80c16d5");
    if(i%3===0)dot(128+(draw()-.5)*142,8+draw()*113,1+draw()*2,1+draw()*1.9,1.57,"#b31019e0");
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),12);
  mesh.frustumCulled=false;
  mesh.count=0;
  group.add(mesh);
  const stamp=new T.Object3D(), tint=new T.Color(), dry=new T.Color(0x8a7069);
  return {
    draw(m,enabled,v,q) {
      let n=0;
      if (enabled) for(const spot of m.spots??[]) {
        if(n>=mesh.instanceMatrix.count)break;
        const age=m.tick-spot.t-(spot.delay??29);
        if(age<0)continue;
        const growth=1-Math.exp(-(age+1)/3.1);
        const size=(.27+.63*spot.load)*(.34+.66*growth);
        const y=spot.outside?-.67:q?deckHeight(v,q,spot.x,spot.z):0;
        stamp.position.set(spot.x,y+.007,spot.z);
        stamp.scale.set(size*(.52+.19*Math.cos(spot.t)),size,1);
        stamp.rotation.set(-Math.PI/2,0,Math.PI+spot.angle);
        mesh.setColorAt(n,tint.set(0xffffff).lerp(dry,1-Math.exp(-age/660)));
        stamp.updateMatrix();mesh.setMatrixAt(n++,stamp.matrix);
      }
      mesh.count=n;
      if(n)mesh.instanceColor.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
    },
    release(){mesh.dispose();mesh.material.dispose();mesh.geometry.dispose();map.dispose();}
  };
}

// Push light fragments away from a resting torso. Use the final heel
// and shoulder positions to avoid drifting through the recovering body.
const along=new T.Vector3(),nearest=new T.Vector3(),delta=new T.Vector3();
export function clearDebris(point,actors,players,radius) {
  for (const f of players) {
    const a=actors[f.slot];
    if(!a || !["down","grounded","covered","out","peel"].includes(f.mode)) continue;
    a.bones.pelvis.getWorldPosition(nearest);
    a.bones.head.getWorldPosition(along).sub(nearest);
    const k=delta.subVectors(point,nearest).dot(along)/Math.max(.01,along.lengthSq());
    nearest.addScaledVector(along,Math.max(-.89,Math.min(1,k)));
    if(Math.abs(nearest.y-point.y)>.38)continue;
    delta.subVectors(point,nearest);delta.y=0;
    const d=delta.length();
    if (d<radius) {
      if(d<.001) delta.set(1,0,0);
      point.addScaledVector(delta.normalize(),radius-d);
    }
  }
}
