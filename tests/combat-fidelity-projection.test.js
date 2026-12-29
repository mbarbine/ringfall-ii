// tests/combat-fidelity-projection.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {createMatch,step} from '../src/simulation.js';
import {Highlight,packFrame,readFrame,sampleFrame} from '../src/broadcast.js';
import {combatPresentationFrame} from '../src/combat-presentation.js';
import {moveAt} from '../src/league.js';
import art from '../src/data/visuals.json' with {type:'json'};

function play(ids=['chelsea','atlas'],seat=0,outcome='hit'){
 const m=createMatch({ids,rules:39,seed:17}),range=outcome==='short'?3.5:1.35;
 Object.assign(m.players[0],{x:-range/2,z:0,angle:Math.PI/2});
 Object.assign(m.players[1],{x:range/2,z:0,angle:-Math.PI/2});
 if(outcome==='down')Object.assign(m.players[1-seat],{hp:30,poise:0});
 const film=new Highlight(),frames=[structuredClone(m)],wireFrames=[];
 let wire=createMatch(m.options);
 for(let n=0;n<32;n++){
  step(m,{[seat]:n===0?{act:'punch',guard:true,z:-1,pressId:1}:{},
   [1-seat]:outcome==='block'?{guard:true}:
    outcome==='evade'&&n===6?{act:'dodge',z:1,pressId:2}:{}});
  const packet=JSON.parse(JSON.stringify(packFrame(m,wire.serial??0)));
  assert.equal(packet.p[0].length,91,'the compact wire row stays compatible');
  wire=readFrame(wire,packet);
  frames.push(structuredClone(m));wireFrames.push(wire);film.record(m);
 }
 const result=m.events.find(e=>e.attacker===seat&&e.move==='high_punch'&&e.outcome);
 assert.ok(result,'the ordinary press resolves');
 assert.equal(result.outcome,outcome==='down'?'hit':outcome);
 return {frames,wireFrames,replayFrames:film.history,result};
}

test('a visible clean strike restores only renderer context for wire, replay and sparse samples',()=>{
 for(const seat of [0,1]){
  const {frames,wireFrames,replayFrames,result}=play(undefined,seat);
  const authority=frames[result.t],after=frames.at(-1);
  assert.equal(after.players[seat].mode,'ready','the sparse endpoints contain a complete unseen attempt');
  assert.equal(authority.players[seat].confirmed,true);
  assert.equal(combatPresentationFrame(authority),authority,'unchanged authority needs no copy');
  const views=[wireFrames[result.t-1],replayFrames[result.t-1],
   sampleFrame(frames[0],after,result.t)];
  for(const view of views){
   assert.ok(!view.players[seat].confirmed,'the projection omits the clean-hit flag');
   const original=structuredClone(view),presented=combatPresentationFrame(view);
   assert.equal(presented.players[seat].confirmed,true);
   assert.equal(presented.players[seat].actionInstance,authority.players[seat].actionInstance);
   assert.equal(presented.players[seat].actionStartedAt,authority.players[seat].actionStartedAt);
   assert.equal(presented.players[1-seat],view.players[1-seat]);
   assert.equal(presented.events,view.events);
   assert.deepEqual(view,original,'posing cannot change authoritative or public state');
  }
  const early=sampleFrame(frames[0],after,result.t-.001);
  assert.equal(combatPresentationFrame(early),early,'a future hit cannot appear early');
  const local=sampleFrame(authority,frames[result.t+1],result.t+.5);
  assert.equal(local.players[seat].confirmed,true,'adjacent local interpolation already retains the hit');
  assert.equal(combatPresentationFrame(local),local);
 }
});

const invalidEvidence={
 'another attacker':m=>{m.events[0].attacker=1;},
 'another defender':m=>{m.events[0].defender=0;},
 'another move':m=>{m.events[0].move='jab';},
 'earlier action':m=>{m.events[0].t=m.players[0].actionStartedAt-1;},
 'future event':m=>{m.events[0].t=m.tick+1;},
 'different explicit instance':m=>{m.events[0].actionInstance=m.players[0].actionInstance+1;},
 'missing instance':m=>{delete m.players[0].actionInstance;},
 'missing start':m=>{delete m.players[0].actionStartedAt;},
 'newer action start':m=>{m.players[0].actionStart=m.tick; m.events[0].t--;},
 'mismatched transition':m=>{m.players[0].actionTransitions.at(-1).action='jab';},
 'unresolved attempt':m=>{m.players[0].hit=false;},
 'archived rules':m=>{m.version=38;},
};
for(const [label,alter] of Object.entries(invalidEvidence))test('contact context rejects '+label,()=>{
 const {wireFrames,result}=play();
 const frame=structuredClone(wireFrames[result.t-1]);
 frame.events=frame.events.filter(e=>e.outcome==='hit');
 frame.players[0].confirmed=false;
 alter(frame);
 assert.equal(combatPresentationFrame(frame),frame);
 assert.equal(frame.players[0].confirmed,false);
});

