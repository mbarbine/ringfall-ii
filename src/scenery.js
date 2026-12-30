// src/scenery.js
// Stage the preserved show equipment and audience at the scale of each venue.
import {stageClimbs} from "./climb-fixtures.js";
import {buildGallery} from "./gallery.js";
import { createOfficial } from "./official.js";
import { splitTop, tableSize } from "./table.js";
import { giveSign, equipStands, uniform } from "./stands.js";
import { setPieces } from "./environment.js";
import { stageEquipment } from "./environment-render.js";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {assetScheduler} from "./asset-scheduler.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
const loader = new GLTFLoader(),
  sources = new Map();
const assets = {
  stand: "/venue/completion/bleachers-5a4abcfb63d3.glb",
  speaker: "/venue/completion/speakers-818f1c6cb2ee.glb",
  lamp: "/venue/completion/workLight-02ef3acf8ab4.glb",
  wall: "/venue/completion/brickWall-279e6b8a92e9.glb",
  table: "/venue/completion/table-1d9a25f276bf.glb",
};
function get(url) {
  if (!sources.has(url))
    sources.set(
      url,
      assetScheduler.run(()=>loader.loadAsync(url),url.startsWith("/characters/")?2:1).catch((e) => {
        sources.delete(url);
        throw e;
      }),
    );
  return sources.get(url);
}
function fit(object, extent, axis = "y") {
  const box = new T.Box3().setFromObject(object, true),
    size = box.getSize(new T.Vector3()),
    center = box.getCenter(new T.Vector3());
  const k = extent / (size[axis] || 1);
  object.scale.multiplyScalar(k);
  object.position.set(-center.x * k, -box.min.y * k, -center.z * k);
  const g = new T.Group();
  g.add(object);
  return g;
}
function movingPerson(source, skeletons) {
  const person = clone(source);
  person.traverse(node => {
    if (node.isSkinnedMesh) skeletons.add(node.skeleton);
  });
  return person;
}

