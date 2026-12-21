// tests/move-cinema.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';
import {objectBody} from '../src/object-pose.js';
const pair=[{x:0,z:0,mode:'attack',age:15,duration:30,angle:0},{x:1,z:0,mode:'stun'}];
const hit={t:10,outcome:'hit',move:'uppercut'};
const cue=(tick,event=hit,live=pair,phone=false)=>exchangeCinema({version:39,tick,events:[event]},live,phone);
test('automatic camera opens for travel and closes on isolated impact',()=>{
 assert.ok(cue(15,hit,[{...pair[0],flight:{}},pair[1]]).dolly<0);
 assert.equal(cue(10).dolly,0);
 assert.ok(cue(15).dolly>0);
 assert.ok(cue(15,hit,pair,true).dolly<cue(15).dolly);
 assert.equal(cue(40).dolly,0);
 assert.ok(cue(15,{...hit,flurry:true}).dolly<=0);
 assert.ok(cue(15,{...hit,outcome:'miss'}).dolly<0);
});
test('named prop motion overrides generic carried-object pose',()=>{
 const pose=(moveId,style)=>{
  const a={pivot:{position:{x:0,y:0,z:0},rotation:{}}};
  objectBody(a,{mode:'attack',age:19,action:moveId,objectMove:{moveId,style,kind:'chair'}},null);
  return a;
 };
 assert.equal(pose('env_chair_overhead','chair_thrust').objectPose.style,'bin_overhead');
 assert.ok(pose('env_bin_sweep','bin_bash').pivot.rotation.y<0);
 assert.equal(pose('prop','chair_thrust').objectPose.style,'chair_thrust');
});
