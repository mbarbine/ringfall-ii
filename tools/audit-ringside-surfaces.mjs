// tools/audit-ringside-surfaces.mjs
import assert from 'node:assert/strict';
import {opening,routes,route,resolution} from './ringside-routes.mjs';
import {preload,fittedActor} from './grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';
import {measureCloth} from './cloth-intersections.mjs';
import {meshPolicy} from '../src/support-map.js';
import {equipmentPolicy} from '../src/held-combat.js';

const ids=['holly_claw','mondo'];
await preload(ids);
const selected=new Set(process.argv.slice(2)),seen=new Set();
for(const [kind,verb] of routes){
  const settings={ids,options:{equipmentPolicy,traversal:meshPolicy}};
  if(!kind)continue;
  // Approach from the open side. From the wall side these builds can miss.
  if(kind==='door'&&['leap','slam'].includes(verb))settings.angle=0;
  const {id}=opening(kind,verb,0,settings);
  if(selected.size&&!selected.has(id))continue;
  seen.add(id);
  for(const seat of [0,1]){
    const frames=new Map();
    const run=route(kind,verb,seat,{...settings,observe(m){
      frames.set(m.tick,structuredClone(m));
    }});
    const hits=resolution(run);
    assert.equal(hits.length,1,id);
    const tick=hits[0].t;
    const actors=run.m.players.map(f=>fittedActor(f.id));
    try{
      const samples=[];
      for(const t of [tick-3,tick,tick+3]){
        const m=frames.get(t);
        assert.equal(m.options.traversal,meshPolicy);
        const before=JSON.stringify(m);
        poseCard(actors,m);
        assert.equal(JSON.stringify(m),before);
        samples.push({t,...measureCloth(actors)});
      }
      console.log(JSON.stringify({id,seat,tick,kind,verb,samples}));
    }finally{actors.forEach(a=>a.release());}
  }
}
for(const id of selected)assert.ok(seen.has(id),'Unknown ringside route '+id);
