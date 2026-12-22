// tools/audit-surface-catalog.mjs
// Exercise the renderer separately from the command probes. Assigning a staged
// action cannot establish that an input reaches that action in a live match.
import assert from 'node:assert/strict';
import {currentCatalog} from './combat-motion-review.mjs';
import {probeRoutes,probeMatDefenses} from './combat-route-probes.mjs';
import {routes,route,resolution} from './ringside-routes.mjs';
import {preload,fittedActor} from './grip-continuity.mjs';
import {measureCloth} from './cloth-intersections.mjs';
import {createMatch} from '../src/simulation.js';
import {poseCard} from '../src/ensemble.js';
import {moves} from '../src/league.js';
import {actions} from '../src/mat-exchange.js';
import {meshPolicy} from '../src/support-map.js';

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
  const {id,category,throwTicks}=row;
  if(process.argv.includes("--kicks")&&row.binding!=="kick")continue;
  if(selected.size&&!selected.has(id))continue;
  const mat=actions[id],move=moves[id];
  const mode=mat?'mat':throwTicks?'throw':'attack';
  const contact=mat?.contact??(throwTicks?Math.round(.55*throwTicks):Math.ceil(move.anticipationDuration*60));
  const duration=mat?.end??throwTicks??Math.ceil(60*(move.anticipationDuration+move.activeDuration+move.recoveryDuration));
  assert.ok(Number.isFinite(contact+duration),id);
  const m=createMatch({ids,mode:'singles',venue:'turkey_dome',seed:17,traversal:meshPolicy});
  m.options.traversal=meshPolicy;
  const [a,b]=m.players;
  Object.assign(a,{mode,action:id,duration,target:1,x:0,z:0,angle:Math.PI/2,actionStartedAt:0});
  Object.assign(b,{mode:mat?'grounded':throwTicks?'thrown':'ready',target:0,x:throwTicks?.6:.94,z:0,angle:-Math.PI/2,duration,action:mat||throwTicks?id:null});
  // Never let the preceding move influence a new match's pose history.
  const actors=ids.map(fittedActor);
  try{
    const samples=[];
    for(const age of [Math.max(0,contact-3),contact,contact+3]){
      m.tick=a.age=b.age=age;
      poseCard(actors,m);
      for(const actor of actors)for(const bone of Object.values(actor.bones))
        assert.ok(bone.matrixWorld.elements.every(Number.isFinite),id);
      samples.push({age,...measureCloth(actors)});
    }
    console.log(JSON.stringify({id,category,mode,probes:probes.filter(p=>p.id===id).map(p=>[p.seat,p.type,p.comparison??p.action??null]),samples}));
  }finally{for(const actor of actors)actor.release();}
}
