// tests/presentation-ots-subnormal.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {otsFrame} from '../src/match-cinema.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,`${actual} != ${expected}`);
const tiny=Number.MIN_VALUE;

test('near-coincident diagonal sightlines preserve unit direction and authored shoulder distance',()=>{
  const a={x:0,z:0};
  for(const [dx,dz] of [[1,1],[-1,1],[1,-1],[-1,-1],[1,2],[2,-1]]){
    const b={x:dx*tiny,z:dz*tiny};
    const frame=otsFrame(a,b);
    near(Math.hypot(frame.forward.x,frame.forward.z),1);
    near(frame.forward.x,dx/Math.hypot(dx,dz));
    near(frame.forward.z,dz/Math.hypot(dx,dz));
    near(Math.hypot(frame.position.x,frame.position.z),Math.hypot(1.55,.62));
    assert.deepEqual(frame.target,{x:b.x,y:1.15,z:b.z});
  }
});

test('subnormal sightlines preserve custom back and shoulder geometry',()=>{
  const a={x:0,z:0},b={x:tiny,z:-tiny};
  const frame=otsFrame(a,b,{back:2.4,side:-.9,height:2});
  near(Math.hypot(frame.position.x,frame.position.z),Math.hypot(2.4,.9));
  near(frame.position.x*frame.forward.x+frame.position.z*frame.forward.z,-2.4);
  near(-frame.position.x*frame.forward.z+frame.position.z*frame.forward.x,-.9);
  assert.equal(frame.position.y,2);
});

test('axis-aligned and coincident shots remain unchanged',()=>{
  const a={x:0,z:0};
  assert.deepEqual(otsFrame(a,{x:tiny,z:0}).forward,{x:1,z:0});
  assert.deepEqual(otsFrame(a,{x:0,z:-tiny}).forward,{x:0,z:-1});
  assert.deepEqual(otsFrame(a,a).forward,{x:1,z:0});
});
