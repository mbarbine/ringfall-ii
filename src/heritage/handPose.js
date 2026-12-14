import { Bone, Quaternion, Vector3 } from "three";
export function bindFingerPoses(scene) {
  const fingers = [];
  scene.traverse((node) => {
    if (
      !(node instanceof Bone) ||
      !/Thumb|Index|Middle|Ring|Little/.test(node.name)
    )
      return;
    const side = node.name.startsWith("left") ? "left" : "right";
    const hand = scene.getObjectByName(`${side}Hand`);
    if (!hand) throw new Error(`Missing ${side} hand`);
    const orientation = node.getWorldQuaternion(new Quaternion());
    const index = scene.getObjectByName(`${side}Index1`);
    const middle = scene.getObjectByName(`${side}Middle1`);
    const little = scene.getObjectByName(`${side}Little1`);
    if (!index || !middle || !little)
      throw new Error(`Missing ${side} finger landmarks`);
    const indexPoint = index.getWorldPosition(new Vector3());
    const middlePoint = middle.getWorldPosition(new Vector3());
    const across = indexPoint
      .clone()
      .sub(little.getWorldPosition(new Vector3()));
    const down = middlePoint.clone().sub(hand.getWorldPosition(new Vector3()));
    const palm = across
      .cross(down)
      .normalize()
      .multiplyScalar(side === "left" ? 1 : -1);
    const link = Number(node.name.slice(-1)) - 1;
    const origin = node.getWorldPosition(new Vector3());
    const next = scene.getObjectByName(`${node.name.slice(0, -1)}${link + 2}`);
    const direction = next
      ? next.getWorldPosition(new Vector3()).sub(origin)
      : origin
          .clone()
          .sub(node.parent?.getWorldPosition(new Vector3()) ?? origin);
    if (direction.lengthSq() < 1e-10) return;
    direction.normalize();
    let closedAngle =
      (node.name.includes("Thumb")
        ? [0.65, 0.8, 0.5][link]
        : [1.1, 1.4, 0.85][link]) ?? 0.45;
    let target = palm;
    if (node.name.includes("Thumb") && link === 0) {
      target = indexPoint
        .clone()
        .lerp(middlePoint, 0.6)
        .addScaledVector(palm, 0.025)
        .sub(node.getWorldPosition(new Vector3()))
        .normalize();
      closedAngle = Math.min(1.5, direction.angleTo(target));
    }
    const curlAxis = direction
      .cross(target)
      .normalize()
      .applyQuaternion(orientation.invert());
    const thumb = node.name.includes("Thumb");
    const fistAngle = thumb
      ? closedAngle
      : ([1.4, 1.55, 1][link] ?? closedAngle);
    fingers.push({
      bone: node,
      side: side === "left" ? -1 : 1,
      reach: node.name.includes("Index") ? 1 : node.name.includes("Middle") ? .86 : thumb ? .5 : .66,
      rest: node.quaternion.clone(),
      curlAxis,
      closedAngle,
      fistAngle,
      thumb,
      link,
    });
  });
  return fingers;
}
export function applyFingerCurl(fingers, amount, scratch, phrase=null) {
  const strength = Math.max(0, Math.min(1, amount));
  for (let i = 0; i < fingers.length; i++) {
    const finger = fingers[i];
    if (!finger) continue;
    const open=phrase && finger.side===phrase.side ? phrase.check*finger.reach : 0;
    const grip=strength*(1-.82*open);
    scratch.setFromAxisAngle(
      finger.curlAxis,
      fingerFlexion(finger, open ? actionFingerCurl(finger,grip) : grip, grip),
    );
    finger.bone.quaternion.copy(finger.rest).multiply(scratch);
  }
}
export function fingerFlexion(finger, amount, closure) {
  const fist = Math.max(0, Math.min(1, (closure - 0.9) / 0.1));
  return (
    (finger.closedAngle + (finger.fistAngle - finger.closedAngle) * fist) *
    amount
  );
}
export function actionFingerCurl(finger, closure) {
  const strength = Math.max(0, Math.min(1, closure));
  const wrap = Math.max(0, 1 - Math.abs(strength - 0.6) / 0.3);
  const offset = finger.thumb
    ? finger.link === 0
      ? 0.1
      : -0.08
    : finger.link === 0
      ? -0.08
      : finger.link === 1
        ? 0.17
        : 0.08;
  return Math.max(0, Math.min(1, strength + wrap * offset));
}
