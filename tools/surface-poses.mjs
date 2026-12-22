// tools/surface-poses.mjs
import assert from 'node:assert/strict';
import {createMatch} from '../src/simulation.js';
import {moves} from '../src/league.js';
import {actions} from '../src/mat-exchange.js';
import {meshPolicy} from '../src/support-map.js';

// Use identical times and stage positions for geometry and browser review.
export function stageContact({id,throwTicks},ids,dense=false){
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
  const first=Math.max(0,contact-3);
  const ages=dense?Array.from({length:contact+4-first},(_,i)=>first+i):[first,contact,contact+3];
  return {mode,ages,sample(age){
    m.tick=a.age=b.age=age;
    return m;
  }};
}
