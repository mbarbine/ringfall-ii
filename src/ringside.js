import * as T from "three";
import { crowdHeat } from "./crowd.js";

const palettes = {
  dome: [0x151b2b, 0xffc699, 0x719adc],
  turkey_dome: [0x241a16, 0xffbc75, 0x8abac0],
  yard: [0x172325, 0xffcea3, 0x89bdaf],
  backstage: [0x132124, 0xc5e7dd, 0xffb47e],
  underground: [0x1b172b, 0xf3b19e, 0xb69cff],
};
export function lightVenue(arena, id, venue) {
  const [night, warm, cool] = palettes[id];
  arena.scene.background = new T.Color(night);
  arena.scene.fog = new T.FogExp2(night, 0.041);
  arena.key.color.set(warm);
  arena.rim.color.set(cool);
  if (id === "yard") {
    const sky = arena.texture("/kit/night.webp");
    const skyPanel = arena.mesh(
      new T.SphereGeometry(39, 32, 16),
      new T.MeshBasicMaterial({
        map: sky,
        side: T.BackSide,
        fog: false,
        color: 0x8997aa,
        depthWrite: false,
      }),
    );
    skyPanel.receiveShadow = false;
    skyPanel.renderOrder = -2;
  }
  const rear = -venue.z - 5.8;
  for (const side of [-1, 1]) {
    const beam = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.FrontSide,
      uniforms: { tint: { value: new T.Color(side === 1 ? cool : warm) } },
      vertexShader:
        "varying vec2 coord; void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 coord; uniform vec3 tint; void main(){float b=sin(3.14159*coord.y);gl_FragColor=vec4(tint,b*b*(.016+.030*coord.y));}",
    });
    const a = new T.Vector3(side * 4.15, 4.35, rear),
      b = new T.Vector3(side * 1.4, -0.25, -venue.z + 1);
    const axis = a.clone().sub(b);
    const cone = arena.mesh(
      new T.CylinderGeometry(0.065, 1.26, axis.length(), 28, 1, true),
      beam,
    );
    cone.position.copy(a).add(b).multiplyScalar(0.5);
    cone.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      axis.normalize(),
    );
    cone.receiveShadow = false;
  }
}
const point = new T.Vector3(),
  dummy = new T.Object3D(),
  sweatColor = new T.Color(0x9daeb4),
  bloodColor = new T.Color(0x792329);
