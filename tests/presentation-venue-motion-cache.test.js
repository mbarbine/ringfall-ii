// tests/presentation-venue-motion-cache.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {liveVenue} from "../src/venue-live.js";
import {crowdHeat} from "../src/crowd.js";

function fixture(reduced=false){
  const context={font:"10px sans-serif",fillRect(){},beginPath(){},moveTo(){},lineTo(){},fill(){},
    measureText(text){return {width:text.length*10};},fillText(){}};
  const map={image:{getContext:()=>context}};
  const colors=[];
  const arena={venueId:"dome",houseBoard:{material:{map},userData:{}},key:{},rim:{},
    minimizeMotion:{matches:reduced},truss:{color:{setRGB(...rgb){colors.push(rgb);}}},halo:{}};
  const m={options:{venue:"dome",seed:17},tick:120,players:[{id:"chad"},{id:"dale"}],
    objects:[{kind:"lampLeft",brokenAt:106},{kind:"lampRight",brokenAt:93}],
    events:[{n:1,t:120,type:"throw",slot:0,target:1,outcome:"hit",damage:12}]};
  return {arena,m,colors};
}
function snapshot(arena,colors){
  return {key:arena.key.intensity,rim:arena.rim.intensity,rgb:colors.at(-1),halo:arena.halo.opacity};
}
function expected(m,reduced){
  const heat=reduced?0:crowdHeat(m.events,m.tick)/100,cheer=heat*heat;
  const fade=kind=>{const at=m.objects.find(o=>o.kind===kind)?.brokenAt;return at==null?0:Math.min(1,Math.max(0,(m.tick-at)/27));};
  return {key:3.1-fade("lampLeft")*.97+.21*heat,rim:2.8-fade("lampRight")*1.36+.67*cheer,
    rgb:[1-.19*cheer,.75+.14*cheer,.46+.52*cheer],halo:.64+.36*heat};
}

test("paused-tick reduced-motion change immediately removes crowd-driven light modulation",()=>{
  const {arena,m,colors}=fixture();
  assert.ok(crowdHeat(m.events,m.tick)>0);
  liveVenue(arena,m);
  assert.deepEqual(snapshot(arena,colors),expected(m,false));
  const normal=snapshot(arena,colors),line=arena.houseBoard.userData.line;
  arena.minimizeMotion.matches=true;
  liveVenue(arena,m);
  assert.deepEqual(snapshot(arena,colors),expected(m,true));
  assert.notDeepEqual(snapshot(arena,colors),normal);
  assert.equal(arena.houseBoard.userData.line,line);
  assert.equal(arena.houseBoard.userData.signagePaints,1);
});

test("restoring full motion at the same tick restores the exact lighting",()=>{
  const {arena,m,colors}=fixture(true);
  liveVenue(arena,m);
  assert.deepEqual(snapshot(arena,colors),expected(m,true));
  arena.minimizeMotion={matches:false};
  liveVenue(arena,m);
  assert.deepEqual(snapshot(arena,colors),expected(m,false));
  assert.equal(arena.houseBoard.userData.signagePaints,1);
});

test("unchanged motion and tick retain the cache; tick and object changes still refresh it",()=>{
  const {arena,m,colors}=fixture();
  liveVenue(arena,m);
  for(let i=0;i<120;i++)liveVenue(arena,m);
  assert.equal(colors.length,1);
  m.tick++;
  liveVenue(arena,m);
  assert.equal(colors.length,2);
  assert.deepEqual(snapshot(arena,colors),expected(m,false));
  m.objects=[];
  liveVenue(arena,m);
  assert.equal(colors.length,3);
  assert.deepEqual(snapshot(arena,colors),expected(m,false));
  assert.equal(arena.houseBoard.userData.signagePaints,1);
});
