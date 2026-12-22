import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Group,PerspectiveCamera,Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {preload,fittedActor} from "../tools/grip-continuity.mjs";
import {poseCard} from "../src/ensemble.js";
import {createMatch,step} from "../src/simulation.js";
import {gripPolicy} from "../src/grip-policy.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";
import {buildGallery} from "../src/gallery.js";
import {clearSightlines} from "../src/sightlines.js";
import {venues} from "../src/league.js";

const position=(actor,key)=>actor.bones[key].getWorldPosition(new Vector3());

test("the fitted receiver clears the ropes before impact in either seat",async()=>{
  const pair=["chelsea","wrecking_ball"];
  await preload(pair);
  for(const slot of [0,1]){
    const ids=slot?[...pair].reverse():pair;
    const m=createMatch({ids,gripPolicy,kineticPolicy}),actors=ids.map(fittedActor);
    const a=m.players[slot],b=m.players[1-slot];
    a.x=3.6;b.x=4.6;a.z=b.z=0;
    let last;
    try{
      for(let i=0;i<100;i++){
        step(m,{[slot]:{act:i===0?"grapple":i===2?"slam":null},[1-slot]:{}});
        poseCard(actors,m);
        const head=position(actors[1-slot],"head");
        if(b.mode==="down"){
          assert.ok(head.distanceTo(last)<.025);
          assert.ok(head.y>.1 && head.y<.35);
          break;
        }
        last=head;
      }
      assert.ok(b.landed);
    }finally{actors.forEach(a=>a.release());}
  }
});

test("a close dodge reply blends from the retreat and jump compression reaches planted boots",()=>{
  const ids=["chad","dale"],actors=ids.map(fittedActor);
  function run(policy,jump){
    const m=createMatch({ids,seed:17,gripPolicy,kineticPolicy:policy,spacing:"footwork-v3",
      directRoutes:"ring-v2",strikeContact:"situational-v2",strikeFalls:true});
    const [a,b]=m.players;
    a.x=0;b.x=.68;a.z=b.z=0;
    let last;
    for(let i=0;i<48;i++){
      const reply=policy===kineticPolicy?12:17;
      const act=i===0?jump?"jump":"dodge":!jump && i===reply?"punch":null;
      step(m,[{act},{}]);
      poseCard(actors,m);
      const hand=position(actors[0],"rightHand");
      if(!jump && i===17){
        assert.equal(a.action,"right_hook");
        return hand.distanceTo(last);
      }
      if(jump && m.tick-a.landingMotion?.t===2)
        return {hip:position(actors[0],"pelvis").y,foot:position(actors[0],"leftFoot").y};
      last=hand;
    }
    assert.fail("movement did not reach the expected beat");
  }
  try{
    const old=run("recovery-v1",false),fresh=run(kineticPolicy,false);
    assert.ok(fresh<old*.65);
    const a=run("recovery-v1",true),b=run(kineticPolicy,true);
    assert.ok(b.hip<a.hip-.005 && Math.abs(a.foot-b.foot)<.002);
  }finally{actors.forEach(a=>a.release());}
});

test("a camera reversal packs complete spectators and restores all original seats",async()=>{
  const bytes=await readFile("public/characters/crowd.611818cc7545.glb");
  const model=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  const group=new Group(),gallery=buildGallery(group,model.scene,venues.dome,"dome");
  const camera=new PerspectiveCamera(43,16/9,.01,100);
  const m=createMatch({kineticPolicy,seed:17}),set={group,gallery};
  const meshes=group.children.filter(c=>c.isInstancedMesh && c.geometry.attributes.fanKit);
  function seats(view,compact=true){
    gallery.draw(m,.6,false,{t:0,slot:1,target:0,type:"surface",slamPower:.8},compact,true);
    if(view){camera.position.set(0,3,view*9);camera.lookAt(0,1,0);}
    clearSightlines(set,camera.position,[],m,false,view?camera:null);
    const review=gallery.review();
    assert.equal(review.tick,m.tick);
    assert.equal(review.activeInstances,meshes.reduce((sum,mesh)=>sum+mesh.count,0));
    assert.equal(Object.values(review.moods).reduce((sum,n)=>sum+n,0),review.activeInstances);
    return meshes.flatMap(mesh=>{
      const g=mesh.geometry.attributes;
      const attrs=[mesh.instanceMatrix,g.fanBody,g.fanAngles,g.fanForward,g.fanKit];
      return Array.from({length:mesh.count},(_,n)=>JSON.stringify(attrs.map(({array,itemSize:k})=>
        [...array.subarray(n*k,(n+1)*k)])));
    });
  }
  try{
    const all=seats(0),front=seats(1),reverse=seats(-1);
    assert.ok(front.length>0 && reverse.length>0 && front.length<all.length && reverse.length<all.length);
    assert.notDeepEqual(front,reverse);
    assert.ok([...front,...reverse].every(row=>all.includes(row)));
    assert.deepEqual(seats(1),front);
    assert.deepEqual(seats(0),all);
    // A cut must preserve seat-based timing while the crowd follows a lift.
    m.tick=21;
    Object.assign(m.players[0],{mode:"throw",age:8,target:1});
    const lift=seats(0),view=seats(1);
    assert.ok(view.every(row=>lift.includes(row)));
    const versions=()=>meshes.map(mesh=>mesh.geometry.attributes.fanKit.version);
    const initial=versions();
    m.tick++;
    assert.notDeepEqual(seats(1),view);
    assert.deepEqual(versions(),initial);
    // A different booking must recolor even when the camera never moved.
    m.options.seed++;
    const changed=seats(1);
    assert.notDeepEqual(versions(),initial);
    const wide=seats(0,false);
    assert.ok(wide.length>all.length);
    assert.deepEqual(seats(1),changed);
    m.options.seed--;
    m.tick--;
    assert.deepEqual(seats(1),view);
  }finally{gallery.release();}
});