// Retain the authored local transform. Three still propagates parent
// motion, including table placement, through the ordinary world matrix.
export function fixedPlacement(node){
  if(node.matrixAutoUpdate){
    node.updateMatrix();
    node.matrixAutoUpdate=false;
  }
  return node;
}
export async function stageVenue(id, v, native=false) {
  const group = fixedPlacement(new T.Group()),
    mixers = [],
    fans = [],
    skeletons = new Set();
  let released = false;
  const [audience,feature,ref,oak,stand, speaker, lamp, wall, table, venueProp, ...crowd] =
    await Promise.all([get("/characters/crowd.611818cc7545.glb"),
      id==="backstage"?get("/venue/completion/backstage-locker.fbcd81bc00ed.glb"):
        id==="underground"?get("/venue/completion/gate-9b2daa4a13ac.glb"):null,
      createOfficial(), id==="yard"?get("/kit/oak-tree-a.glb"):null, ...[
        ...Object.values(assets),
        v.ring
          ? "/kit/ring-entry-steps.glb"
          : id === "yard"
            ? "/kit/event-canopy.glb"
            : assets.wall,
        ...[id === "yard" ? 3 : 0, 1, id === "dome" ? 2 : 5].map(
          (i) =>
            (i < 3 ? "/venue/audience/" : "/kit/") +
            "animated-crowd-" +
            i +
            ".glb",
        ),
      ].map(get)]);
  const place = (g, x, y, z, angle = 0) => {
    g.position.set(x, y, z);
    g.rotation.y = angle;
    group.add(g);
    return g;
  };
  const backdrop = (...args) => {
    const model=place(...args);
    model.userData.sightline=true;
    model.traverse(fixedPlacement);
  };
  const rear = -v.z - (v.ring?6.75:4.5);
  const climbs=stageClimbs(id,v,group,oak?fit(oak.scene.clone(),5.65):null);
  const start=group.children.length;
  const gallery=buildGallery(group,audience.scene,v,id,native);
  // The risers are fixed and the crowd moves through instance attributes.
  for(const part of group.children.slice(start))fixedPlacement(part);
  if(id==="backstage")for(let j=-3;j<=3;j++)
    backdrop(fit(feature.scene.clone(),2.08),-v.x-.64,-.04,j*1.015,Math.PI/2);
  if(id==="underground")for(const side of [-1,1])
    backdrop(fit(feature.scene.clone(),4.86,"x"),side*(v.x+.53),-.06,-1.27,-side*Math.PI/2);
  const fixtures = {},
    placements = setPieces(id);
  for (const side of [-1, 1]) {
    const suffix = side === -1 ? "Left" : "Right",
      sp = placements.find((p) => p.kind === "speaker" + suffix),
      lp = placements.find((p) => p.kind === "lamp" + suffix);
    fixtures[sp.kind] = place(
      fit(speaker.scene.clone(), 1.65),
      sp.x,
      v.ring ? -0.67 : 0,
      sp.z,
      side * -0.3,
    );
    fixtures[lp.kind] = place(
      fit(lamp.scene.clone(), 2.5),
      lp.x,
      v.ring ? -0.67 : 0,
      lp.z,
      side * -0.5,
    );
    if (id !== "yard")
      for (const offset of [1.58, 4.75])
        backdrop(
          fit(stand.scene.clone(), 3.1, "x"),
          side * offset,
          -0.68,
          rear + 0.65,
        );
  }
  if (id === "backstage" || id === "underground")
    for (let i = -1; i <= 1; i++)
      backdrop(fit(wall.scene.clone(), 6.4, "x"), i * 6.25, -0.68, rear - 1);
  if (v.ring)
    fixtures.steps = place(
      fit(venueProp.scene.clone(), 0.68),
      -v.x - 0.56,
      -0.68,
      v.z - 1.15,
      Math.PI / 2,
    );
  if (id === "yard")
    backdrop(fit(venueProp.scene.clone(), 4.3, "x"), -4.1, -0.68, rear - 0.7);
  const tableMesh = place(
    fit(table.scene.clone(), tableSize.width, "x"),
    v.ring ? v.x + 1.4 : 0,
    v.ring ? -0.67 : 0,
    v.ring ? 0 : -3.6,
  );
  for (let i = 0; i < 18; i++) {
    // Retain the animated sign bearers and drinkers in the front row.
    if(i%2 && ![1,9,17].includes(i))continue;
    const item = crowd[i % crowd.length],
      person = movingPerson(item.scene, skeletons),
      row = i % 2;
    const g = fit(person, 1.38 + ((i * 7) % 5) * 0.085);
    place(
      g,
      (Math.floor(i / 2) - 4) * 1.39 + 0.22 * row,
      -0.47 + row * 0.39,
      rear + 1.16 - row * 0.7,
      ((i % 5) - 2) * 0.14,
    );
    // The archived skinned clips hide the sign and drink by scaling
    // their mounts. Avoid rendering detached props in the idle loop.
    const fan = { group: g, base: g.position.y, angle: g.rotation.y };
    fans.push(fan);
    const signIndex=[1,4,9,12,17].indexOf(i);
    const raise=item.animations.find(c=>c.name==="sign-raise");
    if (signIndex>=0 && raise && (fan.sign=giveSign(person,signIndex))) {
      fan.signMixer=new T.AnimationMixer(person);
      fan.signAction=fan.signMixer.clipAction(raise).play();
    } else if (item.animations.length) {
      const mount=person.getObjectByName("held-sign");
      if(mount)mount.visible=false;
      const mixer = new T.AnimationMixer(person);
      fan.idle = mixer
        .clipAction(
          item.animations.find((c) => c.name === "drink-sip") ??
            item.animations[0],
        )
        .play();
      fan.cheer = mixer.clipAction(
        item.animations.find(
          (c) => c.name === "cheer",
        ) ?? item.animations[0],
      );
      fan.cheer.play().setEffectiveWeight(0);
      mixers.push(mixer);
    }
  }
  group.add(ref.referee);
  const stands=equipStands(group,fans);
  let guest;
  if(v.ring) {
    const person=movingPerson(crowd[0].scene,skeletons),body=fit(person,1.72);
    body.visible=false;
    group.add(body);
    const fan=person.getObjectByName("crowdHuman");
    const arms=["left","right"].map((part,i)=>{
      const bone=person.getObjectByName(part+"Shoulder");
      return {bone,base:bone.quaternion.clone(),side:i*2-1};
    });
    guest={body,fan,stride:uniform(fan),arms,release(){fan.material.dispose();}};
  }
  const debris = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ color: 0x98673c, roughness: 0.86 }),
    12,
  );
  debris.visible = false;
  debris.frustumCulled = false;
  group.add(debris);
  const equipment = await stageEquipment(get, fit, group, v.ring, fixtures);
  // Equipment moves and breaks at its root. The fitted model beneath
  // that root is rigid, even while carried or settling against the floor.
  for(const model of Object.values(equipment.models))
    for(const child of model.children)child.traverse(fixedPlacement);
  return { group, mixers, fans, gallery, climbs, table: tableMesh, fold:splitTop(tableMesh,group), debris, equipment,ref,stands,guest,
    release() {
      if(released)return;
      released=true;
      for(const mixer of [...mixers,...fans.map(f=>f.signMixer).filter(Boolean)])
        mixer.uncacheRoot(mixer.getRoot());
      // Crowd clones borrow source meshes and maps, but own the bone
      // textures allocated when those independent poses are rendered.
      for(const skeleton of skeletons)skeleton.dispose();
      climbs.dispose();gallery.release();equipment.dispose();ref.release();stands.release();guest?.release();
      debris.geometry.dispose();debris.material.dispose();debris.dispose();
    }
  };
}

