import test from "node:test";
import assert from "node:assert/strict";
import {cameraTrack,maxShots,sameCamera} from "../src/gpu-arena-cuts.js";

const buffer=()=>cameraTrack({first:120,through:600});
const orbit={yaw:-130,tilt:52,distance:3.6};

test("cut boundaries are absolute and trims preserve the shot already in progress",()=>{
 const track=buffer();
 assert.equal(track.at(120),track.at(600));
 assert.equal(track.canUndo,false);
 assert(track.split(410));assert(track.set(410,"3"));
 assert(track.split(270));assert(track.set(290,"orbit",orbit));
 assert.deepEqual(track.visible(200,510).map(s=>[s.start,s.end,s.angle]),
  [[200,269,"1"],[270,409,"orbit"],[410,510,"3"]]);
 assert.deepEqual(track.visible(274,410).map(s=>[s.start,s.end,s.angle]),[[274,409,"orbit"],[410,410,"3"]]);
 assert.equal(track.visible(411,500)[0].tick,410);
 assert.equal(track.size,3);
 assert.equal(track.join(200),false);
 assert(track.join(329));
 assert.equal(track.at(409).angle,"1");
 assert.equal(track.at(410).angle,"3");
 assert(track.undo());
 assert.deepEqual(track.at(409).orbit,orbit);
});

test("a late draw cannot skip a one-tick camera change or reverse the screen clock",()=>{
 const track=buffer();
 for(const t of [121,122,277,278,299,478,599])assert(track.split(t));
 let tick=120;
 const order=[];
 while(tick<600)order.push(tick=track.advance(tick,600));
 assert.deepEqual(order,[121,122,277,278,299,478,599,600]);
 assert.equal(track.advance(299,301),301);
 assert.equal(track.advance(299,299),299);
 assert.throws(()=>track.advance(299,298),/Reversed/);
 assert.throws(()=>track.advance(600,601),/Outside/);
});

test("camera edits are bounded, reversible and contain no booking or identity data",()=>{
 const track=buffer(),settings={...orbit,name:"private",fighter:90};
 assert(track.set(122,"orbit",settings));
 settings.yaw=0;
 assert.deepEqual(track.at(120),{tick:120,angle:"orbit",orbit});
 assert.equal(track.set(122,"orbit",orbit),false);
 assert(track.split(150));
 assert(sameCamera(track.at(122),track.at(150)));
 const change=track.visible(120,600);
 change.pop();change[0].angle="3";
 assert.throws(()=>{change[0].orbit.tilt=6;},TypeError);
 assert.equal(track.at(120).angle,"orbit");
 assert.equal(track.size,2);
 assert(track.set(150,"orbit",{...orbit,yaw:38}));
 assert(track.set(150,"orbit",{...orbit,yaw:9},true));
 assert(!sameCamera(track.at(122),track.at(150)));
 assert(track.undo());
 assert(sameCamera(track.at(122),track.at(150)));
 assert(track.undo());assert.equal(track.size,1);
 assert(track.undo());assert.equal(track.at(122).angle,"1");
 assert.equal(track.undo(),false);
 for(let i=0;i<50;i++)track.set(220,i%2?"2":"1");
 let n=0;while(track.undo())n++;
 assert.equal(n,16);
 for(let i=1;i<maxShots;i++)assert(track.split(120+i));
 assert.equal(track.split(204),false);
 assert.equal(track.size,maxShots);
 assert.equal(buffer().size,1);
});

test("invalid times, angles and free cameras leave the edit and undo history unchanged",()=>{
 for(const first of [-1,0,119,120.5,600,601])assert.throws(()=>cameraTrack({first,through:600}));
 const track=buffer();
 for(const t of [119,601,NaN,Infinity,"150",170.5]){
  assert.throws(()=>track.split(t));assert.throws(()=>track.at(t));
  assert.throws(()=>track.join(t));assert.throws(()=>track.set(t,"1"));
 }
 assert.equal(track.split(120),false);assert.equal(track.split(600),false);
 assert.throws(()=>track.visible(600,600));
 for(const angle of ["-1","5","full",1,"__proto__",null])assert.throws(()=>track.set(121,angle));
 for(const change of [{tilt:0},{tilt:79},{distance:1.9},{distance:14.1},{yaw:-181},{yaw:181},
  {tilt:Infinity},{yaw:NaN},{distance:"5"}])assert.throws(()=>track.set(130,"orbit",{...orbit,...change}));
 assert.equal(track.size,1);assert.equal(track.canUndo,false);
});
