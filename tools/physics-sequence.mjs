// tools/physics-sequence.mjs
import assert from 'node:assert/strict';
import {meshPolicy,supports,jumps} from '../src/support-map.js';
import {scene,slamTake} from './climb-sequence.mjs';
import {wait,hop,contest} from './free-sequence.mjs';
export const physics={traversal:meshPolicy};

export function meshStart(kind,slot=0){
  const steps=kind==='steps',s=scene(steps?'turkey_dome':'yard','table',slot,false,physics);
  const site=supports(s.m).find(o=>o.kind===kind);
  Object.assign(s.a,steps?{x:site.cx-1.09,z:site.cz-.12,angle:Math.PI/2}:
    {x:site.cx-1.04,z:site.cz+site.rz+.49,angle:Math.PI});
  Object.assign(s.b,steps?{x:site.cx-1.04,z:site.cz-2.17}:{x:1.74,z:-3.32});
  s.initial=structuredClone(s.m);
  assert.equal(s.offer()?.kind,kind);
  s.play({act:'corner'});
  return s;
}
export function physicsTake(kind,slot=0){
  if(kind==='collapse'){
    const s=contest(slot,false,physics);
    assert.equal(s.m.events.filter(e=>e.type==='break').length,1);
    const falls=s.m.events.filter(e=>e.type==='climb-fall');
    assert.equal(falls.length,2);
    const t=falls[0].t;
    return {s,ticks:[t-2,t,t+1,t+11.5,t+23,t+34,t+53,t+63,t+64.5,t+65,t+76,t+83]};
  }
  if(kind==='slam'||kind==='fold'){
    const s=kind==='slam'?slamTake(slot,{2:'slam'},physics):
      slamTake(slot,{2:'prop',4:'punch'},{...physics,ids:slot?['chad','chelsea']:['chelsea','chad']});
    const t=s.m.events.find(e=>e.type==='throw').t;
    return {s,ticks:[12,32,33,34,Math.floor(t*.76),t-2,t,t+2.5,t+7,t+13,t+22,t+38]};
  }
  const s=meshStart(kind,slot);
  wait(s,10,{z:-1});wait(s,4,{guard:true});
  wait(s,27,{z:-1});
  wait(s,kind==='steps'?27:15,{x:1});
  if(kind==='steps'){
    s.play({act:'corner'});wait(s,33);
    return {s,ticks:[1,11,19,26,34,42,49,55,63,70,78,96]};
  }
  assert.ok(jumps(s.m,s.a).length);
  hop(s,'pallet');
  const t=s.m.tick;
  wait(s,8);hop(s,'table');
  const u=s.m.tick;
  wait(s,9);s.play({act:'punch'});wait(s,82);
  return {s,ticks:[1,11,15,21.5,31,40,54,58,(58+t)/2,t,t+6,(t+8+u)/2,u,u+17,u+38,u+64]};
}
