// tests/presentation-lifecycle.test.js
// Exercise resource ownership without a WebGL context or a smaller quality preset.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Group,PerspectiveCamera,Scene,Texture,TextureLoader,Vector2} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {cinemaLens} from "../src/cinema.js";
import {studio} from "../src/ultra.js";
import {stageVenue,stageFairground} from "../src/scenery.js";
import {openGround} from "../src/showground.js";
import {makeReel} from "../src/film-room.js";
import {ImpactFX,crowdReaction} from "../src/ringside.js";
import {poseCard} from "../src/ensemble.js";
import {frameFaces} from "../src/framing.js";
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
    if(node.customDepthMaterial)materials.add(node.customDepthMaterial);
    if(node.skeleton)skeletons.add(node.skeleton);
  });
  return {geometry,materials,skeletons};
}

function disposeFX({drops,light}){
  for(const resource of [drops.geometry,drops.material,drops,light.deflect,light.strike,light.sprite.material])
    resource.dispose();
}

test("recorded contact side overrides a stale stance and only visible drops are uploaded",()=>{
  const fx=new ImpactFX(new Scene());
  const head=new Group();
  head.position.y=1.7;
  const contacts=[-.2,.2].map(x=>{
    const tip=new Group();
    tip.position.set(x,1.7,0);
    return {arm:{tip}};
  });
  const actors=[{contacts,strikeSide:1},{bones:{head}}];
  const hit={t:7,n:1,type:"punch",slot:0,target:1,move:"jab",zone:"head",side:-1,outcome:"hit"};
  const frame={version:39,tick:7,events:[hit],players:[{},{}]};
  try{
    fx.draw(frame,actors,true,true);
    assert.ok(fx.origin.x<0);
    assert.equal(fx.light.sprite.visible,true);
    assert.ok(fx.drops.count>0 && fx.drops.count<fx.drops.instanceMatrix.count);
    for(const attr of [fx.drops.instanceMatrix,fx.drops.instanceColor])
      assert.deepEqual(attr.updateRanges,[{start:0,count:fx.drops.count*attr.itemSize}]);
    fx.bind(null);
    assert.equal(fx.drops.count,0);
    assert.equal(fx.drops.visible,false);
    assert.equal(fx.light.sprite.visible,false);
    assert.equal(fx.bursts.length,0);
  }finally{disposeFX(fx);}
});

test("a cold frame link and a rewind land every droplet at its continuous playback position",async()=>{
  const {film}=makeReel("wear");
  const frames=film.best.frames;
  const actors=await Promise.all(frames[0].players.map(async({id})=>{
    const file=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
    const {scene}=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),"");
    return buildActor(id,scene);
  }));
  const forward=new ImpactFX(new Scene()),linked=new ImpactFX(new Scene());
  const pose=frame=>poseCard(actors,frame);
  const particles=fx=>fx.drops.instanceMatrix.array.slice(0,fx.drops.count*16);
  try{
    const tick=film.best.event.t+13;
    const paused=film.at(tick);
    for(const frame of frames){
      if(frame.tick>tick)break;
      pose(frame);
      forward.draw(frame,actors,true,true);
    }
    assert.ok(forward.drops.count>0);
    const seen=[];
    linked.primeReplay(paused,actors,frames,f=>{seen.push(f.tick);pose(f)});
    assert.deepEqual(seen.filter(t=>t===35 || t===61),[35,61]);
    assert.ok(seen.length<=70);
    pose(paused);
    linked.draw(paused,actors,true,true);
    assert.deepEqual(particles(linked),particles(forward));
    // Opening on the exact strike must warm the transition into contact.
    linked.bind(null);
    const strike=film.at(film.best.event.t);
    linked.primeReplay(strike,actors,frames,pose);
    pose(strike);
    linked.draw(strike,actors,true,true);
    assert.deepEqual(linked.bursts[0].origin,forward.bursts[0].origin);
    linked.draw(film.at(0),actors,true,true);
    assert.equal(linked.drops.count,0);
    linked.primeReplay(paused,actors,frames,f=>{
      assert.ok(f.tick>=paused.tick-18,"known contacts should be reused");
      pose(f);
    });
    pose(paused);
    linked.draw(paused,actors,true,true);
    assert.deepEqual(particles(linked),particles(forward));
    const hair=actorResources(actors[0].root).materials;
    const depth=[...hair].find(m=>m.isMeshDepthMaterial);
    assert.ok(depth);
    const retired=observe(depth);
    actors[0].release();
    assert.equal(retired(),1);
  }finally{
    for(const actor of actors)actor.release();
    for(const fx of [forward,linked])disposeFX(fx);
  }
});

