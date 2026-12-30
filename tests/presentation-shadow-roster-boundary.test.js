// tests/presentation-shadow-roster-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {shadowCoverage} from '../src/presentation-detail.js';

const pair=[{x:7.5,z:5.5},{x:8.5,z:6.5}];
const ring={ring:true},yard={ring:false};
const roster=[null,pair[0],,undefined,{x:99,z:0,eliminated:true},pair[1]];

test('empty roster slots preserve both active fighters and the original cinema shadow envelope',()=>{
 for(const venue of [ring,yard])for(const quality of ['cinema','cinematic','auto','high']){
  const before=structuredClone(roster);
  assert.deepEqual(shadowCoverage(roster,venue,quality,false),shadowCoverage(pair,venue,quality,false));
  assert.deepEqual(roster,before);
 }
});
test('an entirely vacant roster retains full venue shadow coverage',()=>{
 for(const venue of [ring,yard])for(const mobile of [false,true])for(const performance of [false,true]){
  assert.deepEqual(shadowCoverage([null,,undefined],venue,'cinematic',mobile,performance),
    shadowCoverage([],venue,'cinematic',mobile,performance));
 }
});
test('vacancies never change multi-seat, inactive or mobile shadow quality',()=>{
 const occupied=[...pair,{x:-4,z:-3}];
 const mixed=[null,...occupied,undefined];
 for(const [mobile,performance,active] of [[false,false,true],[true,false,true],[false,true,true],[false,false,false]]){
  assert.deepEqual(shadowCoverage(mixed,yard,'cinema',mobile,performance,active),
    shadowCoverage(occupied,yard,'cinema',mobile,performance,active));
 }
});
