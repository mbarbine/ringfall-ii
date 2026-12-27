// tests/presentation-shadow-coverage.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {shadowCoverage} from '../src/presentation-detail.js';

const players=[{x:-3,z:2},{x:3,z:-2}];
test('focused shadow coverage does not allocate intermediate roster arrays',()=>{
 const calls=[];
 class Roster extends Array {
   filter(...args){calls.push('filter');return super.filter(...args);}
   map(...args){calls.push('map');return super.map(...args);}
 }
 const roster=Roster.from(players);
 assert.deepEqual(shadowCoverage(roster,{ring:true},'cinema',false),shadowCoverage(players,{ring:true},'cinema',false));
 assert.deepEqual(calls,[]);
});
test('original focused extent and texel snapping survive',()=>{
 assert.deepEqual(shadowCoverage(players,{ring:true},'cinema',false),{resolution:2048,half:10,x:0,z:0,texel:20/2048});
 const close=[{x:1,z:2},{x:1,z:2}];
 const r=shadowCoverage(close,{ring:true},'cinema',false);
 assert.equal(r.half,7);assert.equal(r.resolution,2048);
 assert.equal(r.x,Math.round(1/r.texel)*r.texel);
 assert.equal(r.z,Math.round(2/r.texel)*r.texel);
});
test('full coverage, mobile and inactive cinema preserve authored quality',()=>{
 for(const [mobile,performance,active,quality] of [[true,false,true,'cinema'],[false,true,true,'cinema'],[false,false,false,'cinema'],[false,false,true,'high']]){
  const r=shadowCoverage(players,{ring:false},quality,mobile,performance,active);
  assert.equal(r.half,11);assert.equal(r.resolution,mobile||performance?1024:2048);
 }
});
test('invalid, eliminated and sparse entries are excluded in roster order',()=>{
 const roster=[players[0],,{x:99,z:2,eliminated:true},{x:NaN,z:0},players[1]];
 assert.deepEqual(shadowCoverage(roster,{ring:true},'cinema',false),shadowCoverage(players,{ring:true},'cinema',false));
 assert.deepEqual(shadowCoverage([],{ring:true},'cinema',false),{resolution:2048,half:10,x:0,z:0,texel:20/2048});
});
