// src/arena-runtime.js
// Published rules30–38 keep their complete rendering graphs, including rigs.
// Older rules retain the established compatibility branches in the live graph.
const historicalRevisions = new Set([30, 31, 32, 33, 34, 35, 36, 37, 38]);
export const arenaRevision = rules => historicalRevisions.has(rules) ? rules : "current";

export async function loadArena(rules) {
  return (await (rules === 30 ? import("./legacy/rules30/src/arena.js") :
    rules === 31 ? import("./legacy/rules31/src/arena.js") :
    rules === 32 ? import("./legacy/rules32/src/arena.js") :
    rules === 33 ? import("./legacy/rules33/src/arena.js") :
    rules === 34 ? import("./legacy/rules34/src/arena.js") :
    rules === 35 ? import("./legacy/rules35/src/arena.js") :
    rules === 36 ? import("./legacy/rules36/src/arena.js") :
    rules === 37 ? import("./legacy/rules37/src/arena.js") :
    rules === 38 ? import("./legacy/rules38/src/arena.js") :
    import("./arena.js"))).Arena;
}

// Actors and decoration borrow cached source assets. Release their owned
// resources first and remove them before walking arena-owned scene resources.
export function disposeArena(arena) {
  if (!arena || arena.disposed) return;
  arena.disposed = true;
  arena.tokens++;
  arena.observer.disconnect();
  arena.renderer.setAnimationLoop(null);
  for (const actor of arena.actors) {
    actor.root.removeFromParent();
    actor.release();
  }
  arena.actors = [];
  arena.decoration?.group.removeFromParent();
  arena.decoration?.release();
  arena.decoration = null;
  arena.venueProbe?.dispose();
  const resources = new Set(arena.textures.values());
  const texture = value => { if (value?.isTexture) resources.add(value); };
  arena.scene.traverse(object => {
    if (object.geometry) resources.add(object.geometry);
    if (object.isInstancedMesh) resources.add(object);
    if (object.shadow) resources.add(object.shadow);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) if (material) {
      resources.add(material);
      Object.values(material).forEach(texture);
      Object.values(material.uniforms ?? {}).forEach(uniform => texture(uniform.value));
    }
  });
  texture(arena.scene.background);
  texture(arena.scene.environment);
  texture(arena.impactFX?.light?.deflect);
  texture(arena.impactFX?.light?.strike);
  for (const resource of resources) resource.dispose();
  arena.textures.clear();
  arena.scene.clear();
  // The cinema pass owns render targets outside the arena scene graph.
  arena.expose?.dispose?.();
  arena.expose = null;
  arena.renderer.dispose();
}

// Serialize asynchronous imports so rapid replay/room changes cannot create
// two renderers on the same canvas or dispose a newer renderer from an old load.
export class ArenaRuntime {
  constructor(canvas, spectator = false, loader = loadArena) {
    this.canvas = canvas;
    this.spectator = spectator;
    this.loader = loader;
    this.pending = Promise.resolve();
    this.arena = null;
    this.revision = null;
  }
  get(rules) {
    const request = this.pending.catch(() => {}).then(async () => {
      const revision = arenaRevision(rules);
      if (this.arena && this.revision === revision) return this.arena;
      const Arena = await this.loader(rules);
      disposeArena(this.arena);
      this.arena = null;
      this.revision = null;
      const arena = new Arena(this.canvas, this.spectator);
      this.arena = arena;
      this.revision = revision;
      return arena;
    });
    this.pending = request;
    return request;
  }
}
