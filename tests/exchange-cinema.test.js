// tests/exchange-cinema.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';
const a={x:-.6,z:0,mode:'ready',hp:100,outside:false},b={...a,x:.6};
const m={version:39,tick:105,events:[]};
const event=(type,extra={})=>({type,t:100,...extra});
const cue=(events=[],live=[a,b],phone=false)=>exchangeCinema({...m,events},live,phone);
test('resolved strike framing separates uppercut, sweep and miss',()=>{
 const upper=cue([event('strike',{outcome:'hit',move:'uppercut'})]);
 const low=cue([event('strike',{outcome:'hit',move:'sweep_kick'})]);
 const miss=cue([event('strike',{outcome:'hit',move:'uppercut'}),event('miss',{outcome:'miss',move:'jab',t:101})]);
 assert.equal(upper.kind,'uppercut');assert.ok(upper.focusY>0);
 assert.equal(low.kind,'sweep');assert.ok(low.focusY<0);
 assert.equal(miss.kind,'miss');assert.ok(miss.dolly<0);assert.equal(miss.focusY,0);
});
test('combos, running, grapples, slams, reversals and near knockout frame distinctly',()=>{
 const c=cue([], [{...a,mode:'attack',combo:{until:200}},b]);assert.equal(c.kind,'combination');assert.ok(c.stable&&c.dolly<0);
 const run=cue([], [{...a,mode:'attack',flight:{},angle:Math.PI/2,age:10,duration:20},b]);assert.equal(run.kind,'running');assert.ok(run.trackX>.2);
 assert.equal(cue([], [{...a,mode:'grip'}, {...b,mode:'held'}]).kind,'grapple');
 assert.equal(cue([], [{...a,mode:'throw'}, {...b,mode:'thrown'}]).kind,'slam');
 assert.equal(cue([event('reversal')]).kind,'reversal');
 assert.equal(cue([event('strike',{outcome:'hit'})],[a,{...b,hp:10}]).kind,'near-ko');
});
test('framing is bounded, mobile scaled and excluded from old rules or pin states',()=>{
 const e=[event('strike',{outcome:'hit',move:'uppercut'})];
 assert.ok(cue(e,[a,b],true).focusY<cue(e).focusY);
 assert.equal(exchangeCinema({...m,version:38},[a,b]),null);
 assert.equal(exchangeCinema({...m,pin:{}},[a,b]),null);
 assert.equal(cue(e,[a,{...b,outside:true}]),null);
 for(let tick=100;tick<=135;tick++){
   const c=exchangeCinema({...m,tick,events:e},[a,b]);assert.ok(Math.abs(c.focusY)<=.24&&Math.abs(c.eyeY)<=.20);
 }
});
