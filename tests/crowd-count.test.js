// tests/crowd-count.test.js
// Real count receipts and the preserved crowd GLB keep allegiance visible.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Group} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,step} from "../src/simulation.js";
import {crowdAttention,crowdHeat,fanResponse} from "../src/crowd.js";
import {crowdIdentity} from "../src/crowd-personality.js";
import {terracePose} from "../src/terrace.js";
import {buildGallery} from "../src/gallery.js";
import {venues} from "../src/league.js";

function countedFrame() {
  const m=createMatch({ids:["chad","dale"],venue:"dome",seed:89,difficulty:"hard"});
  while(m.tick<3750)step(m);
  const event=m.events.at(-1);
  assert.equal(event.type,"count");assert.equal(event.label,"1");
  assert.equal(event.slot,1);assert.equal(event.target,0);
  assert.equal(m.pin.age,106);
  return m;
}

test("a native pin count gives the covered wrestler's section concern without a counting stroke",()=>{
  const m=countedFrame(),before=structuredClone(m),frame=crowdAttention(m);
  const place={x:2.3,z:-10.85,row:0},fan=crowdIdentity(89,139,2,place);
  const at=m.tick/60*fan.tempo;
  for(const favorite of [0,1]) {
    const read=fanResponse(frame,{...place,fan:{...fan,favorite}},fan.phase);
    assert.equal(read.kind,"count");assert.equal(read.mood,favorite?"count":"worry");
    const count=read.strength*(read.support?1:.3);
    const pose=terracePose(at,fan.phase,.2,.3,.1,0,count,false,{},read);
    const withoutCount=terracePose(at,fan.phase,.2,.3,.1,0,0,false,{}, {...read,kind:"watch"});
    if(favorite===0)assert.deepEqual(pose,withoutCount,"a worried fan must not count their favorite out");
    else {
      assert.ok(pose.rightForward>withoutCount.rightForward+.15);
      const historical={...read};delete historical.mood;
      assert.deepEqual(terracePose(at,fan.phase,.2,.3,.1,0,count,false,{},historical),pose,
        "unlabelled historical count cues retain their existing pose");
    }
  }
  assert.deepEqual(m,before);
});

const snapshot=batches=>batches.map(b=>({count:b.count,matrix:Array.from(b.instanceMatrix.array),
  angles:Array.from(b.geometry.attributes.fanAngles.array),forward:Array.from(b.geometry.attributes.fanForward.array),
  body:Array.from(b.geometry.attributes.fanBody.array),kit:Array.from(b.geometry.attributes.fanKit.array)}));

function seatPose(batches,seat) {
  assert.ok(seat,"the matching native frame must include this sampled seat");
  for(const b of batches)for(let i=0;i<b.count;i++) {
    const matrix=b.instanceMatrix.array;
    if(Math.abs(matrix[i*16+12]-seat.x)>1e-5 || Math.abs(matrix[i*16+14]-seat.z)>1e-5)continue;
    return Array.from(b.geometry.attributes.fanForward.array.subarray(i*4,i*4+4));
  }
  assert.fail("sampled spectator is missing from the actual instance buffers");
}

test("native count concern survives real gallery packing, reduced motion and repeated seek",async()=>{
  const bytes=await readFile(new URL("../public/characters/crowd.611818cc7545.glb",import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  const group=new Group(),gallery=buildGallery(group,scene,venues.dome,"dome");
  const batches=group.children.filter(c=>c.isInstancedMesh && c.geometry.hasAttribute("fanAngles"));
  const m=countedFrame(),before=structuredClone(m),heat=crowdHeat(m.events,m.tick)/100,event=m.events.at(-1);
  const draw=(compact=false,reduced=false)=>gallery.draw(m,heat,reduced,event,compact);
  try {
    draw();const report=gallery.review(),full=snapshot(batches);
    const worried=report.samples.find(s=>s.seat===65),counting=report.samples.find(s=>s.seat===131);
    assert.equal(worried.favorite,event.target);assert.equal(worried.mood,"worry");
    assert.equal(counting.favorite,event.slot);assert.equal(counting.mood,"count");
    const worryPose=seatPose(batches,worried),countPose=seatPose(batches,counting);
    assert.ok(Math.abs(worryPose[1]-worryPose[0])<.1,"this worried spectator brings both arms toward the face");
    assert.ok(countPose[1]-countPose[0]>.9,"the covering wrestler's supporter keeps the distinct right-arm count");
    for(let i=0;i<3;i++){draw();assert.deepEqual(snapshot(batches),full);}
    draw(true);const compact=snapshot(batches),compactReport=gallery.review();
    assert.ok(compactReport.moods.worry>0 && compactReport.moods.count>0);
    assert.ok(compactReport.activeInstances<report.activeInstances);
    assert.deepEqual(seatPose(batches,compactReport.samples.find(s=>s.seat===131)),countPose);
    draw();assert.deepEqual(snapshot(batches),full);
    draw(true);assert.deepEqual(snapshot(batches),compact);
    draw(false,true);const still=snapshot(batches);
    gallery.draw({...m,tick:m.tick+1},heat,true,event,false);
    assert.deepEqual(snapshot(batches),still);
    gallery.draw(createMatch(m.options),0,false,null,false);
    draw();assert.deepEqual(snapshot(batches),full);
    assert.deepEqual(m,before,"presentation must preserve the complete native frame and RNG");
  } finally {gallery.release();}
});