test('blocks, evades and misses never inherit a prior clean-hit correction',()=>{
 for(const outcome of ['block','evade','short'])for(const seat of [0,1]){
  const {wireFrames,result}=play(undefined,seat,outcome);
  const frame=wireFrames[result.t-1],original=structuredClone(frame);
  const presented=combatPresentationFrame(frame);
  assert.ok(!presented.players[seat].confirmed);
  assert.deepEqual(frame,original);
  if(outcome!=='short'){
   const stale=structuredClone(frame);stale.players[seat].confirmed=true;
   assert.equal(combatPresentationFrame(stale).players[seat].confirmed,false,
    'an interpolated prior clean hit cannot turn '+outcome+' into clean contact');
   assert.equal(stale.players[seat].confirmed,true,'only the renderer context changes');
  }
 }
});

test('ordinary jump-to-strike inputs retain the same visible confirmation in both seats',()=>{
 for(const seat of [0,1])for(const act of ['punch','kick'])for(const outcome of ['hit','block','evade','short']){
  const m=createMatch({ids:['chelsea','atlas'],rules:39,seed:17}),range=outcome==='short'?3.5:1.12;
  m.players[0].x=-range/2;m.players[1].x=range/2;
  step(m,{[seat]:{act:'jump',pressId:1},[1-seat]:{}});
  for(let n=0;n<8;n++)step(m,[{},{}]);
  step(m,{[seat]:{act,pressId:2},[1-seat]:{}});
  const striker=m.players[seat],move=moveAt(striker.action,m.version);
  assert.equal(move.category,'flight');assert.ok(striker.flight);
  const wind=Math.ceil(move.anticipationDuration*60);
  let seen=false;
  for(let n=0;n<wind+8;n++){
   const response=outcome==='block'?{guard:true}:
    outcome==='evade'&&n===wind-4?{act:'dodge',pressId:3}:{};
   step(m,{[seat]:{},[1-seat]:response});
   const event=m.events.find(e=>e.attacker===seat&&e.move===move.id&&e.outcome);
   if(!event)continue;
   assert.equal(event.outcome,outcome);
   const original=structuredClone(m),wire=readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));
   const presented=combatPresentationFrame(wire);
   assert.equal(!!presented.players[seat].confirmed,!!striker.confirmed);
   assert.equal(presented.players[1-seat].hp,m.players[1-seat].hp);
   assert.deepEqual(m,original);
   seen=true;break;
  }
  assert.ok(seen,`${seat}, ${act}, ${outcome}: an actual airborne attempt resolves`);
 }
});

