// tests/presentation-cinematic-shadow-follow.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {shadowCoverage} from '../src/presentation-detail.js';

const actors=[{x:7.5,z:5.5},{x:8.5,z:6.5}];
const yard={ring:false,x:9,z:7};
const margin=(coverage,roster)=>Math.min(...roster.map(p=>coverage.half-Math.max(Math.abs(p.x-coverage.x),Math.abs(p.z-coverage.z))));

test('desktop Cinematic tracks both live fighters near the yard boundary',()=>{
 const coverage=shadowCoverage(actors,yard,'cinematic',false);
 assert.equal(coverage.x,Math.round(8/coverage.texel)*coverage.texel);
 assert.equal(coverage.z,Math.round(6/coverage.texel)*coverage.texel);
 assert.ok(margin(coverage,actors)>10);
 assert.equal(coverage.half,11);
 assert.equal(coverage.resolution,2048);
});

test('Cinematic ringside follows displaced pairs without reducing the shadow footprint or resolution',()=>{
 const venue={ring:true,x:5.75,z:4.25};
 const roster=[{x:-6,z:-4},{x:-7,z:-5}];
 const coverage=shadowCoverage(roster,venue,'cinematic',false);
 assert.ok(margin(coverage,roster)>9.4);
 assert.equal(coverage.half,10);
 assert.equal(coverage.resolution,2048);
 assert.equal(coverage.texel,20/2048);
});

test('Cinematic retains full authored footprint and conventional focus for inactive, mobile, performance and multi-seat states',()=>{
 for(const [roster,mobile,performance,active] of [
   [actors,true,false,true],[actors,false,true,true],[actors,false,false,false],
   [[...actors,{x:-3,z:0}],false,false,true],
 ]) assert.deepEqual(shadowCoverage(roster,yard,'cinematic',mobile,performance,active),
   shadowCoverage(roster,yard,'auto',mobile,performance,active));
});

test('centred Cinematic, all lower tiers and eliminated-seat filtering retain authored quality',()=>{
 const centered=[{x:-3,z:2},{x:3,z:-2}];
 assert.deepEqual(shadowCoverage(centered,yard,'cinematic',false),{resolution:2048,half:11,x:0,z:0,texel:22/2048});
 const withEliminated=[actors[0],{x:-8,z:-6,eliminated:true},actors[1]];
 assert.deepEqual(shadowCoverage(withEliminated,yard,'cinematic',false),shadowCoverage(actors,yard,'cinematic',false));
 assert.equal(shadowCoverage(actors,yard,'cinema',false).half,8);
});
