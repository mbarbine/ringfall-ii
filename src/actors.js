// Drive the original skinned meshes from match state, including the receiver of each throw.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import art from "./data/visuals.json" with { type: "json" };
import { bindContacts, plantFeet, throwPose } from "./contact.js";
import { throwFamily } from "./simulation.js";
import { fighters, moves } from "./league.js";
import { bindFingerPoses, applyFingerCurl } from "./heritage/handPose.js";
import { fitBodyVolume } from "./heritage/fitBodyVolume.js";
import { fitWrestlingBootLast } from "./heritage/bootLast.js";
import { attachWrestlingBootUppers } from "./heritage/bootUpper.js";
const sources = new Map(),
  textures = new Map(),
  loader = new GLTFLoader(),
  images = new T.TextureLoader();
function cached(map, key, load) {
  if (!map.has(key))
    map.set(
      key,
      load(key).catch((error) => {
        map.delete(key);
        throw error;
      }),
    );
  return map.get(key);
}
const tex = (url) =>
  cached(textures, url, async (url) => {
    const t = await images.loadAsync(url);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
const v = new T.Vector3(),
  w = new T.Vector3(),
  q = new T.Quaternion(),
  r = new T.Quaternion(),
  delta = new T.Quaternion();
export async function loadActor(id) {
  const spec = art.fighters[id],
    f = fighters[id];
  const [gltf, skin, hair] = await Promise.all([
    cached(sources, spec.model, (url) => loader.loadAsync(url)),
    tex(spec.skin),
    tex(spec.hair),
  ]);
  const root = new T.Group(),
    pivot = new T.Group(),
    body = clone(gltf.scene),
    bones = {};
  root.add(pivot);
  pivot.add(body);
  body.traverse((o) => {
    if (o.isSkinnedMesh) {
      o.material = o.material.clone();
      o.material.map = o.material.name === "hair" ? hair : skin;
      o.material.roughness = 0.77;
      o.material.metalness = 0;
      o.material.color.set(o.material.name === "hair" ? 0x8b786c : 0xffffff);
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
    if (o.isBone) bones[o.name] = o;
  });
  body.updateMatrixWorld(true);
  const owned = [];
  body.traverse((o) => {
    if (o.isSkinnedMesh) {
      o.geometry = o.geometry.clone();
      owned.push(o.geometry);
      fitBodyVolume(o, id);
    }
  });
  fitWrestlingBootLast(body, id);
  const removeBoots = attachWrestlingBootUppers(body, id);
  const fingers = bindFingerPoses(body);
  const box = new T.Box3().setFromObject(body, true),
    scale = f.physics.standingHeightM / (box.max.y - box.min.y);
  body.scale.multiplyScalar(scale);
  body.position.y = -box.min.y * scale;
  // The source rigs use independent world-space bodies. Parent a cloned rig at
  // runtime while retaining bind transforms so limbs carry the hands and feet.
  body.updateMatrixWorld(true);
  const parent = (a, b) => {
    if (bones[a] && bones[b]) bones[a].attach(bones[b]);
  };
  parent("pelvis", "abdomen");
  parent("abdomen", "chest");
  parent("chest", "head");
  for (const side of ["left", "right"]) {
    parent("chest", side + "UpperArm");
    parent(side + "UpperArm", side + "Forearm");
    parent(side + "Forearm", side + "Hand");
    parent("pelvis", side + "Thigh");
    parent(side + "Thigh", side + "Shin");
    parent(side + "Shin", side + "Foot");
  }
  const rest = new Map(
    Object.values(bones).map((b) => [b, b.quaternion.clone()]),
  );
  const limb = [];
  for (const side of ["left", "right"]) {
    for (const [parent, child] of [
      ["Thigh", "Shin"],
      ["Shin", "Foot"],
      ["UpperArm", "Forearm"],
      ["Forearm", "Hand"],
    ]) {
      const bone = bones[side + parent],
        end = bones[side + child];
      if (bone && end)
        limb.push({
          side,
          parent,
          bone,
          dir: end.position.clone().normalize().applyQuaternion(rest.get(bone)),
        });
    }
  }
  return {
    root,
    pivot,
    bones,
    rest,
    limb,
    body,
    id,
    fingers,
    contacts: bindContacts(bones),
    travel: new T.Vector3(),
    release() {
      removeBoots();
      owned.forEach((g) => g.dispose());
      body.traverse((o) => {
        if (o.isSkinnedMesh) o.material.dispose();
      });
    },
  };
}
function aim(actor, j, x, y, z) {
  const b = j.bone;
  v.set(x, y, z).normalize().applyQuaternion(actor.pivot.getWorldQuaternion(q));
  v.applyQuaternion(b.parent.getWorldQuaternion(r).invert());
  b.quaternion
    .copy(delta.setFromUnitVectors(j.dir, v))
    .multiply(actor.rest.get(b));
  b.updateWorldMatrix(false, false);
}
export function pose(a, f, tick, partner) {
  const t = tick / 60,
    u = f.duration ? Math.min(1, f.age / f.duration) : 0;
  const arc = Math.sin(Math.PI * u),
    moving = f.speed > 0.1 && f.mode === "ready";
  const move = moves[f.action],
    kick = move?.animationKey === "kick" || move?.category === "aerial";
  const throwing = f.mode === "throw",
    held = ["grip", "held", "throw"].includes(f.mode);
  const attack = f.mode === "attack",
    phase = move && attack ? f.age / 60 : 0;
  const wind = move?.anticipationDuration ?? 0.2,
    active = move?.activeDuration ?? 0.25,
    rec = move?.recoveryDuration ?? 0.24;
  const swing = !attack
    ? 0
    : phase < wind
      ? -0.32 * Math.sin(((phase / wind) * Math.PI) / 2)
      : phase < wind + active
        ? Math.sin((Math.min(1, ((phase - wind) / active) * 2.7) * Math.PI) / 2)
        : Math.max(0, 1 - (phase - wind - active) / rec);
  const stride = moving ? Math.sin(f.distance * 5) : 0;
  const carried =
    f.mode === "thrown" && throwFamily(f.action) === "lift"
      ? Math.sin(Math.PI * u) ** 0.7
      : 0;
  const flat = ["down", "covered", "out"].includes(f.mode);
  const standUp =
    f.mode === "down" ? Math.min(1, (f.duration - f.age) / 20) : 1;
  const down = flat
    ? (f.landed || f.mode !== "down" ? 1 : Math.min(1, (f.age + 2) / 12)) *
      standUp
    : 0;
  const pivot = a.pivot;
  a.root.position.set(f.x, f.outside ? -0.67 : 0, f.z);
  a.root.rotation.y = f.angle;
  pivot.rotation.set(0, 0, 0);
  pivot.position.set(0, 0, 0);
  if (flat) {
    pivot.rotation.x = -1.49 * down;
    const bounce =
      f.mode === "down" && f.landed && f.age < 19
        ? Math.sin((Math.PI * f.age) / 19) * Math.exp(-f.age / 8)
        : 0;
    pivot.position.y = 0.16 * down + 0.14 * bounce;
    pivot.rotation.z = 0.09 * bounce;
  } else if (f.mode === "thrown" || throwing) {
    throwPose(pivot, throwFamily(f.action), u, !throwing);
  } else if (f.mode === "cover") {
    pivot.rotation.x = 1.43;
    pivot.position.set(0, 0.21, 0);
  } else if (f.mode === "perched") {
    pivot.position.y = 1.12;
    pivot.rotation.x = 0.1;
  } else if (f.action === "aerial_kick" && attack) {
    const fly = Math.min(1, phase / (wind + active));
    pivot.position.y = 1.12 * (1 - fly) + 0.9 * Math.sin(Math.PI * fly);
    pivot.rotation.x = fly < 1 ? 0.65 * Math.sin(Math.PI * fly) : 0;
  } else if (f.mode === "jump") {
    pivot.position.y = 0.72 * arc;
  } else if (f.mode === "dodge") {
    pivot.rotation.x = -0.34 * arc;
    pivot.position.y = -0.1 * arc;
  } else {
    pivot.position.y =
      (moving ? 0.028 * Math.abs(stride) : 0.012 * Math.sin(t * 3)) - 0.075;
    pivot.rotation.z = f.mode === "stun" ? 0.16 * Math.cos(u * Math.PI) : 0;
  }
  if (partner && (f.mode === "grip" || f.mode === "held")) {
    const separation = Math.hypot(partner.x - f.x, partner.z - f.z);
    const gather = Math.min(1, (f.age + 1) / 7);
    pivot.position.z += Math.max(0, separation - 0.52) * 0.5 * gather;
    pivot.position.y -= gather * 0.055;
    pivot.rotation.x = gather * 0.14;
  }
  a.kickingSide = kick ? (f.chain % 2 ? 1 : -1) : 0;
  const chest = a.bones.chest;
  if (chest) {
    chest.quaternion.copy(a.rest.get(chest));
    chest.rotateY(
      attack ? (f.chain % 2 ? 1 : -1) * swing * 0.36 : stride * 0.09,
    );
    chest.rotateX(held ? 0.11 : 0);
  }
  applyFingerCurl(a.fingers, held ? 0.65 : flat ? 0.14 : 1, q);
  a.root.updateMatrixWorld(true);
  for (const j of a.limb) {
    const s = j.side === "left" ? -1 : 1,
      lead = (f.chain % 2 ? 1 : -1) === s,
      beat = stride * s;
    let x, y, z;
    if (j.parent === "UpperArm") {
      x = s * 0.25;
      y = -0.94;
      z = 0.27;
      if (flat) {
        x = s * 0.64;
        z = 0.05;
      } else if (f.guard) {
        x = s * 0.25;
        y = -0.28;
        z = 0.82;
      } else if (held) {
        x = s * 0.19;
        y = throwing ? 0.4 * arc : -0.28;
        z = 1;
      } else if (f.mode === "taunt") {
        x = s * 0.65;
        y = arc;
        z = 0.15;
      } else if (attack && !kick && lead) {
        y = -0.62 + 0.83 * swing;
        z = 0.38 + 1.7 * swing;
        x = s * (0.25 - 0.16 * swing);
      } else if (moving) {
        z += beat * 0.35;
      }
    } else if (j.parent === "Forearm") {
      x = -s * 0.21;
      y = 0.65;
      z = 0.72;
      if (flat) {
        x = s * 0.34;
        y = -0.9;
        z = 0.02;
      } else if (f.guard) {
        x = -s * 0.45;
        y = 1;
        z = 0.2;
      } else if (held) {
        x = -s * 0.4;
        y = 0.15 + arc * 0.38;
        z = 0.75;
      } else if (f.mode === "taunt") {
        x = s * 0.2;
        y = 1;
        z = 0.04;
      } else if (attack && !kick && lead) {
        x = -s * 0.15;
        y = 0.65 - 0.59 * swing;
        z = 0.6 + 1.6 * swing;
      }
    } else if (j.parent === "Thigh") {
      x = s * 0.13;
      y = -1;
      z = flat ? 0.04 : 0.12 + 0.58 * beat;
      if (attack && kick && lead) {
        z += swing * 2.4;
        y += swing * 0.98;
      }
      if (carried) {
        x += s * 0.42 * carried;
        z += 1.3 * carried;
        y += 0.95 * carried;
      }
      if (held || f.guard) {
        z += 0.16;
      }
    } else {
      x = s * 0.03;
      y = -1;
      z = flat ? 0.01 : -0.14 - 0.55 * Math.max(0, -beat) - 0.38 * carried;
      if (attack && kick && lead) {
        z += 1.65 * swing;
        y += swing * 1.05;
      }
    }
    aim(a, j, x, y, z);
  }
  plantFeet(a, f, tick);
}
