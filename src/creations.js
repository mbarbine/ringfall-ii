import { fighters } from "./league.js";
export const builds = {
  technician: { power: 0, speed: -4, stamina: 0, technique: 4 },
  powerhouse: { power: 8, speed: -6, stamina: -2, technique: 0 },
  flyer: { power: -6, speed: 8, stamina: 0, technique: -2 },
  ironman: { power: -4, speed: -2, stamina: 8, technique: -2 },
};
export function design(input) {
  if (!input || typeof input.name !== "string") return null;
  const name = input.name.trim().replace(/\s+/g, " ");
  if (
    !/^[\p{L}\p{N}][\p{L}\p{N} .'’()-]{1,29}$/u.test(name) ||
    ![input.base,input.motion,input.build,input.color,input.trim].every(value=>typeof value==="string") ||
    !Object.hasOwn(fighters, input.base) ||
    !Object.hasOwn(fighters, input.motion) ||
    !Object.hasOwn(builds, input.build) ||
    !/^#[a-f\d]{6}$/i.test(input.color) ||
    !/^#[a-f\d]{6}$/i.test(input.trim)
  )
    return null;
  return {
    name,
    base: input.base,
    motion: input.motion,
    build: input.build,
    color: input.color.toLowerCase(),
    trim: input.trim.toLowerCase(),
  };
}
export const displayName = (f) => f.design?.name ?? fighters[f.id].name;
export function attributes(id, creation) {
  const base = fighters[id].stats;
  if (!creation) return base;
  const delta = builds[creation.build];
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => [
      key,
      Math.max(1, Math.min(100, value + (delta[key] ?? 0))),
    ]),
  );
}
