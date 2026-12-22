// tests/crowd-gallery.test.js
// Real crowd geometry and instance attributes; GPU shading is browser evidence.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Group} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildGallery} from "../src/gallery.js";
import {createMatch,step} from "../src/simulation.js";
import {venues} from "../src/league.js";
import {studio} from "../src/ultra.js";

async function gallery() {
  const bytes=await readFile(new URL("../public/characters/crowd.611818cc7545.glb",import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  const group=new Group(),deck=buildGallery(group,scene,venues.dome,"dome");
  const batches=group.children.filter(c=>c.isInstancedMesh && c.geometry.hasAttribute("fanAngles"));
  return {deck,batches,group};
}
const snapshot=batches=>batches.map(b=>({count:b.count,matrix:Array.from(b.instanceMatrix.array),
  angles:Array.from(b.geometry.attributes.fanAngles.array),forward:Array.from(b.geometry.attributes.fanForward.array),
  body:Array.from(b.geometry.attributes.fanBody.array)}));

test("real gallery batches retain personal outcome responses in full and compact modes",async()=>{
  const {deck,batches}=await gallery();
  try {
    const m=createMatch({rules:39,ids:["chad","dale"],seed:739,opening:"pocket",closeStart:true});
    for(let tick=0;tick<65;tick++)step(m,[tick===12?{act:"kick",pressId:1}:{},{guard:true}]);
    const event=m.events.find(e=>e.type==="block");assert.ok(event);
    const original=structuredClone(m);
    deck.draw(m,.3,false,event,false);
    const full=deck.review();
    assert.ok(full.activeInstances>100);assert.ok(full.reacting>0);
    assert.ok(full.moods.applaud>0 && full.moods.frustration>0);
    assert.ok(full.samples.length>0 && full.samples.length<=8);
    const first=snapshot(batches);
    deck.draw({...m,tick:1,events:[]},0,false,null,false);
    deck.draw(m,.3,false,event,false);
    assert.deepEqual(snapshot(batches),first,"revisiting a frame restores all actual instance attributes");
    assert.deepEqual(deck.review(),full);
    deck.draw(m,.3,false,event,true);
    const compact=deck.review();
    assert.ok(compact.activeInstances>0 && compact.activeInstances<full.activeInstances);
    assert.ok(compact.moods.applaud>0 && compact.moods.frustration>0);
    assert.ok(snapshot(batches).every(b=>[...b.matrix,...b.angles,...b.forward,...b.body].every(Number.isFinite)));
    assert.deepEqual(m,original);
    compact.samples[0].favorite=99;
    assert.notEqual(deck.review().samples[0].favorite,99,"review copies cannot change live seats");
  } finally {deck.release();}
});

test("reduced motion keeps real gallery poses still and crowd energy zero is respected",async()=>{
  const {deck,batches}=await gallery(),energy=studio.crowd;
  try {
    const m=createMatch({rules:39,seed:739});
    deck.draw(m,0,true,null,false);const still=snapshot(batches);
    deck.draw({...m,tick:500},0,true,null,false);
    assert.deepEqual(snapshot(batches),still);
    studio.crowd=0;
    deck.draw({...m,tick:10},.9,false,null,false);const off=snapshot(batches);
    deck.draw({...m,tick:500},.9,false,null,false);
    assert.deepEqual(snapshot(batches),off);assert.equal(deck.review().reacting,0);
  } finally {studio.crowd=energy;deck.release();}
});
