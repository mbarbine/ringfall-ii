import { Matrix4, SkinnedMesh, Vector3 } from "three";
import { appearanceBodyVolume } from "./bodyVolume.js";
import { fitArmSection } from "./armAnatomy.js";
export function fitBodyVolume(mesh, fighterId, role=null) {
  // Widen each weighted cross section around its own bone. Limb lengths
  // stay bound to the original rig, including the finger and boot contacts.
  function profile(name){
    const pair=appearanceBodyVolume(fighterId,name);
    if(!role)return pair;
    const amount=/UpperArm|Thigh/.test(name)?.099:name==="chest"?.076:
      /Forearm|Shin/.test(name)?.054:name==="abdomen"?.025:0;
    return [pair[0]*(1+amount),pair[1]*(1+.8*amount)];
  }
  const position = mesh.geometry.getAttribute("position");
  const indices = mesh.geometry.getAttribute("skinIndex");
  const weights = mesh.geometry.getAttribute("skinWeight");
  if (!position || !indices || !weights) return;
  const inverseMesh = new Matrix4().copy(mesh.matrixWorld).invert();
  const transforms = mesh.skeleton.bones.map((bone) => {
    const [width, depth] = profile(bone.name);
    const boneToMesh = new Matrix4().multiplyMatrices(
      inverseMesh,
      bone.matrixWorld,
    );
    return new Matrix4()
      .copy(boneToMesh)
      .multiply(new Matrix4().makeScale(width, 1, depth))
      .multiply(boneToMesh.clone().invert());
  });
  const armFrames = mesh.skeleton.bones.map((bone) => {
    if (!/UpperArm|Forearm/.test(bone.name)) return null;
    const nextName = bone.name.includes("UpperArm")
      ? bone.name.replace("UpperArm", "Forearm")
      : bone.name.replace("Forearm", "Hand");
    const next = mesh.skeleton.bones.find((entry) => entry.name === nextName);
    if (!next) return null;
    const frame = new Matrix4().multiplyMatrices(inverseMesh, bone.matrixWorld);
    const nextCenter = new Vector3()
      .setFromMatrixPosition(next.matrixWorld)
      .applyMatrix4(inverseMesh);
    const center = new Vector3().setFromMatrixPosition(frame);
    const length = center.distanceTo(nextCenter);
    if (length < 1e-6) return null;
    return {
      inverse: frame.clone().invert(),
      frame,
      length,
      volume: profile(bone.name),
      name: bone.name,
    };
  });
  const local = new Vector3();
  const source = new Vector3();
  const transformed = new Vector3();
  const sum = new Vector3();
  for (let vertex = 0; vertex < position.count; vertex++) {
    source.fromBufferAttribute(position, vertex);
    sum.set(0, 0, 0);
    let total = 0;
    for (let influence = 0; influence < 4; influence++) {
      const weight = weights.getComponent(vertex, influence);
      const transform = transforms[indices.getComponent(vertex, influence)];
      if (!transform || weight <= 0) continue;
      const arm = armFrames[indices.getComponent(vertex, influence)];
      if (arm) {
        local.copy(source).applyMatrix4(arm.inverse);
        fitArmSection(
          local,
          arm.name,
          arm.length,
          arm.volume[0],
          arm.volume[1],
        );
        transformed.copy(local).applyMatrix4(arm.frame);
      } else transformed.copy(source).applyMatrix4(transform);
      sum.addScaledVector(transformed, weight);
      total += weight;
    }
    if (total > 0) {
      sum.divideScalar(total);
      position.setXYZ(vertex, sum.x, sum.y, sum.z);
    }
  }
  position.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingBox();
  mesh.geometry.computeBoundingSphere();
}
