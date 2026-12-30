import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Frustum,Group,Matrix4,PerspectiveCamera,Sphere,Texture,Vector3,Vector4,WebGPUCoordinateSystem} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildGallery,terraceRadius} from "../src/gallery.js";
import {Arena,arenaSightlines} from "../src/arena.js";
import {disposeArena} from "../src/arena-runtime.js";
import {fixedPlacement} from "../src/scenery.js";
import {Tabletop} from "../src/tabletop.js";
import {createMatch} from "../src/simulation.js";
import {venues} from "../src/league.js";

const bytes=await readFile(new URL("../public/characters/crowd.611818cc7545.glb",import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
function setup(native=true){
  const group=new Group(),gallery=buildGallery(group,scene,venues.dome,"dome",native);
  const batches=group.children.filter(m=>m.isInstancedMesh&&m.geometry.hasAttribute("fanKit"));
  return {group,gallery,batches};
}

test("the stock crowd's full articulated reach and maximum recoil fit the conservative seat volume",t=>{
  const {gallery,batches}=setup();
  t.after(()=>gallery.release());
  assert.ok(batches.length);
  let radius=0,vertices=0;
  for(const mesh of batches){
    const {left,right,head,height}=mesh.userData.galleryRig;
    const pivot=new Vector3(0,height*.51,0),p=new Vector3();
    const {position,uv}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);
      const l=uv.getX(i),r=uv.getY(i);
      assert.ok(Number.isFinite(l+r));
      // Keep a bound on distance to each pivot. A rotation preserves
      // distance from its own pivot. For every other pivot apply the
      // triangle inequality and the vertex's UV blend, in shader order.
      const pivots=[left.elbow,right.elbow,left.shoulder,right.shoulder,pivot];
      const weights=[p.y<left.elbow.y+.045?l:0,p.y<right.elbow.y+.045?r:0,l,r];
      const bound=order=>{
        const ranges=pivots.map(c=>p.distanceTo(c));
        for(const j of order)if(weights[j]){
          const base=ranges[j],w=weights[j];
          for(let k=0;k<ranges.length;k++){
            const reach=base+pivots[j].distanceTo(pivots[k]);
            // Preserve tiny overshoots in the baked UV channels.
            ranges[k]=Math.max(ranges[k],Math.abs(1-w)*ranges[k]+Math.abs(w)*reach);
          }
        }
        return ranges[4];
      };
      const length=Math.max(bound([0,1,2,3,2,3,2,3]),bound([0,2,2,2,1,3,3,3]));
      // Yaw about the head adds at most twice its horizontal offset.
      // Hip rotation preserves radius. Crouch adds vertical and forward
      // translation. Max width exceeds max stature, and recoil is planar.
      const offset=Math.hypot(head[0],head[2]);
      const spread=length+2*offset+2*Math.max(0,-l-r)*(length+offset)+.24*Math.hypot(1,1.12);
      radius=Math.max(radius,spread*1.25*1.74/height+Math.hypot(.32,.28));
      vertices++;
    }
  }
  t.diagnostic(vertices+" vertices, conservative radius "+radius.toFixed(3)+" m");
  assert.ok(radius+.1<terraceRadius);
});

