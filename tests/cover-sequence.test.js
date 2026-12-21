// tests/cover-sequence.test.js
import test from 'node:test';
import {coverSequence} from '../tools/cover-sequence.mjs';
for(const venue of ['dome','turkey_dome'])
for(const slot of [0,1])
for(const act of ['action','jump'])
for(const result of ['escape','reserve','late escape','pinfall'])
 test([venue,slot,act,result].join(' '),()=>coverSequence(result,{slot,venue,act}));

import assert from 'node:assert/strict';
import {breakoutCue} from '../src/struggle.js';
test('a spent bonus stays dark after the normal tap cooldown expires',()=>{
 const defender={slot:1,mode:'covered',breakout:{kind:'pin',last:39,bonus:39,points:2}};
 const m={version:39,tick:44,options:{mode:'singles'},players:[{},defender],pin:{defender:1,age:44,lastBeat:0}};
 assert.equal(breakoutCue(m,defender).beat,false);
 m.tick=m.pin.age=104;
 assert.equal(breakoutCue(m,defender).beat,true);
});
