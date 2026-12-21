// tests/post-sequence.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {postSequence,setupPost} from '../tools/post-sequence.mjs';
const labels={aerial:'Crossbody',frog_splash:'Splash',aerial_kick:'Dive kick',aerial_elbow:'Elbow'};
for(const slot of [0,1])for(const venue of ['dome','turkey_dome']){
 for(const [act,base] of Object.entries({fly:'frog_splash',jump:'aerial',kung:'aerial_kick',smack:'aerial_elbow',grapple:'frog_splash',kick:'aerial_kick',punch:'aerial_elbow'}))
 for(const down of [false,true])for(const twist of [false,true])for(const evade of down?[false]:[false,true]){
  test([slot,venue,act,down?'down':'standing',twist?'twist':'straight',evade?'miss':'hit'].join(' '),()=>{
   const id=twist&&(act==='jump'||down&&base==='aerial_kick')?'frog_splash':base;
   const row=postSequence({slot,venue,act,down,twist,evade});
   assert.equal(row.id,id);
   assert.equal(row.label,labels[id]);
  });
 }
 for(const [act,run,label,mode] of [['action',false,'Cover','cover'],['jump',false,'Pin','cover'],['corner',false,'Climb','perched'],['jump',true,'Senton','mat']])
 test([slot,venue,act,label].join(' '),()=>{
  const {a,b,press}=setupPost(slot,venue);
  Object.assign(b,{x:a.x-Math.sign(a.x)*1.1,z:a.z-.5,angle:0,mode:'down',landed:true,age:30,duration:180});
  assert.equal(press(act,{run}),label);
  assert.equal(a.mode,mode);
  if(run)assert.equal(a.action,'senton');
 });
 test([slot,venue,'blocked Senton retains the displayed pin'].join(' '),()=>{
  const {a,b,press}=setupPost(slot,venue);
  Object.assign(b,{x:a.x-Math.sign(a.x)*1.1,z:a.z-.5,angle:Math.PI,mode:'down',landed:true,age:30,duration:180});
  assert.equal(press('jump',{run:true}),'Pin');
  assert.equal(a.mode,'cover');
 });
}
