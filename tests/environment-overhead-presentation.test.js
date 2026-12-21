import test from 'node:test';
import assert from 'node:assert/strict';
import {moves} from '../src/league.js';
import {overheadPresentation} from '../src/prop-presentation.js';

for(const kind of ['chair','bin'])test(kind+' hands and prop share a readable load, contact and recovery',()=>{
 const move=moves[`env_${kind}_overhead`];
 const pose=(age,rules=39)=>overheadPresentation({
  rules,age,mode:'attack',action:move.id,objectMove:{style:'chair_thrust'}
 },move);
 const coil=pose(14),hit=pose(23),settled=pose(100);
 assert.equal(pose(0).pitch,.15);
 assert.equal(hit.contact,23);
 assert.ok(coil.pitch<-.7);
 assert.ok(hit.pitch>.6);
 assert.ok(pose(22).strike<hit.strike);
 assert.equal(hit.strike,1);assert.equal(hit.active,1);
 assert.equal(settled.active,0);assert.equal(settled.pitch,.15);
 assert.equal(pose(23,38),null);
});
test('idle, throws, thrusts and sweeps keep their own presentation',()=>{
 for(const [mode,id] of [['ready','env_chair_overhead'],['attack','env_chair_thrust'],
   ['attack','env_bin_sweep'],['attack','env_chair_hurl']]){
  assert.equal(overheadPresentation({mode,action:id,rules:39,age:14},moves[id]),null);
 }
});