// Borrow immutable source geometry. Moving people get independent skeletons.
export async function stageFairground(stops) {
  const group = new T.Group(),
    mixers = [],
    hosts = [],
    skeletons = new Set();
  let closed = false;
  const props = {
    yard: [
      ["event-canopy", 4.8, 0, 0, -2.8],
      ["timber-fence-2m", 2.4, -2.65, 0, -1.35],
    ],
    backstage: [
      ["equipment-case", 1.15, 2.0, 0, -1.3],
      ["corrugated-steel-roof-panel", 6.3, 0, 3.45, -2.6],
    ],
    turkey_dome: [
      ["hay-bale", 1.25, -2.1, 0, -1.25],
      ["hay-bale", 1.14, -2, 0.67, -1.3],
    ],
    dome: [["event-string-lights", 5.8, 0, 3.65, -1.07]],
    underground: [
      ["steel-barricade", 2, -1.95, 0, -0.67],
      ["equipment-case", 0.9, 2.15, 0, -1.05],
    ],
    cup: [
      ["equipment-case", 1.35, 0, 0, -1.64],
      ["event-string-lights", 4.6, 0, 2.6, -1.66],
    ],
  };
  const paths = [
    ...new Set(
      Object.values(props)
        .flat()
        .map(([name]) => name),
    ),
  ];
  const [loaded, people, oak] = await Promise.all([
    Promise.all(paths.map((name) => get("/kit/" + name + ".glb"))),
    Promise.all(
      [0, 1, 2].map((n) => get("/venue/audience/animated-crowd-" + n + ".glb")),
    ),
    get("/kit/oak-tree-a.glb"),
  ]);
  const objects = new Map(paths.map((name, i) => [name, loaded[i]]));
  const tree = fit(oak.scene.clone(), 6.4);
  tree.updateMatrixWorld(true);
  const frontage = new Map();
  const stands = [],
    place = new T.Object3D(),
    matrix = new T.Matrix4();
  tree.traverse((part) => {
    if (!part.isMesh) return;
    const grove = new T.InstancedMesh(part.geometry, part.material, 18);
    for (let i = 0; i < grove.count; i++) {
      const phase = (i * Math.PI * 2) / grove.count + Math.sin(i * 9.6) * 0.055;
      const r = 21 + 2.7 * Math.cos(i * 7.2);
      place.position.set(Math.cos(phase) * r, -0.18, Math.sin(phase) * r);
      place.rotation.set(0, i * 1.73, 0);
      place.scale.setScalar(0.73 + 0.31 * (1 + Math.sin(i * 1.89)));
      place.updateMatrix();
      grove.setMatrixAt(
        i,
        matrix.multiplyMatrices(place.matrix, part.matrixWorld),
      );
    }
    grove.computeBoundingSphere();
    group.add(grove);
    stands.push(grove);
  });
  for (const [i, stop] of stops.entries()) {
    const entrance = new T.Group();
    frontage.set(stop.id, entrance);
    group.add(entrance);
    for (const [name, width, x, y, z] of props[stop.id]) {
      const model = fit(objects.get(name).scene.clone(), width, "x");
      model.position.set(stop.x + x, y, stop.z + z);
      entrance.add(model);
    }
    const source = people[i % people.length],
      person = movingPerson(source.scene, skeletons);
    const host = fit(person, 1.57 + (i % 3) * 0.08);
    host.position.set(stop.x + (i % 2 ? -1.55 : 1.55), 0, stop.z - 0.53);
    entrance.add(host);
    hosts.push(host);
    const mixer = new T.AnimationMixer(person);
    const clip =
      source.animations.find(
        (a) => a.name === (i % 2 ? "drink-sip" : "cheer"),
      ) ?? source.animations[0];
    if (clip) {
      mixer.clipAction(clip).play();
      mixer.setTime(i * 1.67);
    }
    mixers.push(mixer);
  }
  return {
    group,
    frontage,
    update(f, dt, reduced) {
      for (const [i, host] of hosts.entries()) {
        const dx = f.x - host.position.x,
          dz = f.z - host.position.z;
        const nearby = dx * dx + dz * dz < 49;
        const look = nearby ? Math.atan2(dx, dz) : i % 2 ? 0.18 : -0.18;
        host.rotation.y +=
          Math.atan2(
            Math.sin(look - host.rotation.y),
            Math.cos(look - host.rotation.y),
          ) * 0.06;
        if (nearby && !reduced) mixers[i]?.update(dt);
      }
    },
    close() {
      if(closed)return;
      closed=true;
      for (const m of mixers) m.uncacheRoot(m.getRoot());
      for (const skeleton of skeletons) skeleton.dispose();
      for (const grove of stands) grove.dispose();
      group.removeFromParent();
    },
  };
}

// Share immutable source assets and fitted origins with the GPU qualification arena.
export {get as loadVenueAsset,fit as fitVenueAsset};
