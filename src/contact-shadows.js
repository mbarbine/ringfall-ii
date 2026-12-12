// src/contact-shadows.js
import * as T from "three";
import { deckHeight } from "./deck.js";

const points = ["leftFoot", "rightFoot", "leftShin", "rightShin", "pelvis", "chest", "head"];
const pose = new T.Object3D();
const position = new T.Vector3();

// One shared draw for all four seats, even with the shadow map disabled.
export function contactShadows(scene) {
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 at;
      void main() {
        at = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 at;
      void main() {
        float a = max(0., 1. - dot(at, at));
        gl_FragColor = vec4(0.026, 0.019, 0.024, 0.41 * a * a);
      }`,
  });
  const shadows = new T.InstancedMesh(plane, material, 4 * points.length + 4);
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
        const width = (j < 2 ? 0.36 : j === 4 || j === 5 ? 0.93 : 0.56) * Math.sqrt(contact);
        pose.scale.set(width, 1, 1.38 * width);
        pose.updateMatrix();
        shadows.setMatrixAt(count++, pose.matrix);
      }
    }
    // Project the official's and visitor's shoe contacts into the
    // same instance buffer as the wrestlers. Collapse them under a fall.
    function extra(x,z,y,yaw,tilt,stride,opacity) {
      const floor=v.ring && (Math.abs(x)>v.x+.35 || Math.abs(z)>v.z+.35)?-.67:0;
      const amount=T.MathUtils.clamp(1-(y-floor)*.99,0,1)*opacity;
      if (amount<=.02) return;
      const low=Math.abs(Math.sin(tilt)),size=Math.sqrt(amount);
      for(const side of [-1,1]) {
        const u=.14*side*(1-low),w=(stride*.28*side+.05)*(1-low)+side*.42*low;
        const X=x+u*Math.cos(yaw)+w*Math.sin(yaw),Z=z-u*Math.sin(yaw)+w*Math.cos(yaw);
        const level=floor || (q?deckHeight(v,q,X,Z):0);
        pose.position.set(X,level+.009,Z);
        pose.rotation.y=yaw;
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
      pose.scale.set(.31,1,.46);
      pose.updateMatrix();
      shadows.setMatrixAt(count++,pose.matrix);
    }
    if(guest?.body.visible && guest.contact) {
      const {x,z,y,yaw,tilt,size}=guest.contact;
      extra(x,z,y,yaw,tilt,guest.stride.value,size);
    }
    shadows.count = count;
    shadows.instanceMatrix.needsUpdate = true;
  };
}
