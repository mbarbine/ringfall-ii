import { balance } from "./league.js";
import { Box3, Float32BufferAttribute, Matrix4, Vector2, Vector3 } from "three";

const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const sleeve = /UpperArm|Forearm/;
const fingers = /Hand|Thumb|Index|Middle|Ring|Little/;
const endSegment = { UpperArm: "Forearm", Forearm: "Hand", Thigh: "Shin" };

export function exertion(f) {
  const cap =
    balance.stamina.baseCap +
    (f.stats?.stamina ?? 50) * balance.stamina.statScale;
  return clamp(
    0.07 +
      0.34 * clamp(1 - f.stamina / cap) +
      0.28 * clamp((f.distance ?? 0) / 75) +
      0.3 * clamp((100 - f.hp) / 60),
  );
}

// Shape the existing skinned surface in bind space. Joint centers and the source face stay put.
export function bindAthlete(mesh, physics, build) {
  if (mesh.material.name !== "skin-and-ring-gear") return null;
  const g = mesh.geometry,
    positions = g.getAttribute("position"),
    joints = g.getAttribute("skinIndex"),
    weights = g.getAttribute("skinWeight");
  if (!joints || !weights) return null;
  const bones = mesh.skeleton.bones;
  const toMesh = new Matrix4().copy(mesh.matrixWorld).invert();
  const center = (b) => b.getWorldPosition(new Vector3()).applyMatrix4(toMesh);
  const frames = bones.map((b) => {
    const part = b.name.match(/^(left|right)(UpperArm|Forearm|Thigh)$/);
    if (!part) return null;
    const end = bones.find(
      (other) => other.name === part[1] + endSegment[part[2]],
    );
    if (!end) return null;
    const origin = center(b),
      axis = center(end).sub(origin),
      length = axis.length();
    return length > 0.001
      ? { origin, axis: axis.normalize(), length, part: part[2] }
      : null;
  });
  const head = new Box3(),
    point = new Vector3(),
    radial = new Vector3(),
    offset = new Vector3();
  const skin = new Float32Array(positions.count * 3);
  const flex = new Float32Array(positions.count * 3);
  const shape = clamp(
    0.55 +
      (physics.muscleStrength - 0.75) * 1.5 +
      (build === "powerhouse" ? 0.24 : build === "flyer" ? -0.14 : 0),
    0.35,
    1.15,
  );
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);
    offset.set(0, 0, 0);
    for (let j = 0; j < 4; j++) {
      const w = weights.getComponent(i, j);
      if (w <= 0) continue;
      const index = joints.getComponent(i, j),
        name = bones[index].name;
      if (name === "head") {
        skin[i * 3] += w;
        if (w > 0.65) head.expandByPoint(point);
      } else if (fingers.test(name)) skin[i * 3] += w * 0.92;
      else if (sleeve.test(name) || name === "chest" || name === "abdomen")
        skin[i * 3 + 1] += w;
      const frame = frames[index];
      if (!frame) continue;
      radial.subVectors(point, frame.origin);
      const along = radial.dot(frame.axis),
        t = clamp(along / frame.length);
      const belly = Math.sin(Math.PI * t) ** 2;
      radial.addScaledVector(frame.axis, -along);
      offset.addScaledVector(
        radial,
        w * belly * shape * (frame.part === "UpperArm" ? 0.17 : 0.095),
      );
    }
    if (offset.lengthSq() > 0)
      positions.setXYZ(
        i,
        point.x + offset.x,
        point.y + offset.y,
        point.z + offset.z,
      );
    flex.set([offset.x * 0.5, offset.y * 0.5, offset.z * 0.5], i * 3);
  }
  // Cheek coordinates are normalized separately on every original head, including shorter rigs.
  const size = head.getSize(new Vector3()),
    mid = head.getCenter(new Vector3());
  for (let i = 0; i < positions.count && size.x > 0 && size.y > 0; i++) {
    if (!skin[i * 3]) continue;
    point.fromBufferAttribute(positions, i);
    const x = (point.x - mid.x) / size.x,
      y = (point.y - head.min.y) / size.y,
      z = (point.z - head.min.z) / size.z;
    const cheek = clamp(
      1 - ((Math.abs(x) - 0.35) / 0.19) ** 2 - ((y - 0.47) / 0.17) ** 2,
    );
    skin[i * 3 + 2] = Math.sign(x) * cheek * clamp((z - 0.4) * 4) * skin[i * 3];
  }
  positions.needsUpdate = true;
  g.setAttribute("athleteSurface", new Float32BufferAttribute(skin, 3));
  const canFlex = !g.morphAttributes.position?.length;
  if (canFlex) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [new Float32BufferAttribute(flex, 3)];
    mesh.updateMorphTargets();
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  const wet = { value: 0 },
    wear = { value: new Vector2() };
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.frWet = wet;
    shader.uniforms.frWear = wear;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 athleteSurface; varying vec3 frMask; varying vec3 frLocal;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nfrMask=athleteSurface; frLocal=position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float frWet; uniform vec2 frWear; varying vec3 frMask; varying vec3 frLocal;",
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        vec3 atlas=diffuseColor.rgb;
        float warm=smoothstep(.04,.22,(atlas.r-atlas.b)/max(.045,atlas.r)) *
          smoothstep(.025,.13,(atlas.r-atlas.g)/max(.045,atlas.r));
        float skin=clamp(frMask.x+frMask.y*warm,0.,1.);
        vec3 cell=floor(frLocal*195.);
        float grain=fract(dot(fract(cell*.1031),fract(cell.yzx*.0973)+19.19));
        float detail=1.-smoothstep(.55,1.8,length(fwidth(frLocal))*195.);
        float bead=smoothstep(.82,.97,grain)*detail;
        float cut=smoothstep(.46,.86,frMask.z<0.?frWear.x:frWear.y);
        float stain=smoothstep(.23,.84,abs(frMask.z)+(grain-.5)*detail*.13)*cut;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.16,.15),stain*.79);
      `,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,clamp(.69-frWet*(.24+.19*bead),.28,.72),skin);
      `,
      );
  };
  mesh.material.customProgramCacheKey = () => "frwf-athlete-1";
  return { mesh, canFlex, wet, wear };
}
export function updateAthlete(surface, f, tension, blood) {
  if (!surface) return;
  surface.wet.value = exertion(f);
  surface.wear.value.set(
    blood ? (f.wear?.[0] ?? 0) : 0,
    blood ? (f.wear?.[1] ?? 0) : 0,
  );
  if (surface.canFlex) surface.mesh.morphTargetInfluences[0] = clamp(tension);
}
