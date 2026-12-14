// tests/presentation-lifecycle.test.js
// Exercise resource ownership without a WebGL context or a smaller quality preset.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Group,PerspectiveCamera,Scene,Texture,TextureLoader,Vector2} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {cinemaLens} from "../src/cinema.js";
import {stageVenue,stageFairground} from "../src/scenery.js";
import {openGround} from "../src/showground.js";
import {venues} from "../src/league.js";
import art from "../src/data/visuals.json" with {type:"json"};

function observe(resource){
  let count=0;
  resource.addEventListener("dispose",()=>count++);
  return ()=>count;
}

function actorResources(root){
  const geometry=new Set(),materials=new Set(),skeletons=new Set();
  root.traverse(node=>{
    if(node.geometry)geometry.add(node.geometry);
    if(node.material)for(const material of [].concat(node.material))materials.add(material);
    if(node.skeleton)skeletons.add(node.skeleton);
  });
  return {geometry,materials,skeletons};
}

test("repeated actor replacement releases cloned bones and fitted resources without retiring shared assets",async()=>{
  const bytes=await readFile(new URL("../public"+art.fighters.chad.model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  const skin=new Texture(),hair=new Texture(),cached=actorResources(scene);
  for(const skeleton of cached.skeletons)skeleton.computeBoneTexture();
  const shared=[skin,hair,...cached.geometry,...cached.materials,
    ...[...cached.skeletons].map(s=>s.boneTexture)];
  const sharedCounts=shared.map(observe);
  try{
    for(let card=0;card<4;card++){
      const actors=[buildActor("chad",scene,{skin,hair}),buildActor("chad",scene,{skin,hair})];
      const owners=actors.map(actor=>{
        const resources=actorResources(actor.root);
        for(const skeleton of resources.skeletons){
          assert.ok(!cached.skeletons.has(skeleton),"source skeleton is never owned by a fitted actor");
          skeleton.computeBoneTexture();
        }
        const own=[...resources.geometry,...resources.materials,
          ...[...resources.skeletons].map(s=>s.boneTexture)];
        return {...resources,counts:own.map(observe)};
      });
      for(const skeleton of owners[0].skeletons)
        assert.ok(!owners[1].skeletons.has(skeleton),"the next card owns separate bone textures");
      actors[0].release();actors[0].release();
      assert.ok(owners[0].counts.every(count=>count()===1),"every fitted resource is released exactly once");
      assert.ok(owners[1].counts.every(count=>count()===0),"releasing an old card leaves the next card intact");
      assert.ok([...owners[0].skeletons].every(s=>s.boneTexture===null),"bone texture ownership ends with the actor");
      actors[1].release();actors[1].release();
      assert.ok(owners[1].counts.every(count=>count()===1));
      assert.ok(sharedCounts.every(count=>count()===0),"cached geometry, materials and kit textures survive replacement");
    }
  }finally{
    for(const skeleton of cached.skeletons)skeleton.dispose();
    for(const resource of [skin,hair,...cached.geometry,...cached.materials])resource.dispose();
  }
});

function filmRenderer(){
  const size=new Vector2(1280,720),targets=new Map(),passes=[];
  const outer={name:"parent framebuffer"};
  let current=outer;
  const renderer={
    extensions:{has:()=>true},
    getContext:()=>({RENDERBUFFER:36161,RGBA16F:34842,SAMPLES:32937,
      getInternalformatParameter:()=>new Int32Array([4,2,1])}),
    shadowMap:{enabled:true},
    getDrawingBufferSize:out=>out.copy(size),
    getRenderTarget:()=>current,
    setRenderTarget(target){
      current=target;
      if(target?.isWebGLRenderTarget && !targets.has(target))targets.set(target,observe(target));
    },
    render(scene,camera){passes.push({scene,camera});}
  };
  const bones=Object.fromEntries(["head","pelvis","leftFoot","rightFoot"].map(name=>{
    const bone=new Group();bone.position.z=-3;return [name,bone];
  }));
  const arena={scene:new Scene(),camera:new PerspectiveCamera(34,16/9,.05,100),
    actors:[{bones}],quality:"cinema",spectator:false,touchDisplay:{matches:false}};
  return {renderer,arena,size,targets,passes,outer};
}

test("cinema reuses its target across shots and releases its private framebuffer and quad once",()=>{
  const {renderer,arena,size,targets,passes,outer}=filmRenderer();
  const expose=cinemaLens(renderer);
  expose(arena,true);
  const quad=passes.at(-1).scene.children[0];
  const counts=[quad.geometry,quad.material].map(observe);
  const [first]=targets.keys();
  for(let scene=0;scene<9;scene++)expose(arena,true);
  assert.equal(targets.size,1,"same-size shots reuse the HDR target");
  assert.equal(renderer.getRenderTarget(),outer,"the pass restores its caller's framebuffer");
  assert.equal(first.samples,4,"lifecycle repair does not lower sample quality");
  size.set(1600,900);expose(arena,true);
  assert.equal(targets.get(first)(),1,"resize retires the preceding target");
  assert.equal(targets.size,2);
  expose.dispose();expose.dispose();
  assert.ok([...targets.values()].every(count=>count()===1));
  assert.deepEqual(counts.map(count=>count()),[1,1]);
  assert.equal(quad.material.uniforms.colour.value,null);
  assert.equal(quad.material.uniforms.depth.value,null);
  const draws=passes.length;
  expose(arena,true);
  assert.equal(passes.length,draws,"late frames cannot recreate resources after teardown");
});

test("disabling and restoring cinema retires only its own target",()=>{
  const {renderer,arena,targets,outer}=filmRenderer(),expose=cinemaLens(renderer);
  expose(arena,true);
  const [first]=targets.keys();
  arena.quality="performance";expose(arena,true);
  assert.equal(targets.get(first)(),1);
  assert.equal(renderer.getRenderTarget(),outer);
  arena.quality="cinema";expose(arena,true);
  assert.equal(targets.size,2);
  expose.dispose();
  assert.ok([...targets.values()].every(count=>count()===1));
});

test("returning to the desk drops the HDR buffer and permits a new match",()=>{
  const {renderer,arena,targets,passes}=filmRenderer(),expose=cinemaLens(renderer);
  expose(arena,true);
  const quad=passes.at(-1).scene.children[0];
  const [first]=targets.keys();
  expose.releaseTarget();expose.releaseTarget();
  assert.equal(targets.get(first)(),1);
  assert.equal(quad.material.uniforms.colour.value,null);
  assert.equal(quad.material.uniforms.depth.value,null);
  expose(arena,false);
  assert.equal(targets.size,2);
  assert.equal(passes.at(-1).scene.children[0],quad);
  expose.dispose();
  assert.ok([...targets.values()].every(count=>count()===1));
});

function drawingCanvas(){
  const canvas={width:1,height:1};
  const gradient=()=>({addColorStop(){}}),noop=()=>{};
  const context=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient,
    measureText:()=>({width:100})},{get:(target,key)=>target[key]??noop});
  canvas.getContext=()=>context;
  return canvas;
}

