// tests/presentation-sightline-eliminated.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {clearLens} from '../src/sightline.js';

const origin={x:0,y:2,z:8},focus={x:0,y:1,z:0};
const standing={slot:1,x:1.2,z:2,mode:'idle',age:50};
const fixtures=[{kind:'speakerLeft',x:.4,z:5},{kind:'lampRight',x:.4,z:5}];
function sample(players,objects){
  const match={version:39,players,objects},before=structuredClone(match),eye={...origin};
  clearLens(match,eye,focus);
  assert.deepEqual(match,before);
  return eye;
}
for(const state of [{flight:true},{airFrom:1},{mode:'thrown'},{mode:'down',age:4}]){
  test(`eliminated ${JSON.stringify(state)} cannot widen the surviving pair's view`,()=>{
    const dead={slot:5,x:0,z:2,eliminated:true,...state};
    for(const objects of [[],fixtures]){
      const survivors=[null,standing,undefined,,null];
      assert.deepEqual(sample([...survivors,dead],objects),sample(survivors,objects));
      const active={...dead,eliminated:false};
      assert.notDeepEqual(sample([...survivors,active],objects),sample(survivors,objects));
    }
  });
}
test('another occupied airborne seat still widens the view exactly once',()=>{
  const active={slot:3,x:0,z:2,mode:'thrown',age:8};
  const dead={slot:5,x:0,z:2,eliminated:true,mode:'thrown'};
  for(const objects of [[],fixtures])assert.deepEqual(sample([null,standing,,active,null,dead],objects),sample([null,standing,,active],objects));
  assert.deepEqual(sample([active],[]),{x:0,y:origin.y+.28,z:origin.z+(origin.z-focus.z)*.095});
});
