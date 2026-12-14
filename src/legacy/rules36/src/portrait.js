// src/portrait.js
import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";

// Isolate the actual posed wrestler. A separate lens leaves the broadcast
// framing and AR transform untouched, even when looking up from the mat.
export class Portrait {
  constructor() {
    this.camera = new PerspectiveCamera(34,1,.035,8);
    this.studio = new Scene();
    this.studio.background = new Color(0x191d25);
    this.studio.add(new HemisphereLight(0xf6e6d0,0x39465b,1.38));
    this.key = new DirectionalLight(0xffe3cd,2.5);
    this.rim = new DirectionalLight(0x9bcaff,3.35);
    this.studio.add(this.key,this.rim);
    this.rotation = new Quaternion();
    this.focus = new Vector3();
  }

  render(arena, actor, direction = 1) {
    const { camera, studio, rotation, focus, key, rim } = this;
    const { root, bones, headBind } = actor;
    const parent = root.parent;
    camera.aspect = arena.camera.aspect;
    camera.updateProjectionMatrix();
    bones.head.getWorldQuaternion(rotation).multiply(headBind);
    focus.set(0,-.035,.035).applyQuaternion(rotation).add(bones.head.getWorldPosition(camera.position));
    camera.position.set(.155 * direction,.052,.68)
      .multiplyScalar(Math.max(1,.82/camera.aspect)).applyQuaternion(rotation).add(focus);
    camera.up.set(0,1,0).applyQuaternion(rotation);
    camera.lookAt(focus);
    key.position.set(-direction*.69,.68,.84).applyQuaternion(rotation);
    rim.position.set(direction,.61,-.92).applyQuaternion(rotation);
    studio.add(root);
    try { arena.renderer.render(studio, camera); }
    finally { parent.add(root); }
  }
}
