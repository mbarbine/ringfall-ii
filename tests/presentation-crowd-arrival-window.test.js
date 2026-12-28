// tests/presentation-crowd-arrival-window.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {fanResponse} from '../src/crowd.js';
import {cueArrival} from '../src/phase-maturity.js';

const seat={x:3,z:4,row:2,fan:{favorite:0,taste:0,section:1,sectionTempo:.145}};
const cue=(n,t,power=.8)=>({n,t,x:0,z:0,power,kind:'impact',supportSlot:0,opposedSlot:1,novelty:1,comeback:0});
const frame=(tick,cues,rules=39)=>({tick,cues,rules,anticipation:.2,tag:false});
const phase=0;
const arrival=c=>cueArrival(c,seat,.5);

test('unheard cues never enter per-seat tie sorting',()=>{
  let reads=0;
  const future=Array.from({length:24},(_,i)=>new Proxy(cue(24-i,100),{get(target,key){if(key==='n')reads++;return Reflect.get(target,key);}}));
  const read=fanResponse(frame(100,future),seat,phase);
  assert.equal(read.kind,'watch');
  assert.equal(read.event,null);
  assert.equal(reads,0);
});
test('mixed arrivals preserve audible reaction and perceived-order ties',()=>{
  const first=cue(1,10,.9),second=cue(2,10,.9),later=cue(3,35,1),future=cue(4,100,1);
  const audible=[second,later,first];
  const expected=fanResponse(frame(62,audible),seat,phase);
  assert.equal(expected.event,1);
  assert.deepEqual(fanResponse(frame(62,[future,...audible]),seat,phase),expected);
});
test('reused workspace cannot leak previously heard or future events across seeks',()=>{
  const hit=cue(1,20),other=cue(2,90),out={};
  const late=fanResponse(frame(130,[other,hit]),seat,phase,out);
  assert.notEqual(late.event,null);
  assert.deepEqual(fanResponse(frame(20,[other,hit]),seat,phase,out),fanResponse(frame(20,[other,hit]),seat,phase));
  assert.deepEqual(fanResponse(frame(75,[other,hit]),seat,phase,out),fanResponse(frame(75,[other,hit]),seat,phase));
});
test('exact perceived arrival and legacy ordering remain supported',()=>{
  const hit=cue(1,20),tick=arrival(hit);
  assert.equal(fanResponse(frame(tick-.01,[hit]),seat,phase).event,null);
  assert.equal(fanResponse(frame(tick,[hit]),seat,phase).strength,0);
  assert.equal(fanResponse(frame(tick+1,[hit]),seat,phase).event,1);
  assert.deepEqual(fanResponse(frame(tick+1,[cue(2,100),hit],38),seat,phase),fanResponse(frame(tick+1,[hit],38),seat,phase));
});