function capture(fixture,match,camera,settings={}){
  const {group,gallery,batches}=fixture;
  const renderer={shadowMap:{enabled:true},xr:{isPresenting:!!settings.xr}};
  const decoration={group,gallery,fans:[]};
  const context={camera,renderer,decoration,actors:[],spectator:settings.spectator,presentation:settings.presentation};
  const event=match.events.at(-1);
  gallery.draw(match,.6,settings.reduced??false,event,false,true);
  arenaSightlines(context,match,settings.tabletop);
  let triangles=0,bytes=0;
  const rows=[];
  for(const mesh of batches){
    const {fanKit,fanBody,fanAngles,fanForward}=mesh.geometry.attributes;
    const moving=new Set([mesh.instanceMatrix,...[fanBody,fanAngles,fanForward].map(a=>a.data??a)]);
    triangles+=mesh.count*(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3;
    for(const b of moving){
      if(!mesh.count)continue;
      const expected=mesh.count*(b.stride??b.itemSize);
      const span=b.updateRanges.length?b.updateRanges[0].count:b.array.length;
      assert.equal(span,expected);
      assert.ok(!b.updateRanges.length||b.updateRanges.length===1&&b.updateRanges[0].start===0);
      bytes+=span*b.array.BYTES_PER_ELEMENT;
    }
    for(let i=0;i<mesh.count;i++){
      const matrix=mesh.instanceMatrix.array.slice(16*i,16*i+16);
      const attributes=[fanKit,fanBody,fanAngles,fanForward].flatMap(a=>new Vector4().fromBufferAttribute(a,i).toArray());
      rows.push(JSON.stringify([...matrix,...attributes]));
    }
  }
  const review=gallery.review();
  assert.equal(review.activeInstances,rows.length);
  assert.equal(new Set(rows).size,rows.length);
  return {triangles,bytes,rows,review};
}
function cameraFor(native,z=9.4){
  const camera=new PerspectiveCamera(34,16/9,.05,100);
  if(native)camera.coordinateSystem=WebGPUCoordinateSystem;
  camera.position.set(0,4.3,z);camera.lookAt(0,1,0);camera.updateProjectionMatrix();
  return camera;
}

// In an unstressed opening the full draw's instance matrices directly
// identify the booked seats. Project these independently of the gallery.
function visibleAtBell(fixture,camera,rows){
  const planes=new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem);
  const sphere=new Sphere(new Vector3(),terraceRadius);
  const expected=[];
  let index=0;
  for(const mesh of fixture.batches){
    const {max,min}=mesh.geometry.boundingBox;
    for(let i=0;i<mesh.count;i++){
      const row=rows[index++],m=JSON.parse(row);
      sphere.center.set(m[12],m[13]+.51*(max.y-min.y)*m[5],m[14]);
      if(planes.intersectsSphere(sphere))expected.push(row);
    }
  }
  return expected;
}

for(const native of [false,true])test((native?"WebGPU interleaved":"WebGL separate")+
  " streams preserve visible poses, kit, source seat timing and recovery across camera cuts",t=>{
  const fixture=setup(native);
  t.after(()=>fixture.gallery.release());
  const match=createMatch({rules:39,ids:["chad","dale"],venue:"dome",seed:613225374});
  const original=structuredClone(match);
  const front=cameraFor(native),reverse=cameraFor(native,-9.4);
  function compare(m,reduced){
    const all=capture(fixture,m,front,{spectator:true,reduced});
    const first=capture(fixture,m,front,{reduced});
    const second=capture(fixture,m,reverse,{reduced});
    const bank=new Set(all.rows);
    for(const row of [first,second]){
      assert.ok(row.rows.length>0&&row.rows.length<all.rows.length);
      assert.ok(row.rows.every(p=>bank.has(p)));
      assert.ok(row.triangles<all.triangles*.7&&row.bytes<all.bytes*.7);
    }
    assert.notDeepEqual(first.rows,second.rows);
    assert.deepEqual(capture(fixture,m,front,{reduced}),first);
    assert.deepEqual(capture(fixture,m,front,{spectator:true,reduced}),all);
    return {all,first};
  }
  const {all,first}=compare(match,false);
  assert.deepEqual(first.rows,visibleAtBell(fixture,front,all.rows));
  t.diagnostic("Dome terrace, all seats vs front camera: "+all.rows.length+" → "+first.rows.length+
    " instances, "+all.triangles+" → "+first.triangles+" triangles, "+all.bytes+" → "+first.bytes+" moving bytes");
  assert.deepEqual(match,original);
  const reaction=structuredClone(match);
  reaction.tick=27;
  reaction.events.push({n:1,t:9,type:"break",slot:1,target:0,contact:{x:2,z:-8},slamPower:.8});
  assert.ok(compare(reaction,false).first.review.retreating>0);
  compare(reaction,true);
  reaction.options.seed++;
  assert.notDeepEqual(compare(reaction,false).first.rows,first.rows);
  assert.deepEqual(capture(fixture,match,front),first);
});

test("shadow casters, spatial and temporal paths retain stable seat order",t=>{
  const fixture=setup(),camera=cameraFor(true),match=createMatch({seed:23});
  t.after(()=>fixture.gallery.release());
  const full=capture(fixture,match,camera,{spectator:true});
  for(const settings of [{xr:true},{tabletop:true},{presentation:{preparing:true}},
    {presentation:{effects:{temporal:true}}},{presentation:{effects:{shutter:true}}}])
    assert.deepEqual(capture(fixture,match,camera,settings),full);
  for(const mesh of fixture.batches)mesh.castShadow=true;
  assert.deepEqual(capture(fixture,match,camera),full);
  for(const mesh of fixture.batches)mesh.castShadow=false;
  assert.ok(capture(fixture,match,camera).triangles<full.triangles);
});

