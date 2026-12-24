// tests/front-row.test.js
// Exercise source clip restoration with Three's actual mixer and preserved GLBs.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {AnimationClip,AnimationMixer,Bone,Group,Quaternion,QuaternionKeyframeTrack,Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {drawFrontRow,frontRowPose,recoilFromSeat,ringsideImpact} from "../src/front-row.js";
import {arenaEvidence} from "../src/arena-evidence.js";
import {createMatch} from "../src/simulation.js";
import {recordLanding} from "../src/environment.js";
import {studio} from "../src/ultra.js";

const names=["leftShoulder","leftElbow","rightShoulder","rightElbow"];
const rotation=angle=>new Quaternion().setFromAxisAngle(new Vector3(0,1,0),angle).toArray();
function simpleFan() {
  const group=new Group();group.position.set(.4,-.47,-4.2);
  for(const name of names){const bone=new Bone();bone.name=name;group.add(bone);}
  const mixer=new AnimationMixer(group);
  const clip=(name,a,b)=>new AnimationClip(name,3,[new QuaternionKeyframeTrack("rightShoulder.quaternion",[0,3],[...rotation(a),...rotation(b)])]);
  const idle=mixer.clipAction(clip("idle",.2,.8)).play();
  const cheer=mixer.clipAction(clip("cheer",1,1.4)).play().setEffectiveWeight(0);
  return {group,idle,cheer,base:group.position.y,angle:.12};
}
async function sourceFan() {
  const bytes=await readFile(new URL("../public/venue/audience/animated-crowd-0.glb",import.meta.url));
  const asset=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  const group=new Group();group.add(asset.scene);group.position.set(.4,-.47,-4.2);
  const mixer=new AnimationMixer(asset.scene);
  const idle=mixer.clipAction(asset.animations.find(c=>c.name==="drink-sip")).play();
  const cheer=mixer.clipAction(asset.animations.find(c=>c.name==="cheer")).play().setEffectiveWeight(0);
  return {group,idle,cheer,base:group.position.y,angle:.12};
}
function sample(fan) {
  return {joints:names.map(name=>fan.group.getObjectByName(name).quaternion.toArray()),
    position:fan.group.position.toArray(),rotation:fan.group.quaternion.toArray(),
    favorite:fan.seat?.fan.favorite,cheer:fan.cheer.getEffectiveWeight()};
}
function dispose(fan) {
  fan.idle.getMixer().uncacheRoot(fan.idle.getMixer().getRoot());
  fan.group.traverse(node=>{
    node.geometry?.dispose();
    for(const material of Array.isArray(node.material)?node.material:[node.material])material?.dispose();
    node.skeleton?.dispose();
  });
}
const match=tick=>{const m=createMatch({seed:947});m.tick=tick;return m;};

test("front-row moods distinguish applause, concern and counting without unbounded pose gain",()=>{
  const fan={energy:1.2,phase:.8,tempo:1,quiet:false};
  const read={strength:1.5,anticipation:.4};
  const applause=frontRowPose({...read,mood:"applaud"},fan,64,0,false);
  const worry=frontRowPose({...read,mood:"worry"},fan,64,0,false);
  const count=frontRowPose({...read,mood:"count"},fan,64,0,false);
  assert.ok(applause.cheer>.9);assert.equal(worry.cheer,0);assert.equal(count.cheer,0);
  assert.equal(worry.worry,1);assert.equal(count.count,1);assert.ok(worry.lean<count.lean);
  for(const pose of [applause,worry,count]) {
    assert.ok(Object.values(pose).every(Number.isFinite));
    assert.ok(pose.lean>=-.17 && pose.lean<=.15);
    assert.ok(pose.cheer>=0 && pose.cheer<=1);
  }
});

test("a repeated same-tick draw keeps the evaluated clip instead of falling back to bind pose",()=>{
  const fan=simpleFan(),set={fans:[fan]},m=match(64);
  try {
    drawFrontRow(set,m,0,false);
    const first=sample(fan);
    assert.ok(Math.abs(first.joints[2][1])>.1,"source track must contribute a real rotation");
    for(let i=0;i<12;i++){drawFrontRow(set,m,0,false);assert.deepEqual(sample(fan),first);}
  } finally {dispose(fan);}
});

