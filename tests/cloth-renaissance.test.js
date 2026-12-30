// Real-rig A/B on one host. Native sine rounding can vary by one ULP
// between platforms. Compare every bone and garment byte within the same
// process. Independent contact-order receipts are pinned in the sibling
// test. Grip cards include staged setup. No crowd, rendering or GPU.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sampleFrame} from "../src/broadcast.js";
import {poseCard} from "../src/ensemble.js";
import art from "../src/data/visuals.json" with {type:"json"};
import {preload,fittedActor} from "../tools/grip-continuity.mjs";
import {garmentFingerprint,garmentSequences} from "../tools/ringwear-equivalence-cases.mjs";

// A one-face block reproduces individual grid links in the old order.
// Force full verification, explicit time interval clipping and recursive
// traversal. Keep these controls local to two private module instances.
async function control(name,changes){
  let source=await readFile(new URL("../src/cloth-"+name+".js",import.meta.url),"utf8");
  for(const [before,after] of changes){
    assert.ok(source.includes(before),before);
    source=source.replaceAll(before,after);
  }
  return import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
}
const {shellContacts}=await control("shell",[
  ["Math.ceil(count/32)","count"],
  ["i>>>5","i"],
  ["1<<i","1"],
  ["base=word<<5","base=word"],
  ["pass(movedCount*32<tri.length/3?-1:0)","pass(0)"]
]);
const {sweepShell,sweepPair}=await control("sweep",[
  ["from 'three';","from "+JSON.stringify(import.meta.resolve("three"))+";"],
  ["const terminals=paired?null:left.terminals;","const terminals=null;"],
  ["function overlap(x,y){","function overlap(x,y){return interval(x,y);} function unused(x,y){"]
]);
function installControl(actors){
  const [a,b]=actors.map(actor=>{
    const {contact,cloth}=actor.ringwear;
    contact.shell??=shellContacts(contact,cloth.geometry);
    contact.sweep??=sweepShell(contact,cloth.geometry);
    return contact;
  });
  const pairs=a.sweep.pairs??=new WeakMap();
  if(!pairs.has(b.sweep))pairs.set(b.sweep,sweepPair(a,b));
}
const models={
  chad:"chad-strand-groom.e7138c119bf8.glb",
  dale:"dale-strand-groom.c0c3a90a20fd.glb",
  thomas:"thomas-strand-groom.aeef714b285f.glb",
  beer_bandit_bill:"beer_bandit_bill-hair.bf4df0337a55.glb",
  chelsea:"chelsea-reference-head.b0259c7569a8.glb",
  wrecking_ball:"wrecking_ball-strand-groom.bdd8fcbed3a6.glb",
  mondo:"mondo-strand-groom.bd4eb64bd0b9.glb",
  vex:"ring-boots.9593b355aff7.glb"
};
const scenes=[
  ["standing-moving-guard-strikes",[0,4,9,15,17,18,19,20,21,22,23,24]],
  ["paired-slam",[3,4,5,6,7,8,9,10,11,12,13]],
  ["rear-hold",[3,4,5,6,7,8,9,10,11,12]],
  ["small-large-powerbomb",[8,9,10,11,12,18,19,20,21,22]],
  ["large-slam",[5,6,7,8,12,13,14,15,16]]
];
const sequences=garmentSequences();

for(const [name,indices] of scenes)test("original garment order and buffers · "+name,async t=>{
  const row=sequences.find(sequence=>sequence.name===name);
  for(const id of row.ids)assert.equal(art.fighters[id].model,"/characters/"+models[id]);
  await preload(row.ids);
  const actors=row.ids.map(fittedActor),reference=row.ids.map(fittedActor);
  t.after(()=>[...actors,...reference].forEach(a=>a.release()));
  const frames=indices.map(i=>row.frames[i]);
  let corrections=0;
  function record(frame,reduced=false){
    const before=JSON.stringify(frame);
    installControl(reference);
    poseCard(reference,frame,true,reduced);
    assert.equal(JSON.stringify(frame),before,"unchanged control input at "+frame.tick);
    poseCard(actors,frame,true,reduced);
    assert.equal(JSON.stringify(frame),before,"unchanged authority at "+frame.tick);
    const prints=actors.map(garmentFingerprint);
    for(const {contacts:c} of prints)corrections+=c.self;
    assert.deepEqual(prints,reference.map(garmentFingerprint),"full rig and garment at "+frame.tick);
  }
  for(const [i,frame] of frames.entries()){
    if(i===3)record(sampleFrame(frames[i-1],frame,(frames[i-1].tick+frame.tick)/2));
    record(frame);
  }
  const middle=frames[frames.length>>1];
  record(middle);
  const shifted=structuredClone(middle);shifted.players[0].x+=.017;
  record(shifted);
  record({...middle,options:{...middle.options,traversal:undefined}});
  record({...middle,version:38});
  record(middle);
  record(middle,true);
  record(middle);
  assert.ok(corrections>0);
});
