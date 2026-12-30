// tests/presentation-crowd-approach-work.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {approachResponse,ringsideLanes} from '../src/crowd-life.js';

const clamp=n=>Math.max(0,Math.min(1,n));
const smooth=n=>{const t=clamp(n);return t*t*(3-2*t);};
// Reference preserves the previous operation and selection order.
function reference(seat,lanes,out={}){
  out.strength=0;out.x=seat.x;out.z=seat.z;
  for(const lane of lanes){
    const x=seat.x-lane.x,z=seat.z-lane.z,span=lane.dx**2+lane.dz**2;
    const along=x*lane.dx+z*lane.dz;
    if(!Number.isFinite(along)||along<=0||!span)continue;
    const t=clamp(along/span),nx=lane.x+lane.dx*t,nz=lane.z+lane.dz*t;
    const gap=Math.hypot(seat.x-nx,seat.z-nz),distance=Math.hypot(x,z);
    const strength=.55*smooth((1.7-gap)/1.45)*smooth((distance-gap)/.55)*smooth((2.8-distance)/1.1);
    if(strength<=out.strength)continue;
    out.strength=strength;out.x=gap>.05?nx:lane.x;out.z=gap>.05?nz:lane.z;
  }
  return out;
}
const lane={x:0,z:0,dx:1.35,dz:0};
test('distant projected lanes avoid the second hypot without changing the seat response',()=>{
  const seat={x:1,z:2};
  const orig=Math.hypot;let calls=0,result;
  Math.hypot=(...args)=>{calls++;return orig(...args);};
  try{result=approachResponse(seat,[lane]);}finally{Math.hypot=orig;}
  assert.deepEqual(result,{strength:0,x:1,z:2});
  assert.equal(calls,1);
});
test('reference parity across authored lane projection, seat grid, boundaries and output reuse',()=>{
  const players=[{x:0,z:0,vx:5,vz:0,outside:true},{x:1,z:-1,vx:-2,vz:3,outside:true},{x:-3,z:2,vx:4,vz:-4,outside:true},{x:3,z:3,vx:0,vz:-3,outside:true}];
  const lanes=ringsideLanes({version:39,phase:'live',tick:100,players});
  assert.equal(lanes.length,4);
  const out={sentinel:1},expected={sentinel:1};let checks=0;
  for(let ix=-32;ix<=32;ix++)for(let iz=-32;iz<=32;iz++){
    const seat={x:ix/4,z:iz/4};
    for(const group of [lanes,[lane],lanes.slice().reverse()]){
      assert.equal(approachResponse(seat,group,out),out);
      assert.deepEqual(out,reference(seat,group,expected));checks++;
    }
  }
  for(const z of [0,.05,.05+Number.EPSILON,1.7-Number.EPSILON,1.7,1.7+Number.EPSILON,2.8]){
    const seat={x:1,z};assert.deepEqual(approachResponse(seat,[lane]),reference(seat,[lane]));checks++;
  }
  assert.ok(approachResponse({x:1,z:0},[lane]).strength>0);
  assert.equal(checks,12682);
});
test('nonfinite and overflow geometry preserves existing fallback and winner selection',()=>{
  const cases=[{x:0,z:0,dx:0,dz:0},{x:0,z:0,dx:Infinity,dz:0},{x:NaN,z:0,dx:1,dz:0},{x:0,z:0,dx:1e200,dz:1e200},{x:-1e308,z:0,dx:1e-308,dz:0}];
  for(const seat of [{x:1,z:2},{x:1e308,z:1e308},{x:Infinity,z:0},{x:NaN,z:0}]){
    for(const bad of cases){
      for(const group of [[bad,lane],[lane,bad],[bad,bad,lane]])assert.deepEqual(approachResponse(seat,group),reference(seat,group));
    }
  }
});
