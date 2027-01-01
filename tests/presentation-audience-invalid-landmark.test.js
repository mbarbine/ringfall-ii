// tests/presentation-audience-invalid-landmark.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {blocksView} from '../src/audience.js';

const eye={x:0,y:1,z:0};
const near={x:1.4,y:0,z:0};
const distant={x:3,y:0,z:0};
const valid={x:6,y:1,z:0};

test('nonfinite horizontal landmarks cannot hide a foreground fan',()=>{
  for(const x of [NaN,Infinity,-Infinity,undefined]){
    assert.equal(blocksView(near,eye,[{x,y:1,z:0}],.83),false);
    assert.equal(blocksView(near,eye,[{x:0,y:1,z:x}],.83),false);
  }
});

test('nonfinite landmark heights cannot hide foreground fans or intersect distant rays',()=>{
  for(const y of [NaN,Infinity,-Infinity]){
    assert.equal(blocksView(near,eye,[{x:6,y,z:0}],.83),false);
    assert.equal(blocksView(distant,eye,[{x:6,y,z:0}],.39),false);
  }
});

test('missing entries neither throw nor hide fans',()=>{
  for(const target of [null,undefined]){
    assert.equal(blocksView(near,eye,[target],.83),false);
    assert.equal(blocksView(distant,eye,[target],.39),false);
  }
});

test('malformed landmarks cannot suppress valid later ray intersections',()=>{
  for(const target of [null,undefined,{x:NaN,y:1,z:0},{x:6,y:Infinity,z:0}]){
    assert.equal(blocksView(distant,eye,[target,valid],.39),true);
    assert.equal(blocksView(near,eye,[target,valid],.83),true);
  }
});

test('numeric strings are not authoritative coordinates',()=>{
  for(const target of [{x:'6',y:1,z:0},{x:6,y:'1',z:0},{x:6,y:1,z:'0'}]){
    assert.equal(blocksView(near,eye,[target],.83),false);
    assert.equal(blocksView(distant,eye,[target],.39),false);
  }
});

test('unposed preview roots retain fallback heights and valid foreground protection',()=>{
  for(const target of [{x:6,z:0},{x:6,y:null,z:0},{x:6,z:0,outside:true}]){
    assert.equal(blocksView(near,eye,[target],.83),true);
    assert.equal(blocksView(distant,eye,[target],.39),true);
  }
});

test('distant broad-phase rejection does not inspect target heights',()=>{
  const target={x:0,z:2,get y(){throw new Error('height evaluated');}};
  assert.equal(blocksView({x:20,y:0,z:20},eye,[target],.83),false);
});
