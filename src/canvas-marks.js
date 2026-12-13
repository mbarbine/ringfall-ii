// src/canvas-marks.js
import * as T from "three";

export function canvasMarks(group) {
  const c=document.createElement("canvas");
  c.width=c.height=192;
  const g=c.getContext("2d");
  for (let i=0;i<68;i++) {
    const a=i*2.39996,r=4+80*((i*17)%47)/47;
    const x=96+r*Math.cos(a),y=96+r*Math.sin(a);
    const radius=(1-r/118)*(1.7+3.9*(i%4)/3);
    g.fillStyle=i%3?"#771616e5":"#ad2621e2";
    g.beginPath();g.ellipse(x,y,radius,radius*1.43,a,0,2*Math.PI);g.fill();
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),12);
  mesh.frustumCulled=false;
  mesh.count=0;
  group.add(mesh);
  const stamp=new T.Object3D();
  return {
    draw(m,enabled) {
      let n=0;
      if (enabled) for(const spot of m.spots??[]) {
        if(n>=mesh.instanceMatrix.count)break;
        const age=m.tick-spot.t-29;
        if(age<0)continue;
        const size=Math.min(1,(age+1)/8)*(.54+.56*spot.load);
        stamp.position.set(spot.x,(spot.outside?-.67:0)+.009,spot.z);
        stamp.scale.set(size*.65,size,1);
        stamp.rotation.set(-Math.PI/2,0,spot.angle+spot.t*.11);
        stamp.updateMatrix();mesh.setMatrixAt(n++,stamp.matrix);
      }
      mesh.count=n;
      if (n) mesh.instanceMatrix.needsUpdate=true;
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
