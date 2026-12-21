import {standingAuditBatches} from '../tools/standing-strike-batch-index.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {rigSample,articulationFrom} from '../tools/standing-strike-audit.mjs';
import {defenseBaselines,defenseWindow} from '../tools/standing-strike-defense-audit.mjs';
import {namedChains,linkedChains,chainCoveredMoves,chainWindows} from '../tools/standing-strike-chain-audit.mjs';
import art from '../src/data/visuals.json' with {type:'json'};

const ids=['chad','dale'];
const models=Promise.all(ids.map(async id=>{
 const bytes=await readFile(new URL('../public'+art.fighters[id].model,import.meta.url));
 const loader=new GLTFLoader().register(()=>({name:'geometry-only',loadTexture:()=>Promise.resolve(null)}));
 return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}));
const chains=[...namedChains,...linkedChains],windows=chainWindows(chains);

test('combo fixtures include all audited batches, not just finishers',()=>{
 const required=[];
 for(const [batch,b] of Object.entries(standingAuditBatches)){
  if(!b.defense)continue;
  assert.deepEqual(Object.keys(b.links).sort(),Object.keys(b.hits).sort(),batch);
  assert.ok(namedChains.some(c=>c.batch===batch),batch);
  required.push(...Object.keys(b.hits));
 }
 assert.equal(namedChains.filter(c=>c.batch==='next50').length,12);
 assert.deepEqual([...chainCoveredMoves].sort(),required.sort());
});
for(const c of chains)
test(`linked play ${c.id}: ${c.moves.map(m=>m.move).join(' → ')}`,async()=>{
 const seen=new Set(),w=windows.get(c.id),target=1-c.slot;
 const assets=await models;
 for(const [ordinal,part] of c.moves.entries()){
  const sim=w.get(part.t),prior=w.get(part.t-1);
  const received=sim.events.filter(e=>e.t===part.t&&e.attacker===c.slot&&e.defender===target&&e.outcome==='hit'&&e.move===part.move);
  assert.equal(received.length,1);
  assert.equal(prior.players[c.slot].action,part.move);
  assert.equal(prior.players[c.slot].actionInstance,part.instance);
  assert.equal(prior.players[c.slot].strikeKey,part.key);
  assert.ok(!seen.has(part.instance));seen.add(part.instance);
  assert.equal(sim.players[c.slot].combo?.code,part.code);
  assert.ok(sim.players[target].hp<prior.players[target].hp);
  if(ordinal>0){
   const last=c.moves[ordinal-1];
   assert.equal(part.code,last.code+part.key);
   assert.ok(part.t>last.t&&part.t-last.t<=96);
  }
  const actors=ids.map((id,i)=>buildActor(id,assets[i]));
  try{
   const attack=[],defend=[],before=[];
   for(const [t,m] of w){
    if(t<part.t-22||t>Math.min(part.t+8,(c.moves[ordinal+1]?.t??Infinity)-1))continue;
    poseCard(actors,m);
    const a=rigSample(actors[c.slot]),b=rigSample(actors[target]);
    assert.ok([a,b].every(s=>Object.values(s).flat().every(Number.isFinite)));
    if(m.players[c.slot].actionInstance===part.instance&&t<=part.t)attack.push(a);
    if(t===part.t-1)before.push(b);
    if(t>part.t)defend.push(b);
   }
   assert.ok(attack.length>=3);
   assert.ok(articulationFrom(attack[0],attack.slice(1))>=.045,`no visible attack for ${part.move}`);
   assert.ok(articulationFrom(before[0],defend)>=.035,`no receiver response for ${part.move}`);
  }finally{for(const actor of actors)actor.dispose?.();}
 }
 if(c.combo){
  const e=w.get(c.t).events.find(e=>e.t===c.t&&e.slot===c.slot&&e.target===target&&e.type==='combo');
  assert.equal(e?.label,c.combo);
  assert.equal(c.moves.map(m=>m.key).join(''),c.code);
 }
});

const opener={move:'front_kick',seed:9,tick:2495,slot:0,x:0,z:0};
const interruption=[
 {...opener,kind:'guard',start:2481,input:'guard',type:'block',outcome:'block'},
 {...opener,kind:'miss',start:2484,input:'dodge',type:'miss',outcome:'evade'},
];
for(const c of interruption)test(`One-Two Boot: a ${c.kind} finisher cannot spend the confirmed PP link`,()=>{
 const {frames,record,first}=defenseWindow(c,defenseBaselines(interruption));
 assert.equal(frames.get(first).players[0].combo?.code,'PP');
 assert.equal(frames.get(record.t).players[0].combo,null);
 assert.ok(![...frames].some(([t,m])=>t>=first&&m.events.some(e=>e.t===t&&e.type==='combo'&&e.slot===0)));
});

const leap={move:'jumping_front_kick',seed:57,tick:486,slot:0,start:471,x:0,z:0};
const deniedLeap=[
 {...leap,kind:'guard',input:'guard',type:'block',outcome:'block'},
 {...leap,kind:'miss',input:'dodge',type:'miss',outcome:'short'},
];
for(const c of deniedLeap)test(`Leaping Piston Boot: a ${c.kind} on the finisher cannot complete PKK`,()=>{
 const {frames,record,first}=defenseWindow(c,defenseBaselines(deniedLeap));
 assert.equal(frames.get(first).players[0].combo?.code,'PK');
 assert.equal(frames.get(record.t).players[0].combo,null);
 assert.ok(![...frames].some(([t,m])=>t>=first&&m.events.some(e=>e.t===t&&e.type==='combo'&&e.slot===0)));
});

const wizard={move:'shining_wizard_kick',seed:42,tick:2074,slot:1,x:0,z:0};
const deniedWizard=[
 {...wizard,kind:'guard',start:2059,input:'guard',type:'block',outcome:'block'},
 {...wizard,kind:'miss',start:2069,input:'dodge',type:'miss',outcome:'evade'},
];
for(const c of deniedWizard)test(`Shining Wizard Rush: a ${c.kind} on the finisher cannot complete PPPK`,()=>{
 const {frames,record,first}=defenseWindow(c,defenseBaselines(deniedWizard));
 assert.equal(frames.get(first).players[c.slot].combo?.code,'PPP');
 assert.equal(frames.get(record.t).players[c.slot].combo,null);
 assert.ok(![...frames].some(([t,m])=>t>=first&&m.events.some(e=>e.t===t&&e.type==='combo'&&e.slot===c.slot)));
});
