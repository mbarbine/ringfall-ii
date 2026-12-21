// tests/roster-grips.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {measure,validate} from '../tools/roster-grips.mjs';
import {fighters} from '../src/league.js';
import rows from '../docs/evidence/rendered/roster.json' with {type:'json'};

test('both roles, one photographed route and three measured inputs per matchup',()=>{
 for(const role of ['owner','receiver'])assert.deepEqual(new Set(rows.map(r=>r[role])),new Set(Object.keys(fighters)));
 for(const r of rows){
  validate(r);
  const group=rows.filter(q=>q.owner===r.owner && q.receiver===r.receiver);
  assert.deepEqual(group.map(q=>q.name),['Slam','Throw','Lift → Slam']);
  assert.equal(group.filter(q=>q.capture).length,1);
  assert.ok(rows.some(q=>q.owner===r.receiver && q.receiver===r.owner && q.name===r.name && q.slot!==r.slot));
 }
});

test('roster gate rejects missing contact, skipped landing and non-finite samples',()=>{
 for(const change of [{collar:null},{samples:0},{hip:NaN},{down:7},{drive:0},{support:55},{foot:100}]){
  assert.throws(()=>validate({...rows[0],...change}));
 }
});

test('all fitted actors survive both directions with the full pose solver',async()=>{
 const full=await measure({light:false});
 assert.deepEqual(full.map(r=>[r.owner,r.receiver,r.move,r.tick]),rows.map(r=>[r.owner,r.receiver,r.move,r.tick]));
});

test('eight guarded and unguarded carry exits land both ways across height and mass extremes',async()=>{
 const exits=await measure({light:false,exits:true});
 assert.equal(exits.length,32);
 assert.equal(new Set(exits.map(r=>r.move)).size,8);
});