test("untracked reaction offsets never accumulate across repeated draws, rewind or reduction",()=>{
  const fan=simpleFan(),set={fans:[fan]},m=match(74);
  try {
    drawFrontRow(set,m,0,false);
    const favorite=fan.seat.fan.favorite;
    m.events.push({t:40,n:1,type:"throw",slot:1-favorite,target:favorite,outcome:"hit",move:"body_slam"});
    drawFrontRow(set,m,.1,false);
    const concern=sample(fan);
    assert.equal(fan.reaction.mood,"worry");assert.ok(fan.frontPose.worry>.08);
    for(let i=0;i<15;i++){drawFrontRow(set,m,.1,false);assert.deepEqual(sample(fan),concern);}
    drawFrontRow(set,{...m,tick:5},0,false);
    drawFrontRow(set,{...m,tick:470},0,false);
    drawFrontRow(set,m,.1,false);assert.deepEqual(sample(fan),concern);
    drawFrontRow(set,m,.1,true);const reduced=sample(fan);
    assert.equal(fan.frontPose.worry,0);assert.equal(fan.frontPose.count,0);
    drawFrontRow(set,{...m,tick:175},.8,true);assert.deepEqual(sample(fan),reduced);
    drawFrontRow(set,m,.1,false);assert.deepEqual(sample(fan),concern);
  } finally {dispose(fan);}
});

test("the original front-row drink and cheer GLB clips reproduce on hold, seek and new bookings",async()=>{
  const fan=await sourceFan(),set={fans:[fan]},m=match(64);
  try {
    const before=structuredClone(m);
    drawFrontRow(set,m,0,false);const first=sample(fan);
    assert.ok(first.joints.some(q=>Math.abs(q[0])+Math.abs(q[1])+Math.abs(q[2])>.05));
    for(let i=0;i<6;i++){drawFrontRow(set,m,0,false);assert.deepEqual(sample(fan),first);}
    drawFrontRow(set,{...m,tick:125},.8,false);
    drawFrontRow(set,{...m,options:{...m.options,seed:948}},.1,false);
    drawFrontRow(set,m,0,false);assert.deepEqual(sample(fan),first);
    assert.deepEqual(m,before);
  } finally {dispose(fan);}
});

test("front-row offsets leave a sign bearer's source arm animation under the sign controller",()=>{
  const fan=simpleFan(),set={fans:[fan]},m=match(64);
  try {
    fan.sign={index:0};fan.idle.getMixer().setTime(1.35);
    const joints=sample(fan).joints,time=fan.idle.getMixer().time;
    m.events.push({t:35,n:1,type:"near-fall",slot:0,target:1});
    for(const tick of [64,72,9,150])drawFrontRow(set,{...m,tick},1,false);
    assert.deepEqual(sample(fan).joints,joints);assert.equal(fan.idle.getMixer().time,time);
    assert.equal(fan.frontJoints,undefined);
  } finally {dispose(fan);}
});

test("crowd energy zero settles front-row clip playback and body attention like reduced motion",()=>{
  const saved=studio.crowd,fan=simpleFan(),set={fans:[fan]},m=match(64);
  try {
    studio.crowd=0;drawFrontRow(set,m,.8,false);const first=sample(fan);
    const quiet=frontRowPose({strength:1,anticipation:1,mood:"count"},{energy:1,phase:.3,tempo:1},160,1,false);
    for(const value of Object.values(quiet))assert.equal(value,0);
    m.events.push({t:74,n:1,type:"near-fall",slot:0,target:1});m.tick=103;
    drawFrontRow(set,m,1,false);assert.deepEqual(sample(fan),first);
    for(const value of Object.values(fan.frontPose))assert.equal(value,0);
  } finally {studio.crowd=saved;dispose(fan);}
});