test("fixed Dome geometry skips redundant world and local transforms and follows tabletop placement",t=>{
  // Build the real stage without a window, network, or GPU. Only canvas
  // paint methods and the external renderer are substituted.
  const gradient={addColorStop(){}};
  const ctx=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    measureText:text=>({width:text.length*8})},{get:(o,k)=>o[k]??(()=>{})});
  const globals={document:{createElement:()=>({getContext:()=>ctx})},matchMedia:()=>({matches:false})};
  for(const [k,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,k,old);else delete globalThis[k];});
  }
  const renderer={shadowMap:{},getMaxAnisotropy:()=>8,setAnimationLoop(){},dispose(){}};
  const arena=new Arena({},false,"auto",{display:{matches:false},renderer,resize(){},probe:()=>null,lens:()=>null});
  t.after(()=>disposeArena(arena));
  arena.textureLoader.load=()=>new Texture();
  arena.build("dome");
  const {scene,venue,deck}=arena;
  const placed=[scene,venue,...venue.children.filter(part=>part.isMesh)];
  assert.ok(placed.length>20);
  scene.updateMatrixWorld(true);
  const transforms=()=>placed.map(part=>part.matrixWorld.toArray());
  const expected=transforms();
  let compositions=0,products=0;
  for(const node of placed){
    const update=node.updateMatrix,multiply=node.matrixWorld.multiplyMatrices;
    node.updateMatrix=function(){compositions++;return update.call(this);};
    node.matrixWorld.multiplyMatrices=function(...args){products++;return multiply.apply(this,args);};
  }
  scene.updateMatrixWorld();
  assert.equal(compositions,0);assert.equal(products,0);
  assert.deepEqual(transforms(),expected);
  // Restore automatic local composition for one reference draw.
  for(const node of placed)node.matrixAutoUpdate=true;
  scene.updateMatrixWorld();
  assert.equal(compositions,placed.length);assert.equal(products,placed.length-1);
  assert.deepEqual(transforms(),expected);
  t.diagnostic("Dome fixed nodes per update, "+compositions+" → 0 compositions, "+products+" → 0 world products");
  for(const node of placed)node.matrixAutoUpdate=false;
  const sprite=venue.children.find(part=>part.isSprite),x=sprite.position.x;
  sprite.position.x+=1;
  scene.updateMatrixWorld();
  assert.equal(sprite.matrixWorld.elements[12],x+1);
  const placement=new Matrix4().makeScale(.03,.03,.03).setPosition(2,3,4);
  const miniature=placement.clone().multiply(deck[0].matrixWorld);
  let draws=0;
  renderer.render=placedScene=>{
    draws++;placedScene.updateMatrixWorld();
    assert.deepEqual(deck[0].matrixWorld.elements,miniature.elements);
  };
  Tabletop.prototype.present.call({placement,camera:arena.camera},arena);
  assert.equal(draws,1);
  assert.equal(scene.matrixAutoUpdate,false);
  assert.deepEqual(transforms(),expected);
});

test("fixed equipment parts still inherit moving roots without freezing later attachments",()=>{
  const root=new Group(),part=new Group();
  part.position.set(1,.5,-.125);part.rotation.set(.31,.46,.87);part.scale.set(.53,.87,.97);
  root.add(part);
  const reference=root.clone();
  fixedPlacement(part);
  const moving=new Group();part.add(moving);
  for(const t of [0,.3,.7,1]){
    for(const model of [root,reference]){
      model.position.set(-t,.41+t,.8);model.rotation.set(t,.88,1-t,"YXZ");model.scale.set(1,.82*t+.18,.91);
      model.updateMatrixWorld();
    }
    assert.deepEqual(part.matrixWorld,reference.children[0].matrixWorld);
    moving.position.y=t;
    assert.deepEqual(moving.getWorldPosition(new Vector3()),new Vector3(0,t,0).applyMatrix4(part.matrixWorld));
  }
});
