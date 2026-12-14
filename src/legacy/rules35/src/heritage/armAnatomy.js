export function armMuscleEnvelope(bone, y, length) {
  if (!/UpperArm|Forearm/.test(bone) || !Number.isFinite(length) || length <= 0)
    return 1;
  const t = Math.max(0, Math.min(1, y / length + 0.5));
  const belly = Math.sin(Math.PI * t) ** 2;
  return Math.min(1, belly * (bone.includes("Forearm") ? 0.6 + 0.8 * t : 1));
}
function bellyAt(t, center, radius) {
  const u = (t - center) / radius;
  const base = Math.max(0, 1 - u * u);
  return base * base;
}
export function fitArmSection(point, bone, length, width, depth) {
  if (length <= 0) return;
  const t = point.y / length + 0.5;
  if (t <= 0 || t >= 1) return;
  const envelope = armMuscleEnvelope(bone, point.y, length);
  if (bone.includes("Forearm")) {
    const proximal = bellyAt(t, 0.65, 0.35);
    point.x *= 1 + (width - 1) * (0.7 * envelope + 0.45 * proximal);
    point.z *= 1 + (depth - 1) * (0.82 * envelope + 0.45 * proximal);
  } else {
    const shoulder = bellyAt(t, 0.78, 0.22);
    const front = Math.max(0, Math.min(1, 0.5 + point.z / (length * 0.3)));
    const biceps = bellyAt(t, 0.46, 0.46),
      triceps = bellyAt(t, 0.59, 0.41);
    point.x *= 1 + (width - 1) * (0.7 * envelope + 0.42 * shoulder);
    point.z *=
      1 +
      (depth - 1) *
        (0.32 * envelope + 0.85 * (front * biceps + (1 - front) * triceps));
  }
}
