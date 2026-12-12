// src/tabletop.js
import { Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, RingGeometry, Scene } from "three";
import { venues } from "./league.js";

export async function supportsAR(xr, secure) {
  if (!secure || !xr?.isSessionSupported) return false;
  try { return await xr.isSessionSupported("immersive-ar"); }
  catch { return false; }
}

export function tableTransform(hit, venue, width = 0.8) {
  if (!hit || !venue?.ring || !Number.isFinite(width) || width <= 0) return null;
  const pose = new Matrix4().fromArray(hit);
  // A wall or a lost hit is not a valid placement surface.
  if (!pose.elements.every(Number.isFinite) || pose.elements[5] < 0.94) return null;
  const s = width / (2 * venue.x);
  return pose.multiply(new Matrix4().makeScale(s, s, s))
    .multiply(new Matrix4().makeTranslation(0, 0.76, 0));
}

export class Tabletop {
  constructor(arena) {
    this.arena = arena;
    this.camera = new PerspectiveCamera(50, 1, 0.03, 20);
    this.guide = new Scene();
    this.marker = new Mesh(new RingGeometry(0.064, 0.071, 48).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: 0xff6738 }));
    this.marker.matrixAutoUpdate = false;
    this.guide.add(this.marker);
  }
  async start(xr, onPlace, onEnd) {
    const { renderer, scene, venueId } = this.arena;
    const session = await xr.requestSession("immersive-ar", { requiredFeatures: ["local", "hit-test"] });
    this.session = session;
    const background = scene.background, fog = scene.fog, alpha = renderer.getClearAlpha();
    const select = () => {
      if (!this.candidate || this.placement) return;
      this.placement = this.candidate;
      this.source?.cancel();
      this.source = null;
      onPlace();
    };
    const end = () => {
      session.removeEventListener("select", select);
      this.session = this.placement = this.source = this.candidate = null;
      scene.background = background;
      scene.fog = fog;
      renderer.setClearAlpha(alpha);
      renderer.xr.enabled = false;
      queueMicrotask(() => { this.arena.resize(); onEnd(); });
    };
    session.addEventListener("end", end, { once: true });
    try {
      const space = await session.requestReferenceSpace("viewer");
      const source = await session.requestHitTestSource({ space });
      if (!this.session) return;
      this.source = source;
      this.venue = venues[venueId];
      session.addEventListener("select", select);
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType("local");
      scene.background = scene.fog = null;
      renderer.setClearAlpha(0);
      await renderer.xr.setSession(session);
    } catch (err) {
      if (this.session) await session.end().catch(() => {});
      throw err;
    }
  }
  scan(frame) {
    const renderer = this.arena.renderer;
    const reference = renderer.xr.getReferenceSpace();
    this.candidate = null;
    if (frame && reference && this.source) {
      for (const hit of frame.getHitTestResults(this.source)) {
        const matrix = hit.getPose(reference)?.transform.matrix;
        this.candidate = tableTransform(matrix, this.venue);
        if (!this.candidate) continue;
        this.marker.matrix.fromArray(matrix);
        this.marker.matrixWorldNeedsUpdate = true;
        break;
      }
    }
    this.marker.visible = !!this.candidate;
    renderer.render(this.guide, this.camera);
  }
  present({ scene, renderer, venue, deck }) {
    // Apply metres-to-miniature scaling for this draw only. Network snapshots,
    // feet, shadow samples and the next IK solve stay in match coordinates.
    const old = scene.matrix.clone(), auto = scene.matrixAutoUpdate;
    const hidden = venue.children.filter(part => part.visible && !part.userData.ring && !deck.includes(part));
    try {
      for (const part of hidden) part.visible = false;
      scene.matrixAutoUpdate = false;
      scene.matrix.copy(this.placement);
      scene.matrixWorldNeedsUpdate = true;
      renderer.render(scene, this.camera);
    } finally {
      for (const part of hidden) part.visible = true;
      scene.matrix.copy(old);
      scene.matrixAutoUpdate = auto;
      scene.updateMatrixWorld(true);
    }
  }
}
