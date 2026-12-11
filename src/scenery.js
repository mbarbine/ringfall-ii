// Stage the preserved show equipment and audience at the scale of each venue.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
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
      loader.loadAsync(url).catch((e) => {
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
export async function stageVenue(id, v) {
  const group = new T.Group(),
    mixers = [],
    fans = [];
  const [stand, speaker, lamp, wall, table, venueProp, ...crowd] =
    await Promise.all(
      [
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
      ].map(get),
    );
  const place = (g, x, y, z, angle = 0) => {
    g.position.set(x, y, z);
    g.rotation.y = angle;
    group.add(g);
    return g;
  };
  const rear = -v.z - 4.5;
  for (const side of [-1, 1]) {
    place(
      fit(speaker.scene.clone(), 1.65),
      side * (v.x + 0.85),
      -0.6,
      -v.z - 1.3,
      side * -0.3,
    );
    place(
      fit(lamp.scene.clone(), 2.5),
      side * (v.x + 1.5),
      -0.6,
      -v.z - 0.3,
      side * -0.5,
    );
    if (id !== "yard")
      for (const offset of [1.58, 4.75])
        place(
          fit(stand.scene.clone(), 3.1, "x"),
          side * offset,
          -0.68,
          rear + 0.65,
        );
  }
  if (id === "backstage" || id === "underground")
    for (let i = -1; i <= 1; i++)
      place(fit(wall.scene.clone(), 6.4, "x"), i * 6.25, -0.68, rear - 1);
  if (v.ring)
    place(
      fit(venueProp.scene.clone(), 0.68),
      -v.x - 0.56,
      -0.68,
      v.z - 1.15,
      Math.PI / 2,
    );
  if (id === "yard")
    place(fit(venueProp.scene.clone(), 4.3, "x"), -4.1, -0.68, rear - 0.7);
  const tableMesh = place(
    fit(table.scene.clone(), 1.6, "x"),
    v.ring ? v.x + 1.4 : 0,
    v.ring ? -0.67 : 0,
    v.ring ? 0 : -3.6,
  );
  for (let i = 0; i < 18; i++) {
    const item = crowd[i % crowd.length],
      person = clone(item.scene),
      row = i % 2;
    const g = fit(person, 1.38 + ((i * 7) % 5) * 0.085);
    place(
      g,
      (Math.floor(i / 2) - 4) * 1.39 + 0.22 * row,
      -0.47 + row * 0.39,
      rear + 1.16 - row * 0.7,
      ((i % 5) - 2) * 0.14,
    );
    const fan = { group: g, base: g.position.y, angle: g.rotation.y };
    fans.push(fan);
    if (i % 4 === 0 && item.animations.length) {
      const mixer = new T.AnimationMixer(person);
      fan.idle = mixer
        .clipAction(
          item.animations.find((c) => c.name === "drink-sip") ??
            item.animations[0],
        )
        .play();
      fan.cheer = mixer.clipAction(
        item.animations.find(
          (c) => c.name === (i % 8 ? "sign-raise" : "cheer"),
        ) ?? item.animations[0],
      );
      fan.cheer.play().setEffectiveWeight(0);
      mixer.setTime(i * 0.41);
      mixers.push(mixer);
    }
  }
  const debris = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ color: 0x98673c, roughness: 0.86 }),
    12,
  );
  debris.visible = false;
  debris.frustumCulled = false;
  group.add(debris);
  return { group, mixers, fans, table: tableMesh, debris };
}