const sources=new Map();
async function rig(id){
 const path=art.fighters[id].model;
 if(!sources.has(path)){
  const bytes=await readFile(new URL('../public'+path,import.meta.url));
  sources.set(path,(await new GLTFLoader().parseAsync(
   bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene);
 }
 return buildActor(id,sources.get(path));
}
function skinProbe(actor){
 const mesh=actor.surfaces[0].mesh,skin=mesh.geometry.attributes.skinIndex,
  weight=mesh.geometry.attributes.skinWeight,indices=[];
 for(const side of ['left','right']){
  const joint=mesh.skeleton.bones.indexOf(actor.bones[side+'Hand']),hand=[];
  for(let i=0;i<skin.count&&hand.length<12;i++)
   if([0,1,2,3].some(k=>skin.getComponent(i,k)===joint&&weight.getComponent(i,k)>.5))hand.push(i);
  assert.equal(hand.length,12);indices.push(...hand);
 }
 return ()=>{
  actor.root.updateMatrixWorld(true);mesh.skeleton.update();
  return indices.map(i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
 };
}

test('original height-mismatched skins keep the same strike and recoil in authority, wire and replay',async t=>{
 let cases=0,samples=0,maximumDifference=0;
 for(const ids of [['chelsea','atlas'],['sonny','dale']])for(const seat of [0,1]){
  const groups=await Promise.all(Array.from({length:3},()=>Promise.all(ids.map(rig))));
  try{
   const probes=groups.map(actors=>skinProbe(actors[seat]));
   for(const outcome of ['hit','down','block','evade','short']){
    const {frames,wireFrames,replayFrames,result}=play(ids,seat,outcome);
    if(outcome==='down')assert.equal(frames[result.t].players[1-seat].mode,'down');
    for(const actors of groups)poseCard(actors,frames[0]);
    for(let tick=1;tick<=result.t+7;tick++){
     const views=[frames[tick],wireFrames[tick-1],replayFrames[tick-1]];
     groups.forEach((actors,i)=>poseCard(actors,views[i]));
     if(![result.t,result.t+3,result.t+7].includes(tick))continue;
     const expected=probes[0]();
     for(const probe of probes.slice(1)){
      const actual=probe(),difference=Math.max(...actual.map((p,i)=>p.distanceTo(expected[i])));
      maximumDifference=Math.max(maximumDifference,difference);
      assert.ok(difference<1e-7,`${ids}, seat ${seat}, ${outcome}, tick ${tick}: skin differs by ${difference} m`);
      samples++;
     }
    }
    cases++;
   }
  }finally{groups.flat().forEach(actor=>actor.release());}
 }
 assert.equal(cases,20);
 t.diagnostic(JSON.stringify({cases,comparedSkinSamples:samples,
  maximumProjectionDifferenceM:maximumDifference,cpuFittedSkin:true,nativeGPU:false}));
});

test('fractional samples retain a genuine knockdown contact only within its first tick',async t=>{
 let samples=0,maximumBoundaryTravel=0;
 for(const ids of [['chelsea','atlas'],['sonny','dale']])for(const seat of [0,1]){
  const actors=await Promise.all(ids.map(rig));
  try{
   const {frames,wireFrames,replayFrames,result}=play(ids,seat,'down');
   const timelines=[frames, [frames[0],...wireFrames], [frames[0],...replayFrames]];
   for(const timeline of timelines){
    let boundary;
    for(const offset of [0,.001,.25,.5,.99,1]){
     // A cold seek cannot borrow a contact cached by a previously painted frame.
     poseCard(actors,frames[0]);
     const view=sampleFrame(timeline[result.t],timeline[result.t+2],result.t+offset);
     const original=structuredClone(view);
     poseCard(actors,view);
     const actor=actors[seat],hand=actor.contacts[actor.strikeSide<0?0:1].arm.tip
      .getWorldPosition(new Vector3());
     if(offset<1){
      assert.equal(actor.impactMark?.tick,view.tick,'the visible hit owns its contact fit');
      if(!offset)boundary=hand;
      if(offset===.001){
       const travel=hand.distanceTo(boundary);
       maximumBoundaryTravel=Math.max(maximumBoundaryTravel,travel);
       assert.ok(travel<.001,'a fractional tick cannot discard the fitted impact and jump the wrist');
      }
     }else assert.ok(!actor.impactMark,'the contact exception ends before the next tick');
     assert.deepEqual(view,original,'fractional presentation cannot change damage, events or authority');
     samples++;
    }
   }
   const source=sampleFrame(frames[result.t],frames[result.t+2],result.t+.5);
   for(const alter of [
    m=>{m.events[0].attacker=1-seat;},
    m=>{m.events[0].defender=seat;},
    m=>{m.events[0].move='jab';},
    m=>{m.events[0].outcome='block';},
    m=>{m.events[0].actionInstance=m.players[seat].actionInstance+1;},
    m=>{m.players[1-seat].reaction.t--;},
    m=>{m.players[seat].actionStartedAt=result.t+1;},
   ]){
    poseCard(actors,frames[0]);
    const view=structuredClone(source);alter(view);poseCard(actors,view);
    assert.ok(!actors[seat].impactMark,'another action, result or fall cannot borrow the fit');
   }
  }finally{actors.forEach(actor=>actor.release());}
 }
 t.diagnostic(JSON.stringify({fractionalProjectionSamples:samples,maximumBoundaryTravelM:maximumBoundaryTravel}));
});