export class ImpactFX {
  constructor(scene) {
    const material = new T.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.03,
    });
    this.drops = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 0),
      material,
      10,
    );
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    scene.add(this.drops);
  }
  draw(m, actors, enabled, blood) {
    const hit = m.events.findLast((e) =>
      ["kick", "punch", "signature", "throw"].includes(e.type),
    );
    const actor = hit && actors[hit.target],
      age = hit ? (m.tick - hit.t) / 60 : 2;
    const active =
      enabled &&
      actor &&
      age >= 0 &&
      age < 0.25 &&
      hit.zone !== "leg" &&
      (hit.impulse ?? 0) >= 0.6;
    this.drops.visible = !!active;
    if (!active) {
      this.key = null;
      return;
    }
    const key = m.tick < hit.t ? null : hit.n + ":" + hit.t;
    if (this.key !== key || age < this.age) {
      const reaction = m.players[hit.target].reaction;
      const bone =
        reaction?.zone === "leg"
          ? reaction.side < 0
            ? "leftThigh"
            : "rightThigh"
          : reaction?.zone === "body"
            ? "chest"
            : "head";
      (actor.bones[bone] ?? actor.root).getWorldPosition(point);
      this.origin = point.clone();
      this.key = key;
    }
    this.age = age;
    const f = m.players[hit.slot],
      strength =
        hit.type === "signature" ? 1.45 : hit.type === "kick" ? 1.1 : 0.76;
    const marked = blood && hit.mark;
    this.drops.count = marked ? 8 : 4;
    this.drops.material.roughness = marked ? 0.4 : 0.21;
    for (let i = 0; i < this.drops.count; i++) {
      const a = f.angle + Math.sin(i * 13.71 + hit.n) * 0.8,
        v = (0.42 + ((i * 7) % 19) * 0.078) * strength;
      dummy.position.copy(this.origin);
      dummy.position.x += Math.sin(a) * v * age;
      dummy.position.z += Math.cos(a) * v * age;
      dummy.position.y +=
        (0.32 + ((i * 11) % 17) * 0.09) * age - 3.65 * age * age;
      const size = (0.003 + (i % 4) * 0.0019) * Math.max(0, 1 - age / 0.25);
      this.drops.setColorAt(i, marked && i % 3 === 0 ? bloodColor : sweatColor);
      dummy.rotation.set(0.3, a, i * 0.9 + age * 2);
      dummy.scale.set(size, size * 0.65, size * 2.1);
      dummy.updateMatrix();
      this.drops.setMatrixAt(i, dummy.matrix);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    this.drops.instanceColor.needsUpdate = true;
  }
}
export function crowdReaction(decoration, m, reduced) {
  if (!decoration?.fans) return;
  const debris = decoration.debris;
  if (debris) {
    debris.visible = !!m.table.broken;
    if (debris.visible) {
      const t = Math.min(
          1.2,
          Math.max(0, (m.tick - (m.table.brokeAt ?? m.tick - 72)) / 60),
        ),
        ground = decoration.table.position.y;
      for (let i = 0; i < debris.count; i++) {
        const angle = i * 2.399,
          v = 0.38 + (i % 5) * 0.16;
        dummy.position.set(
          m.table.x + Math.cos(angle) * t * v,
          ground +
            Math.max(0.05, 0.62 + (1.25 + 0.2 * (i % 3)) * t - 4 * t * t),
          m.table.z + Math.sin(angle) * t * v,
        );
        dummy.rotation.set(
          0.3 * Math.sin(t * 3 + i),
          angle + i * t,
          0.12 * Math.cos(t * 4 + i),
        );
        dummy.scale.set(0.23 + (i % 4) * 0.1, 0.04, 0.085 + (i % 2) * 0.13);
        dummy.updateMatrix();
        debris.setMatrixAt(i, dummy.matrix);
      }
      debris.instanceMatrix.needsUpdate = true;
    }
  }
  const impact = m.events.findLast((e) =>
    [
      "lift",
      "throw",
      "signature",
      "combo",
      "rope",
      "reversal",
      "break",
      "count",
      "cover",
      "charge",
      "buckles",
      "corner-hit",
      "pad-crash",
      "dive-hit",
      "team-finish",
      "near-fall",
      "gear-hit",
      "rope-save",
    ].includes(e.type),
  );
  const age = impact ? (m.tick - impact.t) / 60 : 20;
  const focus = impact && (m.players[impact.target] ?? m.players[impact.slot]);
  const buzz = crowdHeat(m.events, m.tick) / 100;
  decoration.fans.forEach(({ group, base, angle, idle, cheer }, i) => {
    const delayed =
      age -
      (focus ? Math.abs(group.position.x - focus.x) * 0.026 : 0) -
      (i % 3) * 0.035;
    const lift =
      delayed >= 0 && delayed < 2.3
        ? Math.sin(Math.PI * Math.min(1, delayed / 0.19) * 0.5) *
          Math.exp(-Math.max(0, delayed - 0.27) * 2.5)
        : 0;
    const glance =
      focus && age >= 0 && age < 3
        ? Math.max(
            -0.56,
            Math.min(
              0.56,
              Math.atan2(
                focus.x - group.position.x,
                Math.max(1, focus.z - group.position.z),
              ),
            ),
          )
        : 0;
    if (idle && cheer && idle !== cheer) {
      const weight = reduced ? 0 : Math.min(1, lift + buzz * 0.56);
      idle.setEffectiveWeight(1 - weight);
      cheer.setEffectiveWeight(weight);
    }
    const slow = m.tick * (0.014 + (i % 3) * 0.001) + i * 1.73;
    group.rotation.x = reduced
      ? 0
      : (0.017 + buzz * 0.048) * Math.sin(slow) +
        lift * (0.06 + (i % 4) * 0.043);
    group.rotation.y =
      angle +
      (reduced
        ? 0
        : 0.05 * Math.sin(slow * 0.6) +
          glance * Math.min(1, lift + buzz * 0.32));
    group.scale.y = 1 + (reduced ? 0 : lift * (i % 3) * 0.025);
    group.position.y = base;
  });
}
