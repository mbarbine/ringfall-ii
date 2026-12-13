import * as T from "three";
import { clearDebris } from "./canvas-marks.js";
import { contactZone } from "./impact.js";
import { playStands,showVisitor } from "./stands.js";
import { ContactLight } from "./contact-light.js";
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
    // The two ends of the cloud photograph differ. Mirror the wrap at
    // the side camera seam so a lift never reveals a vertical cut.
    sky.wrapS = T.MirroredRepeatWrapping;
    sky.repeat.x = 2;
    sky.needsUpdate = true;
    const skyPanel = arena.mesh(
      new T.SphereGeometry(39, 32, 16),
      new T.MeshBasicMaterial({
        map: sky,
        side: T.BackSide,
        fog: false,
        color: 0xb7c6dc,
        toneMapped: false,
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
const point = new T.Vector3(), contactPoint = new T.Vector3(), dummy = new T.Object3D();
const sweatColor = new T.Color(0xd5edf7), bloodColor = new T.Color(0x992525);
const blockColor = new T.Color(0x97d7df), dustColor = new T.Color(0xc6b5a6);
export class ImpactFX {
  constructor(scene) {
    const material = new T.MeshStandardMaterial({color:0xffffff,roughness:.19,metalness:.08});
    this.drops = new T.InstancedMesh(new T.IcosahedronGeometry(1,0),material,36);
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    this.light = new ContactLight(scene);
    this.origin = new T.Vector3();
    scene.add(this.drops);
  }
  draw(m,actors,enabled,blood) {
    const hit = m.events.findLast(e=>e.outcome==="block" ||
      ["kick","punch","signature","throw","dive-hit","corner-hit","gear-hit"].includes(e.type));
    const victim = hit && actors[hit.defender??hit.target];
    const age = hit ? (m.tick-hit.t)/60 : 1;
    const guard = hit?.outcome==="block";
    const mat = !!hit && (hit.type==="throw" || hit.type==="dive-hit" ||
      (hit.type==="signature" && hit.rear!=null));
    const life = guard ? .165 : mat ? .36 : .29;
    this.drops.visible = !!(enabled && victim && age>=0 && age<life);
    if (!this.drops.visible) {
      this.light.sprite.visible=false;
      this.key=null;
      return;
    }
    const source = actors[hit.attacker??hit.slot];
    const axis = hit.axis ?? m.players[hit.attacker??hit.slot].angle;
    const key = hit.n+":"+hit.t;
    if (key!==this.key || age<this.age) {
      const inside = hit.move==="tie_knee" || hit.move==="short_hook";
      const side = inside || hit.mat ? hit.side : source?.strikeSide;
      const limb = source?.contacts[side>0?1:0];
      const shield = (side>0 ? "left" : "right") +
        (contactZone(hit.move)==="leg" ? "Shin" : "Hand");
      const bone = mat ? "pelvis" : guard ? shield :
        hit.zone==="leg"?(hit.legSide>0?"rightShin":"leftShin"):hit.zone==="body"?"chest":"head";
      (victim.bones[bone]??victim.root).getWorldPosition(point);
      if (mat) point.y = victim.root.position.y+.055;
      else {
        // Start the spray at the surface between the two posed rigs.
        const tip = /knee|wizard/.test(hit.move) ? limb?.leg?.lower :
          hit.move==="spear" ? limb?.arm?.upper :
          hit.move==="headbutt"?source?.bones.head:
          (source?.kickingSide ? limb?.leg : limb?.arm)?.tip;
        if (hit.move==='tie_knee' && tip) tip.getWorldPosition(point);
        else if (tip && tip.getWorldPosition(contactPoint).distanceTo(point)<.42)
          point.lerp(contactPoint,.62);
        else {
          point.x-=Math.sin(axis)*.11;
          point.z-=Math.cos(axis)*.11;
        }
      }
      this.origin.copy(point);
      this.key=key;
    }
    this.age=age;
    this.light.draw(this.origin,hit,age,!mat);
    const strength = Math.min(1.42,.64+.61*(hit.impulse??1));
    const marked = blood && hit.mark;
    this.drops.count = mat ? 26 : guard ? 7 : Math.round((marked?24:14)*strength);
    for(let i=0;i<this.drops.count;i++){
      const seed = i*13.71+hit.n;
      const a = axis+(mat?i*2.4:Math.sin(seed)*1.32);
      const v = (.68+((i*7)%19)*.095)*strength;
      const t = age+.012;
      dummy.position.copy(this.origin);
      dummy.position.x += Math.sin(a)*v*t;
      dummy.position.z += Math.cos(a)*v*t;
      dummy.position.y += (mat?.55+.42*Math.sin(seed):.44+((i*11)%17)*.116)*t - 4.9*t*t;
      const size = (marked?1.12:1)*(.0085+(i%4)*.0028)*(1-age/life);
      this.drops.setColorAt(i,mat?dustColor:guard?blockColor:marked&&i%3!==0?bloodColor:sweatColor);
      dummy.rotation.set(.32,a,i*.9+age*2);
      dummy.scale.set(size,size*.72,size*(1.18+1.14*(1-age/life)));
      dummy.updateMatrix();
      this.drops.setMatrixAt(i,dummy.matrix);
    }
    this.drops.instanceMatrix.needsUpdate=true;
    this.drops.instanceColor.needsUpdate=true;
  }
}
export function crowdReaction(decoration, m, reduced, actors=[]) {
  if (!decoration?.fans) return;
  const debris = decoration.debris;
  if (debris) {
    debris.visible = !!m.table.broken;
    const age = Math.min(1.2, Math.max(0, (m.tick - (m.table.brokeAt ?? m.tick - 72)) / 60));
    decoration.fold?.(debris.visible && m.version>=12,age);
    if (debris.visible) {
      const t = age,
        ground = decoration.table.position.y;
      for (let i = 0; i < debris.count; i++) {
        const angle = i * 2.399,
          v = m.version>=12 ? .48 + (i%5)*.245 : 0.38 + (i % 5) * 0.16;
        dummy.position.set(
          m.table.x + Math.cos(angle) * t * v,
          ground +
            Math.max(0.05, 0.62 + (1.25 + 0.2 * (i % 3)) * t - 4 * t * t),
          m.table.z + Math.sin(angle) * t * v,
        );
        clearDebris(dummy.position,actors,m.players,.64);
        dummy.rotation.set(
          0.3 * Math.sin(t * 3 + i),
          angle + i * t,
          0.12 * Math.cos(t * 4 + i),
        );
        if(m.version>=12)dummy.scale.set(.085+(i%4)*.056,.022,.024+(i%2)*.035);
        else dummy.scale.set(0.23 + (i % 4) * 0.1, 0.04, 0.085 + (i % 2) * 0.13);
        dummy.updateMatrix();
        debris.setMatrixAt(i, dummy.matrix);
      }
      debris.instanceMatrix.needsUpdate = true;
    }
  }
  const impact = m.events.findLast((e) =>
    [
      "punch","kick","fan-in","fan-out","fan-ko","fan-aid",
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
  playStands(decoration,m,buzz,reduced);
  showVisitor(decoration,m,reduced);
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
      const weight = reduced ? 0 : Math.min(1, lift*(.57+.13*(i%5)) + buzz * (.26+.16*(i%4)));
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
