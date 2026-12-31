// tools/combat-fitted-review.mjs
// Replay each successful command probe through the shipping two-body pose solver.
// Keep these samples separate from the historical roster and its proxy groups.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {Vector3} from 'three';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from './grip-continuity.mjs';
import {probeRoutes,probeMatDefenses} from './combat-route-probes.mjs';
import {routes,route,resolution,describe} from './ringside-routes.mjs';
import {packSample} from './combat-motion-review.mjs';
import {collections,compareCollection,sidecar} from './combat-fit-reference.mjs';
import {checkGuardRecovery} from './combat-guard-reference.mjs';
import {jointOrder,restoreComparisons,diagnoseFit} from './combat-fit-audit.mjs';

const directory=new URL('../docs/research/combat-atlas/',import.meta.url);
const bones=jointOrder;
const position=new Vector3();
const joints=actor=>bones.map(key=>actor.bones[key].getWorldPosition(position)
  .toArray().map(v=>Math.round(v*1000)));

function* ringsideRuns(){
  // Release each card after fitting. There is no need to retain the full
  // simulation history for every fixture at once.
  for(const [kind,verb] of routes)for(const seat of [0,1]){
    const frames=[];
    const run=route(kind,verb,seat,{observe:m=>frames.push(structuredClone(m))});
    const events=resolution(run);
    assert.equal(events.length,1,run.id);
    const [event]=events;
    const impact=['break','scenery-hit'].includes(event.type);
    const source=event.sourceMove??(event.type==='break'?
      run.m.events.find(e=>e.type==='throw' && e.outcome==='hit')?.move:run.id);
    assert.ok(source,run.id);
    const command=run.m.options.venue+' · '+describe(kind,verb);
    yield {id:run.id,seat,start:frames[0].tick,frames,observation:{id:run.id,seat,
      tick:event.t,path:command,type:impact?'impact':event.type,action:source}};
  }
}

function* baselineRuns(){
  // Run authority first, before loading rigs. No rendering or match mutation
  // can supply an event, change seat order or choose the end of a fixture.
  const runs=[];
  const observe=(id,seat,start)=>{
    const frames=[];
    runs.push({id,seat,start,frames});
    return m=>{frames.push(m)};
  };
  const observations=probeRoutes(observe).filter(o=>['action','impact','held','mat','alternative','other','apron'].includes(o.type));
  observations.push(...probeMatDefenses(observe));
  assert.equal(observations.length,runs.length);
  for(const [i,run] of runs.entries())yield {...run,observation:observations[i]};
}

async function collect(runs){
  const fitted=[];
  for(const {id:requested,seat,start,frames,observation} of runs){
    const {tick,path:command,type,comparison:id=requested,action=id,lag=0,inputTick,outcome}=observation;
    assert.deepEqual([requested,seat],[observation.id,observation.seat]);
    const contact=tick+lag;
    const actors=frames[0].players.map(f=>f.id);
    await preload(actors);
    const rigs=actors.map(fittedActor);
    try{
      const ready=frames.find(m=>m.tick>=contact && m.players[seat].mode==='ready')?.tick;
      assert.ok(ready && tick>=start,id);
      const end=Math.max(ready,contact+12);
      const ticks=[],poses=[];
      // Evaluate every tick for solver continuity. Store a short strip plus
      // the three frames around each event and the first ready frame.
      const stride=Math.max(1,Math.ceil((end-start)/18));
      for(const m of frames){
        if(m.tick>end)break;
        poseCard(rigs,m);
        if((m.tick-start)%stride && Math.abs(m.tick-tick)>1 && Math.abs(m.tick-contact)>1 &&
           m.tick!==inputTick && m.tick!==ready && m.tick!==end)continue;
        poses.push([joints(rigs[seat]),joints(rigs[1-seat])]);
        ticks.push(m.tick);
      }
      assert.equal(ticks.at(-1),end,id);
      assert.ok(ticks.includes(tick)&&ticks.includes(contact));
      const packed=packSample({id,context:'Input fixture',ticks,frames:poses});
      fitted.push({id,seat,pair:[actors[seat],actors[1-seat]],type,...(type==='other'?{comparedFor:requested}:{}),command,action,tick,contact,ready,...(outcome?{inputTick,outcome}:{}),ticks,...packed});
    }finally{for(const rig of rigs)rig.release()}
    frames.length=0;
  }
  return fitted;
}

const args=process.argv.slice(2);
assert.ok(args.length===1 && ['--check','--write','--diagnose'].includes(args[0]),'Use --check, --write or --diagnose');
const path=new URL('fitted-comparison.js',directory);
const archives=await Promise.all(collections.map(pin=>readFile(new URL(pin.file,directory),'utf8')));
const referenceRows=args[0]!=='--write'?restoreComparisons(await readFile(path,'utf8'),archives):null;
const groups=[];
for(const [i,source] of [baselineRuns,ringsideRuns].entries()){
  const pin=collections[i],rows=await collect(source());
  if(args[0]==='--diagnose'){
    const diagnosis=diagnoseFit(pin,referenceRows[i],rows);
    console.log(JSON.stringify(diagnosis));
    if(diagnosis.changedRows)process.exitCode=1;
    continue;
  }
  if(args[0]==='--check'&&pin===collections[1]){
    const result=checkGuardRecovery(referenceRows[i],rows);
    console.log('Ringside guard',JSON.stringify(result));
  }else groups.push(compareCollection(pin,archives[i],rows));
  console.log('Fitted runs',rows.length,'IDs',new Set(rows.map(r=>r.id)).size,'paired samples',rows.reduce((n,r)=>n+r.size,0));
}
// Writing is reserved for the exact original engine. Never generate the
// historical comparison from a later guard or from diagnostic output.
if(args[0]==='--write')await writeFile(path,sidecar(groups));
