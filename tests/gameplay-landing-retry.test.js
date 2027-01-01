// tests/gameplay-landing-retry.test.js
// Isolate reservation lifecycle; forecast and move costs are controlled fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {noteLocalReservation} from '../src/local-reservation-receipt.js';

const source=new URL('../src/local-landing-reservation.js',import.meta.url).href;
const fixtures=new Map([
 ['archive-test:landing-preview','export const canOfferLandingCall=m=>m.offer;'],
 ['archive-test:landing-costs','export const actions={leg_drop:{cost:15},mount:{cost:14},head_plunge:{cost:18},senton:{cost:18}};'],
]);
const hooks=registerHooks({
 resolve(specifier,context,next){
  if(context.parentURL===source){
   if(specifier==='./landing-call-preview.js')return {url:'archive-test:landing-preview',shortCircuit:true};
   if(specifier==='./mat-exchange.js')return {url:'archive-test:landing-costs',shortCircuit:true};
  }
  return next(specifier,context);
 },
 load(url,context,next){
  if(fixtures.has(url))return {format:'module',source:fixtures.get(url),shortCircuit:true};
  return next(url,context);
 },
});
let release,pending,clear;
try{({releaseLocalLandingCall:release,pendingLandingCall:pending,clearLocalLandingCall:clear}=await import(source));}
finally{hooks.deregister();}

function fixture(slot,act='fly'){
 const m={version:39,phase:'live',options:{mode:'singles'},offer:true};
 const f={slot,target:1-slot,mode:'throw',duration:48,age:20,actionInstance:9,stamina:100,outside:false};
 const p={slot:1-slot,target:slot,mode:'thrown',actionInstance:4,hp:100,outside:false};
 const original={act,pressId:5,pressedAt:10,requestedAct:act,x:1,z:0,run:false};
 const history=[{act,pressId:5,status:'dispatched'}],events=[];
 const note=(cmd,status,reason)=>{events.push([cmd.pressId,status,reason]);noteLocalReservation(history,cmd,status,reason);};
 const send=cmd=>release(m,f,p,cmd,note);
 assert.equal(send(original).act,null);
 return {m,f,p,original,history,events,note,send};
}
const queued=[5,'queued','throw-landing'];
const retry=(x,fields={})=>({...x.original,x:-1,z:1,run:true,...fields});
const idle=(fields={})=>({act:null,x:-1,z:1,run:true,...fields});
for(const slot of [0,1])for(const act of ['kung','smack','headbutt','fly']){
 test(`same physical retry retains original reservation and receipt (${slot}/${act})`,()=>{
  const x=fixture(slot,act);x.f.age++;
  assert.deepEqual(x.send(retry(x)),idle());
  assert.deepEqual(pending(x.m,x.f),x.original);
  assert.deepEqual(x.events,[queued]);
  assert.equal(x.history[0].status,'queued');
  x.f.age=33;
  assert.deepEqual(x.send(retry(x)),x.original);
  assert.equal(pending(x.m,x.f),null);
  assert.deepEqual(x.events,[queued,[5,'dispatched',undefined]]);
  assert.equal(x.history[0].status,'dispatched');
  assert.deepEqual(x.send({}),{});
 });
 test(`older physical ID is not a fresh landing selection (${slot}/${act})`,()=>{
  const x=fixture(slot,act);
  assert.deepEqual(x.send(retry(x,{pressId:4,act:'smack'})),idle());
  assert.deepEqual(pending(x.m,x.f),x.original);
  assert.deepEqual(x.events,[queued]);
 });
 test(`new deliberate edge replaces reserved call (${slot}/${act})`,()=>{
  const x=fixture(slot,act),fresh={...x.original,pressId:6,act:'kung',requestedAct:'kung'};
  x.history.push({pressId:6,act:'kung',status:'dispatched'});
  assert.equal(x.send(fresh).act,null);
  assert.deepEqual(pending(x.m,x.f),fresh);
  assert.deepEqual(x.events,[queued,[5,'canceled','replaced'],[6,'queued','throw-landing']]);
  assert.deepEqual(x.history.map(row=>row.status),['canceled','queued']);
 });
}
const boundaries=[
 ['guard',()=>{}, {guard:true},'canceled','defense'],
 ['neutral',()=>{}, {neutral:true},'canceled','ownership'],
 ['target',x=>{x.p.actionInstance++;}, {},'canceled','landing-unavailable'],
 ['throw',x=>{x.f.actionInstance++;}, {},'canceled','landing-unavailable'],
 ['forecast',x=>{x.m.offer=false;}, {},'canceled','landing-unavailable'],
 ['stamina',x=>{x.f.stamina=0;}, {},'canceled','landing-unavailable'],
 ['expired',x=>{x.f.age=x.f.duration;}, {},'expired','landing-expired'],
 ['phase',x=>{x.m.phase='done';}, {},'canceled','unavailable'],
 ['floor',x=>{x.f.outside=true;}, {},'canceled','unavailable'],
];
for(const slot of [0,1])for(const [label,change,controls,status,reason] of boundaries)test(`retry on ${label} cannot escape cancellation (${slot})`,()=>{
 const x=fixture(slot);change(x);
 assert.deepEqual(x.send(retry(x,controls)),idle(controls));
 assert.equal(pending(x.m,x.f),null);
 assert.deepEqual(x.events,[queued,[5,status,reason]]);
 assert.equal(x.history[0].status,status);
});
for(const slot of [0,1]){
 test(`unrelated seat ID does not suppress a new command (${slot})`,()=>{
  const x=fixture(slot),other={act:'fly',pressId:5,x:1,z:0};
  assert.deepEqual(release(x.m,x.p,x.f,other),other);
  assert.deepEqual(x.events,[queued,[5,'canceled','unavailable']]);
 });
 test(`clear retains original cancellation behavior (${slot})`,()=>{
  const x=fixture(slot);assert.equal(clear(x.m),true);
  assert.equal(clear(x.m),false);assert.equal(pending(x.m,x.f),null);
  assert.deepEqual(x.events,[queued,[5,'canceled','input-reset']]);
 });
 test(`no-action sample dispatches at the original boundary (${slot})`,()=>{
  const x=fixture(slot);x.f.age=32;assert.deepEqual(x.send({}),{});
  x.f.age=33;assert.deepEqual(x.send({}),x.original);
  assert.deepEqual(x.events,[queued,[5,'dispatched',undefined]]);
 });
}
