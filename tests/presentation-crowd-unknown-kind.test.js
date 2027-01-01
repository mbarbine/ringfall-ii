// tests/presentation-crowd-unknown-kind.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {crowdHeat,crowdAttention,fanResponse} from '../src/crowd.js';

const hit=(n,t,slot=0)=>({n,t,type:'punch',slot,target:1-slot,outcome:'hit',loss:1});
const kinds=['constructor','__proto__','toString','valueOf','hasOwnProperty','isPrototypeOf','propertyIsEnumerable','toLocaleString','__defineGetter__','__lookupSetter__'];
const invalid=type=>({n:2,t:95,type,slot:1,target:0});
const match=(version,events)=>({version,tick:120,phase:'live',options:{mode:'singles',seed:17},events,
  players:[{slot:0,x:0,z:0,mode:'ready',outside:false},{slot:1,x:1,z:1,mode:'ready',outside:false}]});
const seat={x:3,z:4,row:2,fan:{favorite:0,taste:0,section:1,sectionTempo:.145}};

test('unrecognized inherited event names cannot poison heat or repeat state',()=>{
  const a=hit(1,90),b=hit(3,100);
  const expected=crowdHeat([a,b],120);
  assert.ok(expected>0);
  for(const kind of kinds) assert.equal(crowdHeat([a,invalid(kind),b],120),expected,kind);
});

test('unrecognized inherited event names alone do not invent heat',()=>{
  for(const kind of kinds) assert.equal(crowdHeat([invalid(kind)],120),0,kind);
});

for(const version of [38,39])test(`rules ${version}: unknown event names cannot invent cues or disrupt valid spectator reactions`,()=>{
  const a=hit(1,90),b=hit(3,100),workspace={},read={};
  const expected=crowdAttention(match(version,[a,b]));
  const expectedRead=fanResponse(expected,seat,.6);
  for(const kind of kinds){
    const m=match(version,[a,invalid(kind),b]),before=structuredClone(m);
    const actual=crowdAttention(m,workspace);
    assert.deepEqual(actual,expected,kind);
    assert.deepEqual(fanResponse(actual,seat,.6,read),expectedRead,kind);
    assert.deepEqual(m,before);
    assert.deepEqual(crowdAttention(match(version,[a,b]),workspace),expected);
  }
});
