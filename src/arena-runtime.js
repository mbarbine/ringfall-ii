// src/arena-runtime.js
// Current rendering lifecycle; historical loaders live in the archive boundary.
import {archiveRendererRevision,archivedArenaLoader} from "./archive/renderers.js";
export const arenaRevision=rules=>archiveRendererRevision(rules)??"current";
export async function loadArena(rules){
 const load=archivedArenaLoader(rules)??(()=>import("./arena.js"));
 return (await load()).Arena;
}

// Keep the archived Auto detail branches while bypassing their adaptive
// budget guard. The frozen classes and their shared prototypes stay intact.
function preserveArchiveQuality(arena,quality) {
  const configure=arena.configure;
  arena.configure=function(requested,reduced) {
    this.requestedQuality=requested||"auto";
    return configure.call(this,this.requestedQuality==="auto"?"fixed-auto":this.requestedQuality,reduced);
  };
  // Constructor media remains live until a later explicit user configuration.
  const motion=arena.minimizeMotion;
  try { arena.configure(quality,motion?.matches); }
  finally { arena.minimizeMotion=motion; }
}

// Actors and decoration borrow cached source assets. Release their owned
// resources first and remove them before walking arena-owned scene resources.
export function disposeArena(arena,{retainRenderer=false}={}) {
  if (!arena || arena.disposed) return;
  arena.disposed = true;
  arena.tokens++;
  arena.observer.disconnect();
  // An external host can own the renderer across a comparison or recovery.
  // Its caller still has to remove the canvas and retire that renderer.
  if(!retainRenderer)arena.renderer.setAnimationLoop(null);
  arena.resetFrameMetrics?.();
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
  if(!retainRenderer)arena.renderer.dispose();
}

// Serialize asynchronous imports so rapid replay/room changes cannot create
// two renderers on the same canvas or dispose a newer renderer from an old load.
export class ArenaRuntime {
  constructor(canvas, spectator = false, loader = loadArena) {
    this.canvas = canvas;
    this.spectator = spectator;
    this.loader = loader;
    this.closed = false;
    this.pending = Promise.resolve();
    this.arena = null;
    this.revision = null;
  }
  // A discarded document can still have a dynamic renderer import in
  // flight. Retire its current graph once and never acquire another.
  close(release=disposeArena) {
    if(this.closed)return;
    this.closed=true;
    const owned=this.arena;
    this.arena=null;
    this.revision=null;
    if(owned)release(owned);
  }
  get(rules,quality) {
    const request = this.pending.catch(() => {}).then(async () => {
      if(this.closed)return null;
      const revision = arenaRevision(rules);
      if (this.arena && this.revision === revision) return this.arena;
      const Arena = await this.loader(rules);
      if(this.closed)return null;
      disposeArena(this.arena);
      this.arena = null;
      this.revision = null;
      const arena = new Arena(this.canvas, this.spectator,quality);
      try {
        if(revision!=="current")preserveArchiveQuality(arena,quality);
      } catch(error) {
        disposeArena(arena);
        throw error;
      }
      this.arena = arena;
      this.revision = revision;
      return arena;
    });
    this.pending = request;
    return request;
  }
}