test("facial replays protect both crowns after roll and recoil on short and portrait screens",()=>{
  const actors=[-.88,.95].map((x,i)=>{
    const head=new Group();
    head.position.set(x,i ? 1.82 : 1.19,i ? .31 : -.25);
    return {bones:{head}};
  });
  for(const aspect of [390/844,16/9,844/390])for(const side of [-1,1]){
    const cam=new PerspectiveCamera(37,aspect,.05,80);
    cam.position.set(0,1.02,side*2.3);
    cam.lookAt(0,.91,0);cam.rotateZ(.074);
    frameFaces(cam,actors);
    cam.updateMatrixWorld(true);
    for(const {bones:{head}} of actors)for(const x of [-.17,.17])for(const y of [-.17,.21]){
      const p=head.position.clone().applyMatrix4(cam.matrixWorldInverse);
      p.x+=x;p.y+=y;p.applyMatrix4(cam.projectionMatrix);
      assert.ok(Math.abs(p.x)<=.881 && Math.abs(p.y)<=.881);
    }
  }
});

test("both surface and grip cues reach the gallery without showing future events",()=>{
  const seen=[];
  const set={fans:[],gallery:{draw:(m,buzz,reduced,impact)=>seen.push(impact?.type)}};
  const events=[{t:2,type:"grip-contest"},{t:5,type:"surface"}];
  for(const tick of [1,2,5,2])crowdReaction(set,{tick,events,players:[]},false);
  assert.deepEqual(seen,[undefined,"grip-contest","surface","grip-contest"]);
});

test("a fan's clip follows a replay seek, freezes for reduced motion and ignores render time",()=>{
  const times=[];
  const idle={getMixer:()=>({setTime:t=>times.push(t)})};
  const set={fans:[{group:new Group(),base:0,angle:0,idle}]};
  for(const tick of [3,72,3,50,78])
    crowdReaction(set,{tick,events:[],players:[]},tick===50 || tick===78);
  assert.notEqual(times[0],times[1]);
  assert.equal(times[0],times[2]);
  assert.deepEqual(times.slice(-2),[0,0]);
});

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

test("cinema holds an extended hand in focus and skips pose reads for a grade-only shot",()=>{
  const {renderer,arena,passes,size}=filmRenderer(),expose=cinemaLens(renderer);
  const hand=arena.actors[0].bones.leftHand=new Group();
  hand.position.z=-4.2;
  const focus=studio.focus;
  try{
    expose(arena,true);
    const {zone,blur}=passes.at(-1).scene.children[0].material.uniforms;
    assert.equal(zone.value.y,4.2);
    const small=blur.value;
    size.set(1080,1920);expose(arena,true);
    assert.ok(blur.value>small);
    const portrait=blur.value;
    size.set(1920,1080);expose(arena,true);
    assert.equal(blur.value,portrait);
    hand.getWorldPosition=()=>assert.fail("grade-only shot queried a bone");
    studio.focus=0;expose(arena,true);
    assert.equal(blur.value,0);
  }finally{studio.focus=focus;expose.dispose();}
});

test("a failed scene render restores the parent framebuffer, cube face and mip level",()=>{
  const {renderer,arena,targets,outer}=filmRenderer(),expose=cinemaLens(renderer);
  let face=3,mip=1;
  const setTarget=renderer.setRenderTarget;
  renderer.getActiveCubeFace=()=>face;
  renderer.getActiveMipmapLevel=()=>mip;
  renderer.setRenderTarget=(target,f=0,l=0)=>{setTarget(target);face=f;mip=l;};
  renderer.render=()=>{throw Error("failed shot");};
  try{
    assert.throws(()=>expose(arena,true),/failed shot/);
    assert.equal(renderer.getRenderTarget(),outer);
    assert.deepEqual([face,mip],[3,1]);
  }finally{expose.dispose();}
  assert.equal(targets.size,1);
  assert.equal([...targets.values()][0](),1);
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
