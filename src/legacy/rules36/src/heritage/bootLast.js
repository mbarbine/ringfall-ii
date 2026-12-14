import { Box3, Matrix4, SkinnedMesh, Vector3 } from "three";
import { fighters } from "../league.js";
export function fitWrestlingBootLast(scene, fighterId) {
  scene.traverse((mesh) => {
    if (
      !(mesh instanceof SkinnedMesh) ||
      mesh.material instanceof Array ||
      mesh.material.name !== "skin-and-ring-gear"
    )
      return;
    const geometry = mesh.geometry,
      p = geometry.getAttribute("position");
    const joints = geometry.getAttribute("skinIndex"),
      weights = geometry.getAttribute("skinWeight"),
      uv = geometry.getAttribute("uv");
    if (!p || !joints || !weights || !uv) return;
    const point = new Vector3();
    let hasOvershoe = false;
    for (const side of ["leftFoot", "rightFoot"]) {
      const bone = mesh.skeleton.bones.findIndex((b) => b.name === side),
        inverse = mesh.skeleton.boneInverses[bone];
      const shape = {
        args: [
          0.105 * 0.72,
          0.105 * 0.5,
          0.14 * fighters[fighterId].physics.legLength * 1.25,
        ],
        position: [0, 0, 0.05],
      };
      if (!inverse || !shape) continue;
      const toFoot = new Matrix4().multiplyMatrices(inverse, mesh.bindMatrix),
        fromFoot = toFoot.clone().invert();
      const foot = new Box3(),
        overshoe = new Box3();
      const shell = [],
        anatomy = [];
      for (let i = 0; i < p.count; i++) {
        if (joints.getX(i) !== bone || weights.getX(i) < 0.9) continue;
        point.fromBufferAttribute(p, i).applyMatrix4(toFoot);
        if (uv.getX(i) === 0 && uv.getY(i) === 0 && weights.getX(i) > 0.999) {
          shell.push(i);
          overshoe.expandByPoint(point);
        } else {
          anatomy.push(i);
          foot.expandByPoint(point);
        }
      }
      if (!shell.length || foot.isEmpty()) continue;
      hasOvershoe = true;
      const oldSize = overshoe.getSize(new Vector3()),
        oldCenter = overshoe.getCenter(new Vector3());
      const halfWidth = Math.min(
        (foot.max.x - foot.min.x) * 0.5 + 0.006,
        shape.args[0] - 0.001,
      );
      const centerX = Math.max(
        shape.position[0] - shape.args[0] + halfWidth,
        Math.min(
          shape.position[0] + shape.args[0] - halfWidth,
          (foot.min.x + foot.max.x) * 0.5,
        ),
      );
      const heel = Math.max(
        foot.min.z - 0.004,
        shape.position[2] - shape.args[2] + 0.001,
      );
      const toe = Math.min(
        foot.max.z + 0.008,
        shape.position[2] + shape.args[2] - 0.001,
      );
      const sole = shape.position[1] - shape.args[1];
      for (const i of shell) {
        point.fromBufferAttribute(p, i).applyMatrix4(toFoot);
        const t = Math.max(
          0,
          Math.min(1, (point.z - overshoe.min.z) / oldSize.z),
        );
        const h = Math.max(
          0,
          Math.min(1, (point.y - overshoe.min.y) / oldSize.y),
        );
        const x = (point.x - oldCenter.x) / (oldSize.x * 0.5);
        const forefoot = Math.sin(Math.PI * Math.min(1, t / 0.9));
        const width = halfWidth * (0.74 + 0.26 * forefoot);
        const instep = Math.exp(-(((t - 0.32) / 0.23) ** 2));
        const upperHeight = 0.046 + 0.075 * instep + 0.024 * (1 - t);
        const soleThickness = 0.008;
        const height =
          h < 0.16
            ? (h / 0.16) * soleThickness
            : soleThickness +
              ((h - 0.16) / 0.84) * (upperHeight - soleThickness);
        point.set(centerX + x * width, sole + height, heel + t * (toe - heel));
        point.applyMatrix4(fromFoot);
        p.setXYZ(i, point.x, point.y, point.z);
      }
      for (const i of anatomy) {
        point.fromBufferAttribute(p, i).applyMatrix4(toFoot);
        if (point.y < sole + 0.006) point.y = sole + 0.006;
        point.x = Math.max(
          centerX - halfWidth + 0.002,
          Math.min(centerX + halfWidth - 0.002, point.x),
        );
        point.z = Math.max(heel + 0.002, Math.min(toe - 0.002, point.z));
        point.applyMatrix4(fromFoot);
        p.setXYZ(i, point.x, point.y, point.z);
      }
    }
    const index = geometry.index;
    if (index && hasOvershoe && !geometry.hasAttribute("_native_surface")) {
      const covered = (i) => {
        if (uv.getX(i) === 0 && uv.getY(i) === 0) return false;
        let influence = 0;
        for (let j = 0; j < 4; j++)
          if (
            mesh.skeleton.bones[joints.getComponent(i, j)]?.name.endsWith(
              "Foot",
            )
          )
            influence += weights.getComponent(i, j);
        return influence > 0.5;
      };
      const visible = [];
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i),
          b = index.getX(i + 1),
          c = index.getX(i + 2);
        if (!(covered(a) && covered(b) && covered(c))) visible.push(a, b, c);
      }
      geometry.setIndex(visible);
    }
    p.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  });
}
