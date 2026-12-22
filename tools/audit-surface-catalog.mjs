// tools/audit-surface-catalog.mjs
// Exercise the renderer separately from the command probes. Assigning a staged
// action cannot establish that an input reaches that action in a live match.
import assert from 'node:assert/strict';
import {currentCatalog} from './combat-motion-review.mjs';
import {probeRoutes,probeMatDefenses} from './combat-route-probes.mjs';
import {routes,route,resolution} from './ringside-routes.mjs';
import {preload,fittedActor} from './grip-continuity.mjs';
import {measureCloth} from './cloth-intersections.mjs';
import {poseCard} from '../src/ensemble.js';
import {stageContact} from './surface-poses.mjs';

const probes=[...probeRoutes(),...probeMatDefenses()];
for(const [kind,verb] of routes)for(const seat of [0,1]){
  const run=route(kind,verb,seat);
  const events=resolution(run);
  assert.equal(events.length,1);
  probes.push({id:run.id,seat,type:events[0].type,comparison:events[0].move??events[0].moveId??'event'});
}
const ids=['holly_claw','mondo'];
await preload(ids);
const selected=new Set(process.argv.slice(2).filter(x=>!x.startsWith('--')));
const catalog=currentCatalog();
const shard=Number(process.env.SHARD??0),n=Number(process.env.SHARDS??1);
assert.ok(Number.isInteger(n)&&Number.isInteger(shard)&&shard>=0&&shard<n);
for(const id of selected)assert.ok(catalog.has(id),'Unknown move '+id);
let index=0;
for(const row of catalog.values()){
  if(index++%n!==shard)continue;
  const {id,category}=row;
  if(process.argv.includes("--kicks")&&row.binding!=="kick")continue;
  if(selected.size&&!selected.has(id))continue;
  const {mode,ages,sample}=stageContact(row,ids,process.argv.includes("--dense"));
  // Never let the preceding move influence a new match's pose history.
  const actors=ids.map(fittedActor);
  try{
    const samples=[];
    for(const age of ages){
      const m=sample(age);
      poseCard(actors,m);
      for(const actor of actors)for(const bone of Object.values(actor.bones))
        assert.ok(bone.matrixWorld.elements.every(Number.isFinite),id);
      samples.push({age,...measureCloth(actors)});
    }
    console.log(JSON.stringify({id,category,mode,probes:probes.filter(p=>p.id===id).map(p=>[p.seat,p.type,p.comparison??p.action??null]),samples}));
  }finally{for(const actor of actors)actor.release();}
}
