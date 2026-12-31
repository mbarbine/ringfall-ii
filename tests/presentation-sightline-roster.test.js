// tests/presentation-sightline-roster.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {clearLens} from '../src/sightline.js';

const grounded={slot:2,mode:'grounded',age:40,x:1.6,z:2};
const thrown={slot:3,mode:'thrown',age:8,x:0,z:2};
const fixtures=[{kind:'speakerLeft',x:-.65,z:5},{kind:'lampRight',x:-.65,z:5}];
const origin={x:0,y:2,z:8},focus={x:0,y:1,z:0};
function sample(players,objects,withRig=false){
  let reads=0;
  const bone=(x,y,z)=>({matrixWorld:{elements:Array(16).fill(0)},updateWorldMatrix(){
    reads++;Object.assign(this.matrixWorld.elements,{12:x,13:y,14:z});
  }});
  const actors=[];
  if(withRig)actors[2]={bones:{head:bone(0,.28,2),chest:bone(.4,.32,2),pelvis:bone(.8,.24,2)}};
  const match={version:39,players,objects},before=structuredClone(match),eye={...origin};
  clearLens(match,eye,focus,withRig?actors:null);
  assert.deepEqual(match,before);
  return {eye,reads};
}
for(const vacancy of ['null','undefined','hole']){
  test(`${vacancy}: preserve fitted landmarks and correction in a four-seat roster`,()=>{
    const players=[null,null,grounded,thrown];
    if(vacancy==='undefined')players[0]=players[1]=undefined;
    if(vacancy==='hole'){delete players[0];delete players[1];}
    const expected=sample([grounded,thrown],fixtures,true);
    assert.equal(expected.reads,3);
    assert.ok(expected.eye.y>origin.y+.28);
    assert.deepEqual(sample(players,fixtures,true),expected);
  });
}
test('vacancies without fixtures retain an occupied aerial camera correction',()=>{
  const expected=sample([thrown],[]);
  assert.ok(expected.eye.z>origin.z);
  assert.deepEqual(sample([null,undefined,,thrown],[]),expected);
});
test('all-vacant slots match an empty roster with and without fixtures',()=>{
  for(const objects of [[],fixtures]){
    const expected=sample([],objects,true);
    assert.deepEqual(expected,{eye:origin,reads:0});
    assert.deepEqual(sample([null,undefined,,null],objects,true),expected);
  }
});
