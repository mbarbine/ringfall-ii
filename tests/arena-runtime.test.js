// tests/arena-runtime.test.js
// Check graph selection and resource ownership without constructing WebGL.
import test from "node:test";
import assert from "node:assert/strict";
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,Scene,Texture} from "three";
import {ArenaRuntime,arenaRevision,loadArena,disposeArena} from "../src/arena-runtime.js";
import {Arena as CurrentArena} from "../src/arena.js";
import {Arena as Published30Arena} from "../src/legacy/rules30/src/arena.js";
import {Arena as Published31Arena} from "../src/legacy/rules31/src/arena.js";
import {Arena as Published32Arena} from "../src/legacy/rules32/src/arena.js";
import {Arena as Published33Arena} from "../src/legacy/rules33/src/arena.js";
import {Arena as Published34Arena} from "../src/legacy/rules34/src/arena.js";
import {Arena as Published35Arena} from "../src/legacy/rules35/src/arena.js";
import {Arena as Published36Arena} from "../src/legacy/rules36/src/arena.js";
import {Arena as Published37Arena} from "../src/legacy/rules37/src/arena.js";
import {Arena as Published38Arena} from "../src/legacy/rules38/src/arena.js";

function observeDisposal(resource) {
  let count=0;
  resource.addEventListener("dispose",()=>count++);
  return ()=>count;
}

function fakeArena(revision,events) {
  const cachedGeometry=new BoxGeometry(),cachedMap=new Texture();
  const cachedMaterial=new MeshBasicMaterial({map:cachedMap});
  const cachedDisposals=[cachedGeometry,cachedMap,cachedMaterial].map(observeDisposal);
  const root=new Group();root.add(new Mesh(cachedGeometry,cachedMaterial));
  const decor=new Group();decor.add(new Mesh(cachedGeometry,cachedMaterial));
  const scene=new Scene();scene.add(root,decor);
  const ownGeometry=new BoxGeometry(),ownMap=new Texture();
  const ownMaterial=new MeshBasicMaterial({map:ownMap});
  const ownedDisposals=[ownGeometry,ownMap,ownMaterial].map(observeDisposal);
  scene.add(new Mesh(ownGeometry,ownMaterial));
  return {
    revision,scene,tokens:8,
    configure(){},
    observer:{disconnect(){events.push([revision,"observer"]);}},
    actors:[{root,release(){events.push([revision,"actor"]);}}],
    decoration:{group:decor,release(){events.push([revision,"decoration"]);}},
    textures:new Map([["owned",ownMap]]),
    expose:{dispose(){events.push([revision,"cinema"]);}},
    renderer:{
      setAnimationLoop(loop){assert.equal(loop,null);events.push([revision,"loop"]);},
      dispose(){events.push([revision,"renderer"]);},
    },
    ownedDisposals,cachedDisposals,
  };
}

test("published30–38 choose their actual Arena classes while older/current rules keep their graph",async()=>{
  const historical=[Published30Arena,Published31Arena,Published32Arena,Published33Arena,
    Published34Arena,Published35Arena,Published36Arena,Published37Arena,Published38Arena];
  for(const [i,Arena] of historical.entries()) {
    assert.equal(await loadArena(30+i),Arena);
    assert.equal(arenaRevision(30+i),30+i);
  }
  assert.equal(await loadArena(29),CurrentArena);
  assert.equal(await loadArena(39),CurrentArena);
  assert.equal(arenaRevision(29),arenaRevision(39));
});

test("Arena disposal cancels late card ownership and releases only arena-owned resources",()=>{
  const events=[],arena=fakeArena(30,events);
  disposeArena(arena);
  assert.equal(arena.tokens,9,"pending setCard completions can only release their late result");
  assert.equal(arena.actors.length,0);
  assert.equal(arena.decoration,null);
  assert.equal(arena.scene.children.length,0);
  assert.equal(arena.textures.size,0);
  assert.deepEqual(arena.ownedDisposals.map(count=>count()),[1,1,1]);
  assert.deepEqual(arena.cachedDisposals.map(count=>count()),[0,0,0]);
  assert.equal(arena.expose,null);
  assert.deepEqual(events,[[30,"observer"],[30,"loop"],[30,"actor"],[30,"decoration"],[30,"cinema"],[30,"renderer"]]);
  disposeArena(arena);
  assert.equal(events.length,6,"replacement cleanup is idempotent");
});

test("concurrent public30–38/current/replay selections dispose the prior renderer before creating the next",async()=>{
  const events=[],canvas={},created=[];
  let active=0;
  const runtime=new ArenaRuntime(canvas,true,async rules=>class {
    constructor(actualCanvas,spectator) {
      assert.equal(actualCanvas,canvas);assert.equal(spectator,true);
      assert.equal(active,0,"only one renderer owns this canvas");
      active++;
      const arena=fakeArena(rules,events),dispose=arena.renderer.dispose;
      arena.renderer.dispose=()=>{dispose();active--;};
      Object.assign(this,arena);created.push(this);
    }
  });
  const revisions=[30,31,32,33,34,35,36,37,38,39,30];
  const selected=await Promise.all(revisions.map(rules=>runtime.get(rules)));
  assert.deepEqual(selected.map(arena=>arena.revision),revisions);
  assert.equal(created.length,revisions.length);
  assert.equal(active,1);
  assert.equal(await runtime.get(30),selected.at(-1));
  assert.equal(created.length,revisions.length,"same-graph cards reuse the existing renderer");
  disposeArena(runtime.arena);
  assert.equal(active,0);
});

test("a failed module load keeps the prior arena and does not poison later selection",async()=>{
  const events=[];
  let reject=false;
  const runtime=new ArenaRuntime({},false,async rules=>{
    if(reject){reject=false;throw Error("import failed");}
    return class {constructor(){Object.assign(this,fakeArena(rules,events));}};
  });
  const old=await runtime.get(30);
  reject=true;
  await assert.rejects(runtime.get(31),/import failed/);
  assert.equal(runtime.arena,old);
  assert.equal(old.disposed,undefined);
  const next=await runtime.get(31);
  assert.equal(old.disposed,true);
  assert.equal(next.revision,31);
  disposeArena(next);
});

test("final exit retires the active graph once and cancels in-flight and queued imports",async()=>{
  const events=[],seen=[],released=[];
  const entered=Promise.withResolvers(),finish=Promise.withResolvers();
  const runtime=new ArenaRuntime({},false,async rules=>{
    seen.push(rules);
    if(rules===38){entered.resolve();await finish.promise;}
    return class {constructor(){Object.assign(this,fakeArena(rules,events));}};
  });
  const arena=await runtime.get(39);
  const pending=runtime.get(38),queued=runtime.get(37);
  await entered.promise;
  const release=owned=>{released.push(owned);disposeArena(owned);};
  runtime.close(release);
  runtime.close(release);
  assert.deepEqual(released,[arena]);
  assert.equal(arena.disposed,true);
  assert.equal(runtime.arena,null);
  finish.resolve();
  assert.deepEqual(await Promise.all([pending,queued,runtime.get(39)]),[null,null,null]);
  assert.deepEqual(seen,[39,38]);
  assert.equal(runtime.revision,null);
});
