// tests/presentation-venue-event-cache.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Isolate the venue cache from the renderer, text layout and crowd classifier.
// The actual venue module runs unchanged; the deterministic heat collaborator
// models an observed contact, and the board's broadcast stays unchanged.
const venueURL=new URL('../src/venue-live.js',import.meta.url).href;
const source={
  './crowd.js': `export function crowdHeat(events,tick){return Math.min(100,events.reduce((sum,event)=>sum+(event.t<=tick&&event.outcome==='hit'?13:0),0));}`,
  './league.js': `export const venues={dome:{accent:0xcba875}};`,
  './arena-signage.js': `export const arenaSignage=()=>({kind:'venue',title:'DOME',sub:'FIGHT NIGHT',venue:'FRONT ROYAL',priority:0,count:null});`,
  './signage-type.js': `export const fitSignageLine=(_g,text)=>text;`,
};
const hook=registerHooks({resolve(specifier,context,nextResolve){
  if(context.parentURL===venueURL&&Object.hasOwn(source,specifier))
    return {url:'data:text/javascript,'+encodeURIComponent(source[specifier]),shortCircuit:true};
  return nextResolve(specifier,context);
}});
let liveVenue;
try { ({liveVenue}=await import(venueURL)); } finally { hook.deregister(); }

const contact=(n,outcome='hit')=>({n,t:120,type:'throw',slot:0,target:1,outcome,damage:12});
function fixture(events=[],reduced=false){
  const g={fillRect(){},beginPath(){},moveTo(){},lineTo(){},fill(){}};
  const map={image:{getContext:()=>g}};
  const colors=[];
  const arena={venueId:'dome',houseBoard:{material:{map},userData:{}},key:{},rim:{},
    minimizeMotion:{matches:reduced},truss:{color:{setRGB(...rgb){colors.push(rgb);}}},halo:{}};
  const m={options:{venue:'dome'},tick:120,objects:[],events};
  return {arena,m,colors};
}
function read(arena,colors){return {key:arena.key.intensity,rim:arena.rim.intensity,rgb:colors.at(-1),halo:arena.halo.opacity};}
function expected(h){const heat=h/100,cheer=heat*heat;return {key:3.1+.21*heat,rim:2.8+.67*cheer,
  rgb:[1-.19*cheer,.75+.14*cheer,.46+.52*cheer],halo:.64+.36*heat};}

// Simulation emit() appends a receipt and shifts the head above 24 entries.
// Same tick and same objects are not sufficient to identify the light input.
test('same-tick append refreshes crowd lighting without repainting the board',()=>{
  const {arena,m,colors}=fixture();
  liveVenue(arena,m);assert.deepEqual(read(arena,colors),expected(0));
  m.events.push(contact(1));liveVenue(arena,m);
  assert.deepEqual(read(arena,colors),expected(13));
  assert.equal(arena.houseBoard.userData.signagePaints,1);
});
test('native rolling 24-receipt window refreshes even when array length is unchanged',()=>{
  const events=Array.from({length:24},(_,i)=>contact(i+1,'miss'));
  const {arena,m,colors}=fixture(events);
  liveVenue(arena,m);m.events.push(contact(25));m.events.shift();
  assert.equal(m.events.length,24);assert.equal(m.events,events);
  liveVenue(arena,m);assert.deepEqual(read(arena,colors),expected(13));
});
test('same-tick replacement and truncation discard stale light modulation',()=>{
  const {arena,m,colors}=fixture([contact(1),contact(2)]);
  liveVenue(arena,m);assert.deepEqual(read(arena,colors),expected(26));
  m.events=[contact(1,'miss'),contact(2,'miss')];liveVenue(arena,m);
  assert.deepEqual(read(arena,colors),expected(0));
  m.events=[contact(3),contact(4)];liveVenue(arena,m);
  assert.deepEqual(read(arena,colors),expected(26));
  m.events.pop();liveVenue(arena,m);assert.deepEqual(read(arena,colors),expected(13));
});
test('same-length tail replacement refreshes a corrected receipt',()=>{
  const {arena,m,colors}=fixture([contact(1)]);
  liveVenue(arena,m);m.events[0]=contact(1,'miss');liveVenue(arena,m);
  assert.deepEqual(read(arena,colors),expected(0));
});
test('unchanged paused frame retains existing no-write cache',()=>{
  const {arena,m,colors}=fixture([contact(1)]);
  liveVenue(arena,m);for(let i=0;i<120;i++)liveVenue(arena,m);
  assert.equal(colors.length,1);assert.deepEqual(read(arena,colors),expected(13));
  assert.equal(arena.houseBoard.userData.signagePaints,1);
});
test('reduced motion ignores event churn and restores current heat on toggle',()=>{
  const {arena,m,colors}=fixture([],true);
  liveVenue(arena,m);m.events.push(contact(1));liveVenue(arena,m);
  assert.equal(colors.length,1);assert.deepEqual(read(arena,colors),expected(0));
  arena.minimizeMotion.matches=false;liveVenue(arena,m);
  assert.deepEqual(read(arena,colors),expected(13));
  arena.minimizeMotion.matches=true;liveVenue(arena,m);
  assert.deepEqual(read(arena,colors),expected(0));
});
test('tick and fixture changes keep their original invalidation semantics',()=>{
  const {arena,m,colors}=fixture([contact(1)]);
  liveVenue(arena,m);m.tick++;liveVenue(arena,m);
  assert.equal(colors.length,2);m.objects=[];liveVenue(arena,m);
  assert.equal(colors.length,3);assert.deepEqual(read(arena,colors),expected(13));
});
