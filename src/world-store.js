// src/world-store.js
// Persistence seam for the connected world, shaped on the storage
// patterns this worker already uses: Durable Object storage exposes
// get/put (and transactional SQL in FederationLadder); browser storage
// exposes the same pair through localStorage. world-system records are
// plain JSON, so one adapter serves both homes. No new storage service
// is provisioned by this module — choosing the world's server home
// (a DO namespace alongside the existing five, or client storage with
// the season record) is a named decision in
// docs/environment-connected-world.md.
import { createWorld, readWorld, serializeWorld } from "./world-system.js";

export const WORLD_KEY = "frwf2:world:v1";

// storage: any { get(key), put(key, value) } pair (sync or async).
export async function loadWorld(storage) {
  if (!storage?.get) return createWorld();
  const raw = await storage.get(WORLD_KEY);
  if (raw == null) return createWorld();
  try {
    return readWorld(typeof raw === "string" ? JSON.parse(raw) : raw);
  } catch {
    return createWorld();
  }
}

export async function saveWorld(storage, world) {
  if (!storage?.put) return false;
  await storage.put(WORLD_KEY, JSON.stringify(serializeWorld(world)));
  return true;
}

// In-memory storage with the DO/localStorage shape, for tests and for
// hosts that have not chosen a durable home yet.
export function memoryStorage() {
  const map = new Map();
  return {
    get: (key) => map.get(key) ?? null,
    put: (key, value) => { map.set(key, value); },
    _map: map,
  };
}
