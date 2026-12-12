import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
  MeshStandardMaterial,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import { fighters } from "../league.js";
export function attachWrestlingBootUppers(scene, fighterId) {
  let source;
  scene.traverse((node) => {
    if (
      node instanceof SkinnedMesh &&
      !Array.isArray(node.material) &&
      node.material.name === "skin-and-ring-gear"
    )
      source = node;
  });
  if (!source) return () => {};
  const body = source;
  const positions = [],
    indices = [],
    joints = [],
    weights = [],
    colors = [];
  const fighter = fighters[fighterId],
    inverseMesh = new Matrix4().copy(body.matrixWorld).invert();
  const leather = new Color("#17191e"),
    trim = new Color(fighter.palette.primary),
    stitching = new Color("#b8aaa0");
  const rings = 21,
    sides = 32;
  for (const side of ["left", "right"]) {
    const shinIndex = body.skeleton.bones.findIndex(
        (b) => b.name === `${side}Shin`,
      ),
      footIndex = body.skeleton.bones.findIndex(
        (b) => b.name === `${side}Foot`,
      );
    const shin = body.skeleton.bones[shinIndex],
      foot = body.skeleton.bones[footIndex];
    if (!shin || !foot) continue;
    // The original shin transform still marks mid-calf at this point.
    // Fit the shaft up to the pad, then roll the cuff back into the leg.
    const bottom = new Vector3(0, -0.004, -0.014)
      .applyMatrix4(foot.matrixWorld).applyMatrix4(inverseMesh);
    const top = new Vector3().setFromMatrixPosition(shin.matrixWorld).applyMatrix4(inverseMesh);
    const length = bottom.distanceTo(top);
    top.lerp(bottom, -0.61);
    const width = Math.min(1.13, Math.max(0.88, length / 0.25));
    const start = positions.length / 3;
    for (let ring = 0; ring <= rings; ring++) {
      const t = ring <= 17 ? (ring / 17) * 0.92 : 0.92 + (ring - 17) * 0.02,
        blend = Math.min(1, Math.max(0, (t - 0.025) / 0.22));
      const smooth = blend * blend * (3 - 2 * blend);
      const center = bottom.clone().lerp(top, t);
      const calf = Math.exp(-(((t - 0.79) / 0.31) ** 2));
      const radius = width * (0.068 + 0.011 * t + 0.024 * calf - (ring === rings ? 0.031 : 0));
      for (let face = 0; face <= sides; face++) {
        const angle = (face / sides) * Math.PI * 2;
        const seam = Math.abs(Math.sin(angle)) < 0.08 && Math.cos(angle) > 0;
        positions.push(
          center.x + Math.sin(angle) * radius,
          center.y,
          center.z + Math.cos(angle) * radius * 0.94,
        );
        joints.push(shinIndex, footIndex, 0, 0);
        weights.push(smooth, 1 - smooth, 0, 0);
        const color = ring === 18 ? trim : seam && ring < 17 ? stitching : leather;
        colors.push(color.r, color.g, color.b);
        if (ring < rings && face < sides) {
          const a = start + ring * (sides + 1) + face,
            b = a + sides + 1;
          indices.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(joints, 4));
  geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
  });
  const mesh = new SkinnedMesh(geometry, material);
  mesh.name = "articulated-wrestling-boot-uppers";
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.position.copy(body.position);
  mesh.quaternion.copy(body.quaternion);
  mesh.scale.copy(body.scale);
  body.parent?.add(mesh);
  mesh.bind(body.skeleton, body.bindMatrix);
  return () => {
    mesh.removeFromParent();
    geometry.dispose();
    material.dispose();
  };
}