test("venue and fairground replacements release cloned crowd skeletons while retaining shared source assets",async t=>{
  // Load the actual GLB geometry and rigs locally. Rasterization is irrelevant
  // to ownership, so texture decoding and canvas drawing need no browser.
  const originalDocument=globalThis.document;
  globalThis.document={createElement:()=>drawingCanvas()};
  const sourceLoads=new Map(),borrowedTextures=new Set();
  const texture=()=>{const value=new Texture();borrowedTextures.add(value);return value;};
  t.mock.method(TextureLoader.prototype,"loadAsync",async()=>texture());
  t.mock.method(GLTFLoader.prototype,"loadAsync",url=>{
    if(!sourceLoads.has(url))sourceLoads.set(url,(async()=>{
      const bytes=await readFile(new URL("../public"+url,import.meta.url));
      const loader=new GLTFLoader().register(()=>({name:"lifecycle-textures",loadTexture:async()=>texture()}));
      return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
    })());
    return sourceLoads.get(url);
  });
  const live=[];
  try{
    const venue={visible:true},arena={venue,async setCard(){}};
    assert.equal(await openGround(arena,"chad",null,{},()=>false),null);
    assert.equal(arena.venue,venue);
    assert.equal(venue.visible,true);
    arena.setCard=async()=>{throw Error("cancelled card")};
    await assert.rejects(openGround(arena,"chad"),/cancelled card/);
    assert.equal(arena.venue,venue);
    const stops=[{id:"yard",x:0,z:0},{id:"dome",x:20,z:0},{id:"underground",x:40,z:0}];
    const first=await stageVenue("dome",venues.dome);
    const next=await stageVenue("dome",venues.dome);
    const grounds=[await stageFairground(stops),await stageFairground(stops)];
    live.push(first,next,...grounds);
    const shared=new Set(borrowedTextures),sourceSkeletons=new Set();
    for(const loaded of await Promise.all(sourceLoads.values())){
      const resources=actorResources(loaded.scene);
      for(const resource of [...resources.geometry,...resources.materials])shared.add(resource);
      for(const skeleton of resources.skeletons){
        sourceSkeletons.add(skeleton);skeleton.computeBoneTexture();shared.add(skeleton.boneTexture);
      }
    }
    const sharedCounts=[...shared].map(observe);
    const owners=live.map(stage=>{
      const skeletons=actorResources(stage.group).skeletons;
      assert.ok(skeletons.size>=3,"exercise real independently animated people");
      for(const skeleton of skeletons){
        assert.ok(!sourceSkeletons.has(skeleton));
        skeleton.computeBoneTexture();
      }
      return {skeletons,counts:[...skeletons].map(s=>observe(s.boneTexture))};
    });
    for(const [i,stage] of live.entries()){
      const release=stage.release?()=>stage.release():()=>stage.close();
      release();release();
      assert.ok(owners[i].counts.every(count=>count()===1),"every cloned crowd bone texture is released exactly once");
      assert.ok([...owners[i].skeletons].every(s=>s.boneTexture===null));
      for(const later of owners.slice(i+1))assert.ok(later.counts.every(count=>count()===0),
        "releasing a previous stage leaves its replacements intact");
      assert.ok(sharedCounts.every(count=>count()===0),"shared crowd/venue geometry, maps and materials survive teardown");
    }
  }finally{
    for(const stage of live)stage.release?stage.release():stage.close();
    if(originalDocument===undefined)delete globalThis.document;
    else globalThis.document=originalDocument;
  }
});
