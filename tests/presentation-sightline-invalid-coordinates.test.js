// tests/presentation-sightline-invalid-coordinates.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {clearLens} from '../src/sightline.js';

const origin={x:0,y:2,z:8},focus={x:0,y:1,z:0};
const standing={slot:0,x:0,z:2,mode:'idle',age:50};
const fixture={kind:'lampLeft',x:0,z:5};
function sample(players,objects,actors=null){
  const eye={...origin};
  clearLens({version:39,players,objects},eye,focus,actors);
  assert.ok(Object.values(eye).every(Number.isFinite));
  return eye;
}
for(const [name,invalid] of [
  ['null fixture',null],['missing fixture position',{kind:'lampLeft',z:5}],
  ['nonfinite fixture position',{kind:'lampLeft',x:NaN,z:5}],
  ['infinite fixture position',{kind:'lampLeft',x:Infinity,z:5}]
])test(`${name} cannot invalidate a surviving fixture correction`,()=>{
  const expected=sample([standing],[fixture]);
  assert.ok(expected.y>origin.y);
  assert.deepEqual(sample([standing],[invalid,fixture]),expected);
});

test('invalid player origin does not suppress a valid surviving seat or fitted rig',()=>{
  const bad={slot:2,x:NaN,z:2,mode:'grounded',age:50};
  const bone={updateWorldMatrix(){},matrixWorld:{elements:Array(16).fill(0)}};
  Object.assign(bone.matrixWorld.elements,{12:0,13:.2,14:2});
  const actors=[];actors[2]={bones:{head:bone}};
  const players=[standing,null,bad];
  const expected=sample([standing,null,{...bad,x:0}], [fixture],actors);
  assert.ok(expected.y>origin.y);
  assert.deepEqual(sample(players,[fixture],actors),expected);
  assert.deepEqual(sample(players,[fixture]),sample([standing],[fixture]));
});