test("native chair and bin breaks retreat from their own impact after the table has already broken",()=>{
  for(const prop of ["chair","bin"]) {
    const fan=simpleFan(),set={fans:[fan]},m=match(40);
    const [attacker,receiver]=m.players;
    m.table={...m.table,x:-20,z:20,broken:true,brokeAt:5};
    m.objects=[{kind:prop,x:.4,z:-3.2,outside:true,owner:null,uses:1,brokenAt:null}];
    Object.assign(receiver,{x:.4,z:-3.2,outside:true});
    const emit=(game,type,a,b,label)=>{
      const e={n:++game.serial,t:game.tick,type,slot:a.slot,target:b.slot,label};
      game.events.push(e);return e;
    };
    assert.equal(recordLanding(m,attacker,receiver,1,emit),prop);
    const impact=m.events.at(-1);
    assert.equal(impact.prop,prop);assert.equal(impact.target,receiver.slot);
    assert.equal(impact.x,receiver.x);assert.equal(impact.z,receiver.z);
    m.tick=74;
    const before=structuredClone(m);
    try {
      assert.equal(ringsideImpact(m),impact);
      assert.ok(recoilFromSeat({x:.4,z:-4.2},impact,m.tick)>.5);
      assert.equal(recoilFromSeat({x:-20,z:20},impact,m.tick),0,
        "the old table location must not draw a new retreat");
      drawFrontRow(set,m,.4,false);
      const reacted=sample(fan);
      assert.ok(fan.retreat>.5);assert.ok(fan.group.position.z<fan.seat.z);
      drawFrontRow(set,{...m,tick:200},0,false);
      assert.equal(fan.retreat,0);
      assert.equal(fan.group.position.x,fan.seat.x);assert.equal(fan.group.position.z,fan.seat.z);
      drawFrontRow(set,m,.4,false);assert.deepEqual(sample(fan),reacted);
      drawFrontRow(set,m,.4,true);assert.equal(fan.retreat,0);
      assert.equal(fan.group.position.x,fan.seat.x);assert.equal(fan.group.position.z,fan.seat.z);
      assert.deepEqual(m,before);
    } finally {dispose(fan);}
  }
});

test("ringside impact positions honor recorded contacts and only use a genuine legacy table fallback",()=>{
  const m=match(80);
  m.table={...m.table,x:-9,z:4,broken:true,brokeAt:40};
  const table={t:40,n:1,type:"break",prop:"table",x:-8.5,z:3.8};
  m.events=[table];
  assert.equal(ringsideImpact(m),table,"recorded contact takes precedence over the fixture center");
  m.events=[{t:40,n:1,type:"break",label:"Through the table"}];
  assert.deepEqual(ringsideImpact(m),{t:40,x:-9,z:4});
  m.events=[{t:50,n:2,type:"break",prop:"lampLeft"}];
  assert.equal(ringsideImpact(m),undefined,"unlocated scenery is not another table break");
  const chair={t:60,n:3,type:"gear-break",prop:"chair",x:4,z:-3};
  m.events=[chair,{t:70,n:4,type:"gear-break",prop:"chair",x:5},
    {t:75,n:5,type:"dive-miss",contact:{surface:"floor",x:NaN,z:2}},
    {t:81,n:6,type:"break",prop:"bin",x:1,z:2}];
  assert.equal(ringsideImpact(m),chair,"invalid or future positions cannot replace the last valid impact");
  assert.equal(ringsideImpact({...m,version:38}),undefined);
  assert.equal(recoilFromSeat({x:0,z:0},{x:NaN,z:0,t:60},80),0);
  assert.equal(recoilFromSeat({x:0,z:0},{x:0,z:0},80),0);
});

test("arena evidence is detached from renderer cues and spectator state",()=>{
  const fan=simpleFan(),m=match(64),set={fans:[fan]};
  try {
    drawFrontRow(set,m,0,false);
    const line={kind:"near-fall",title:"SHOULDER UP",event:{n:3,t:58}};
    const gallery={samples:[{favorite:1,mood:"relief"}],moods:{relief:1}};
    set.gallery={review:()=>gallery};
    const arena={decoration:set,quality:"performance",minimizeMotion:{matches:false},
      presentationFrame:{tick:63.25,poseTick:63.25,rules:39,seed:m.options.seed,venue:m.options.venue,phase:"live",showcase:null,replay:false},
      houseBoard:{userData:{cue:line,line:"SHOULDER UP"}},apronCue:line,
      renderer:{info:{render:{calls:50,triangles:160000},memory:{textures:12,geometries:8}}}};
    const prior=sample(fan),report=arenaEvidence(arena,m);
    assert.equal(report.tick,63.25);assert.equal(report.authorityTick,64);
    report.frame.tick=999;
    report.frontRow[0].position[0]=999;
    report.gallery.samples[0].mood="changed";report.gallery.moods.relief=999;
    report.board.event.n=999;report.apron.title="changed";
    assert.deepEqual(sample(fan),prior);
    assert.equal(gallery.samples[0].mood,"relief");assert.equal(gallery.moods.relief,1);
    assert.equal(line.event.n,3);assert.equal(line.title,"SHOULDER UP");
    assert.equal(arena.presentationFrame.tick,63.25);
    assert.equal(arenaEvidence(null,m),null);assert.equal(arenaEvidence(arena,null),null);
  } finally {dispose(fan);}
});
