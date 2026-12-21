import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {strikeCases,strikeWindows,strikeCaseKey,firstStrikeCases,rigSample,articulationFrom} from '../tools/standing-strike-audit.mjs';
import art from '../src/data/visuals.json' with {type:'json'};

const ids=['chad','dale'];
const sources=Promise.all(ids.map(async id=>{
 const bytes=await readFile(new URL('../public'+art.fighters[id].model,import.meta.url));
 const loader=new GLTFLoader().register(()=>({name:'geometry-only',loadTexture:()=>Promise.resolve(null)}));
 return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}));
const windows=strikeWindows();
test('four standing strike batches cover 114 unique move IDs with no overlap',()=>{
 assert.equal(new Set(strikeCases.filter(c=>c.batch==='original').map(c=>c.move)).size,20);
 assert.equal(new Set(strikeCases.filter(c=>c.batch==='next50').map(c=>c.move)).size,50);
 assert.equal(new Set(strikeCases.filter(c=>c.batch==='next24').map(c=>c.move)).size,24);
 assert.equal(new Set(strikeCases.filter(c=>c.batch==='batch4').map(c=>c.move)).size,20);
 assert.equal(new Set(strikeCases.map(c=>c.move)).size,114);
 assert.equal(windows.size,strikeCases.length);
});
test('a selected browser batch cannot quietly qualify zero or foreign moves',()=>{
 assert.equal(firstStrikeCases('next50').length,50);
 assert.equal(firstStrikeCases('next50',['reed_palm','reed_palm']).length,1);
 assert.throws(()=>firstStrikeCases('next50',['jab']),/not in batch/);
 assert.throws(()=>firstStrikeCases('typo'),/Unknown standing-strike batch/);
});
for(const c of strikeCases)
test(`${c.move} seed ${c.seed} tick ${c.tick}: named action and receiver articulation (seat ${c.slot+1})`,async()=>{
 const win=windows.get(strikeCaseKey(c)),target=1-c.slot;
 const hit=win.get(c.tick),before=win.get(c.tick-1);
 const author=hit.events.filter(e=>e.t===c.tick&&e.attacker===c.slot&&e.defender===target&&e.outcome==='hit');
 assert.equal(author.length,1);
 const [event]=author,p=hit.players[target],a=before.players[c.slot];
 assert.equal(event.move,c.move);
 assert.equal(event.zone,c.zone);
 assert.equal(p.mode,c.mode);assert.equal(before.players[target].mode,'ready');
 assert.ok(p.hp<before.players[target].hp&&event.loss>0);
 assert.equal(a.action,c.move);assert.ok(Number.isSafeInteger(a.actionInstance));
 const actionFrames=[...win].filter(([t,m])=>t<=event.t&&m.players[c.slot].actionInstance===a.actionInstance&&m.players[c.slot].action===c.move);
 assert.ok(actionFrames.length>=3);
 const nextHit=[...win].find(([t,m])=>t>event.t&&m.events.some(e=>e.t===t&&e.defender===target&&e.outcome==='hit'))?.[0];
 const controlledEnd=Math.min(event.t+15,(nextHit??Infinity)-1);
 assert.ok(controlledEnd>=event.t+3);
 const models=await sources,actors=ids.map((id,i)=>buildActor(id,models[i]));
 try{
  const poses=new Map();
  for(const [tick,state] of win){
   if(tick<actionFrames[0][0]||tick>controlledEnd)continue;
   poseCard(actors,state);
   if(c.batch!=='original'&&tick===event.t)
    assert.ok(actors[c.slot].fittedStrike,'the attacking limb must enter the contact solver on the named hit tick');
   if(c.mode==='down'&&tick===event.t){
    assert.ok(actors[c.slot].fittedStrike,'the exact knockdown tick still owns the impact fit');
    const dry=structuredClone(state);
    dry.events=dry.events.filter(e=>e.n!==event.n);
    const controls=ids.map((id,i)=>buildActor(id,models[i]));
    try{
     poseCard(controls,dry);
     assert.equal(controls[c.slot].fittedStrike,null,'a downed receiver alone must not attract a strike');
    }finally{for(const actor of controls)actor.dispose?.();}
   }
   const samples=actors.map(rigSample);
   assert.ok(samples.every(sample=>Object.values(sample).flat().every(Number.isFinite)));
   poses.set(tick,samples);
  }
  const source=actionFrames.map(([t])=>poses.get(t)[c.slot]);
  const receive=[...poses].filter(([t])=>t>event.t).map(([,s])=>s[target]);
  const sourceMm=Math.round(1000*articulationFrom(source[0],source.slice(1)));
  const receiveMm=Math.round(1000*articulationFrom(poses.get(event.t-1)[target],receive));
  assert.ok(sourceMm>=55,`contact receipt without articulated attack: ${sourceMm} mm`);
  assert.ok(receiveMm>=45,`damage record without articulated receiver: ${receiveMm} mm`);
 }finally{for(const actor of actors)actor.dispose?.();}
});
