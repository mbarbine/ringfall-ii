import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {PerspectiveCamera, Scene, Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {cinemaLens} from "../src/cinema.js";
import {studio} from "../src/ultra.js";
import art from "../src/data/visuals.json" with {type:"json"};

function fakeRenderer(hdr=true) {
  const renders=[], back={name:"back buffer"};
  let target=back;
  return {
    renders,back,extensions:{has:()=>hdr},shadowMap:{enabled:true},
    getContext:()=>({getInternalformatParameter:()=>new Int32Array([8,4,2])}),
    getDrawingBufferSize:(out)=>out.set(1920,1080),
    getRenderTarget:()=>target,
    setRenderTarget:(next)=>{target=next;},
    render:(scene,camera)=>renders.push({scene,camera,target})
  };
}
const plainArena=()=>({
  scene:new Scene(), camera:new PerspectiveCamera(48,16/9,.1,100), actors:[],
  quality:"cinema",touchDisplay:{matches:false}
});

test("the film lens reuses focus depth, then releases it for a grading-only pass",t=>{
  assert.equal(cinemaLens(fakeRenderer(false)),null);
  const previous={focus:studio.focus,grade:studio.grade};
  t.after(()=>Object.assign(studio,previous));
  Object.assign(studio,{focus:1,grade:1});
  const r=fakeRenderer(), a=plainArena(), lens=cinemaLens(r);
  t.after(lens.dispose);
  lens(a,false);
  const focusFilm=r.renders[0].target;
  const material=r.renders[1].scene.children[0].material;
  const focusDisposals=[];
  focusFilm.addEventListener("dispose",()=>focusDisposals.push(true));
  assert.ok(focusFilm.depthTexture?.isDepthTexture);
  assert.equal(focusFilm.resolveDepthBuffer,true);
  assert.equal(focusFilm.samples,4);
  assert.equal(r.getRenderTarget(),r.back);
  lens(a,false);
  assert.equal(r.renders[2].target,focusFilm);
  assert.equal(focusDisposals.length,0);
  studio.focus=0;
  lens(a,false);
  const gradeFilm=r.renders[4].target;
  assert.deepEqual(focusDisposals,[true]);
  assert.equal(gradeFilm.depthTexture,null);
  assert.equal(gradeFilm.depthBuffer,true);
  assert.equal(gradeFilm.resolveDepthBuffer,false);
  assert.equal(material.uniforms.depth.value,null);
  assert.equal(material.uniforms.blur.value,0);
  assert.equal(material.uniforms.grade.value,1);
  const released=[];
  gradeFilm.addEventListener("dispose",()=>released.push(true));
  a.quality="performance";
  lens(a,false);
  assert.deepEqual(released,[true]);
  assert.equal(r.renders.length,7);
  assert.equal(r.renders[6].scene,a.scene);
  assert.equal(r.renders[6].target,r.back);
});

test("the cinema lens holds the actual GLB rig's head and limbs inside the focus band",async t=>{
  const previous={focus:studio.focus,grade:studio.grade};
  t.after(()=>Object.assign(studio,previous));
  Object.assign(studio,{focus:1,grade:1});
  const bytes=await readFile(new URL("../public"+art.fighters.chad.model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  const actor=buildActor("chad",scene);
  t.after(()=>actor.release());
  const r=fakeRenderer(), a=plainArena(), lens=cinemaLens(r);
  t.after(lens.dispose);
  a.scene.add(actor.root);
  a.actors=[actor];
  a.camera.position.set(1,1.8,4);
  a.camera.lookAt(0,1,0);
  lens(a,true);
  const {zone,blur}=r.renders[1].scene.children[0].material.uniforms;
  assert.ok(blur.value>0);
  const point=new Vector3();
  const z=["head","pelvis","rightFoot","leftFoot","rightHand","leftHand"].map(name=>
    -actor.bones[name].getWorldPosition(point).applyMatrix4(a.camera.matrixWorldInverse).z);
  assert.equal(zone.value.x, Math.min(...z));
  assert.equal(zone.value.y, Math.max(...z));
  assert.ok(zone.value.y>zone.value.x);
});

test("the ring wash covers extended limbs and stays in place across reverse shots",t=>{
  const previous={focus:studio.focus,grade:studio.grade};
  t.after(()=>Object.assign(studio,previous));
  Object.assign(studio,{focus:1,grade:1});
  const r=fakeRenderer(),a=plainArena(),lens=cinemaLens(r);
  t.after(lens.dispose);
  a.immersiveLook=true;
  const points=[new Vector3(-3,.2,1),new Vector3(1,2,3)];
  a.actors=points.map(point=>({bones:{head:{getWorldPosition:v=>v.copy(point)}}}));
  for(const side of [1,-1]){
    a.camera.position.set(0,3,8*side);
    a.camera.lookAt(-1,1,2);
    lens(a,true);
    const {pool,worldFromClip}=r.renders.at(-1).scene.children[0].material.uniforms;
    const {x,y,z,w}=pool.value;
    assert.deepEqual([x,y,w],[-1,2,1]);
    for(const p of points){
      assert.ok(Math.hypot(p.x-x,p.z-y)<z);
      assert.ok(p.clone().project(a.camera).applyMatrix4(worldFromClip.value).distanceTo(p)<1e-9);
    }
  }
  studio.focus=0;
  lens(a,false);
  assert.equal(r.renders.at(-1).scene.children[0].material.uniforms.pool.value.w,0);
});
