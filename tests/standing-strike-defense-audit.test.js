import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {rigSample,articulationFrom,standingStrikeBatches} from '../tools/standing-strike-audit.mjs';
import {defenseCases,defenseBaselines,defenseWindow,matchingStrike,standingDefenseBatches} from '../tools/standing-strike-defense-audit.mjs';
import art from '../src/data/visuals.json' with {type:'json'};

const ids=['chad','dale'];
const models=Promise.all(ids.map(async id=>{
 const bytes=await readFile(new URL('../public'+art.fighters[id].model,import.meta.url));
 const loader=new GLTFLoader().register(()=>({name:'geometry-only',loadTexture:()=>Promise.resolve(null)}));
 return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}));
const baselines=defenseBaselines();

test('all audited batches have one actual guard and miss fixture per move',()=>{
 for(const batch of Object.keys(standingDefenseBatches))for(const kind of ['guard','miss'])
  assert.deepEqual(defenseCases.filter(c=>c.batch===batch&&c.kind===kind).map(c=>c.move).sort(),
   Object.keys(standingStrikeBatches[batch]).sort());
});

test('defense proof rejects a repeated move or a spent attack as its clean twin',()=>{
 const c=defenseCases[0];
 for(const mutate of [p=>{p.actionInstance++;},p=>{p.hit=true;}]){
  const map=defenseBaselines([c]);
  const from=[...map.values()][0].get(c.start).players[c.slot];
  mutate(from);
  assert.throws(()=>defenseWindow(c,map),/same unresolved attack/);
 }
 assert.throws(()=>defenseWindow({...c,start:c.tick},defenseBaselines([c])),/same unresolved attack/);
});

for(const c of defenseCases)test(`${c.move} ${c.kind}: outcome and both fitted rigs`,async()=>{
 const {frames,record,instance,hit,first}=defenseWindow(c,baselines);
 const target=1-c.slot,rewind=frames.get(first),before=frames.get(record.t-1),resolved=frames.get(record.t);
 assert.equal(before.players[c.slot].actionInstance,instance);
 assert.equal(record.defender,target);
 const hitHP=resolved.players[target].hp;
 assert.ok(resolved.players[target].mode!=='down');
 const recs=[...frames].flatMap(([t,m])=>m.events.filter(e=>e.t===t&&e.t>first&&matchingStrike(e,c)));
 assert.equal(recs.length,1);
 if(['batch5','batch6'].includes(c.batch)&&rewind.players[c.slot].combo?.code){
  assert.equal(resolved.players[c.slot].combo,null,'a guarded or missed link cannot keep an old confirmed prefix');
  assert.ok(!resolved.events.some(e=>e.t===record.t&&e.slot===c.slot&&e.type==='combo'));
 }
 if(c.kind==='guard'){
  assert.ok(record.type==='block'||record.type==='parry');
  assert.equal(record.outcome,'block');
  assert.ok(record.loss>=0&&record.loss<hit.loss,'a blocked hit must cost less health than its untreated twin');
  assert.equal(resolved.players[target].guardContact?.t,record.t);
 }else{
  assert.equal(record.type,'miss');assert.equal(record.loss,0);
  assert.equal(hitHP,rewind.players[target].hp);
  assert.ok(![...frames].some(([t,m])=>t>first&&m.players[target].reaction?.t===t),
   'an evading defender cannot sell a nonexistent impact');
 }
 const assets=await models,actors=ids.map((id,i)=>buildActor(id,assets[i]));
 try{
  const posed=[];
  for(const [tick,m] of frames){
   if(tick<first-3||tick>record.t+12)continue;
   poseCard(actors,m);
   const pair=actors.map(rigSample);
   assert.ok(pair.every(s=>Object.values(s).flat().every(Number.isFinite)));
   posed.push({tick,pair,active:m.players[c.slot].actionInstance===instance&&m.players[c.slot].action===c.move});
  }
  const active=posed.filter(p=>p.active);
  assert.ok(active.length>=3);
  const source=articulationFrom(active[0].pair[c.slot],active.slice(1).map(p=>p.pair[c.slot]));
  const receive=articulationFrom(posed.find(p=>p.tick===first).pair[target],
   posed.filter(p=>p.tick>first).map(p=>p.pair[target]));
  assert.ok(source>=.045,`unreadable attacker travel: ${(source*1000).toFixed()} mm`);
  assert.ok(receive>=.045,`unreadable defender travel: ${(receive*1000).toFixed()} mm`);
 }finally{for(const a of actors)a.dispose?.();}
});
