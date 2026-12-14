// src/contact-shadows.js
import * as T from "three";
import { deckHeight } from "./deck.js";

const points = ["leftFoot", "rightFoot", "leftShin", "rightShin", "pelvis", "chest", "head", "leftHand", "rightHand", "leftForearm", "rightForearm"];
const pose = new T.Object3D();
const position = new T.Vector3();

// One shared draw for all four seats, even with the shadow map disabled.
export function contactShadows(scene) {
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const opacity=new T.InstancedBufferAttribute(new Float32Array(4*points.length+26),1);
  plane.setAttribute("weight",opacity);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      attribute float weight; varying float shade; varying vec2 at;
      void main() {
        shade=weight; at = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying float shade; varying vec2 at;
      void main() {
        float a = max(0., 1. - dot(at, at));
        gl_FragColor = vec4(0.026, 0.019, 0.024, shade * a * a);
      }`,
  });
  const shadows = new T.InstancedMesh(plane, material, opacity.count);
  shadows.frustumCulled = false;
  scene.add(shadows);
  return (actors, m, v, q, stage) => {
    let count = 0;
    for (const [i, actor] of actors.entries()) {
      const floor = m.players[i].outside ? -0.67 : 0;
      for (const [j, key] of points.entries()) {
        actor.bones[key].getWorldPosition(position);
        const height = floor || (q ? deckHeight(v, q, position.x, position.z) : 0);
        const contact = T.MathUtils.clamp((0.59 - position.y + height) / 0.42, 0, 1);
        if (contact <= 0) continue;
        pose.position.set(position.x, height + 0.008, position.z);
        pose.rotation.y = actor.root.rotation.y;
        const width = (j<2?.39:j===4||j===5?.97:j>=7?.33:.55)*(1.18-.18*contact);
        opacity.setX(count,(j<2?.62:j>=7?.33:.44)*contact);
        pose.scale.set(width, 1, 1.38 * width);
        pose.updateMatrix();
        shadows.setMatrixAt(count++, pose.matrix);
      }
    }
    // Wide penumbra under a raised wrestler, tighter contact under loose
    // equipment. All of these share the same draw on low-power devices.
    function pool(x,z,y,w,d,alpha) {
      if(count>=opacity.count)return;
      pose.position.set(x,y+.006,z);
      pose.rotation.y=0;
      pose.scale.set(w,1,d);
      opacity.setX(count,alpha);
      pose.updateMatrix();shadows.setMatrixAt(count++,pose.matrix);
    }
    for(const [i,a] of actors.entries()) {
      a.bones.pelvis.getWorldPosition(position);
      const base=m.players[i].outside?-.67:q?deckHeight(v,q,position.x,position.z):0;
      const elevation=Math.max(0,position.y-base);
      pool(position.x,position.z,base,1.22+elevation*.41,1.48+elevation*.51,.25/(1+elevation*.65));
    }
    for(const o of m.objects??[]) {
      if(o.owner!=null || o.flight || o.brokenAt!=null || stage?.equipment?.models?.[o.kind]?.visible===false)continue;
      const y=o.outside?-.67:0;
      if(o.kind==="bin")pool(o.x,o.z,y,1.18,1.18,.68);
      else if(o.kind==="chair")pool(o.x,o.z,y,1.04,1.21,.39);
      else if(o.kind==="rail" || o.kind==="pallet")pool(o.x,o.z,y,2.72,o.kind==="rail"?.91:1.83,.51);
      else pool(o.x,o.z,y,1.45,1.36,.46);
    }
    if(m.table && !m.table.broken)pool(m.table.x,m.table.z,v.ring?-.67:0,2.8,1.41,.45);
    // Project the official's and visitor's shoe contacts into the
    // same instance buffer as the wrestlers. Collapse them under a fall.
    function extra(x,z,y,yaw,tilt,stride,gain) {
      const floor=v.ring && (Math.abs(x)>v.x+.35 || Math.abs(z)>v.z+.35)?-.67:0;
      const amount=T.MathUtils.clamp(1-(y-floor)*.99,0,1)*gain;
      if (amount<=.02) return;
      const low=Math.abs(Math.sin(tilt)),size=Math.sqrt(amount);
      for(const side of [-1,1]) {
        const u=.14*side*(1-low),w=(stride*.28*side+.05)*(1-low)+side*.42*low;
        const X=x+u*Math.cos(yaw)+w*Math.sin(yaw),Z=z-u*Math.sin(yaw)+w*Math.cos(yaw);
        const level=floor || (q?deckHeight(v,q,X,Z):0);
        pose.position.set(X,level+.009,Z);
        pose.rotation.y=yaw;
        opacity.setX(count,.43*amount);
        pose.scale.set((.43+low*.46)*size,1,(.6+low*.89)*size);
        pose.updateMatrix();
        shadows.setMatrixAt(count++,pose.matrix);
      }
    }
    const ref=stage?.ref?.referee, guest=stage?.guest;
    if(ref?.visible)for(const c of stage.ref.rig.contacts) {
      c.leg.tip.getWorldPosition(position);
      pose.position.set(position.x,.009,position.z);
      pose.rotation.y=ref.rotation.y;
      opacity.setX(count,.56);
      pose.scale.set(.31,1,.46);
      pose.updateMatrix();
      shadows.setMatrixAt(count++,pose.matrix);
    }
    if(guest?.body.visible && guest.contact) {
      const {x,z,y,yaw,tilt,size}=guest.contact;
      extra(x,z,y,yaw,tilt,guest.stride.value,size);
    }
    opacity.needsUpdate=true;
    shadows.count = count;
    shadows.instanceMatrix.needsUpdate = true;
  };
}
