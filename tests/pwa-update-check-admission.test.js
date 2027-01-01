// tests/pwa-update-check-admission.test.js
// Exercise exact update-check source with controlled registration and observer callbacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/pwa.js',import.meta.url),'utf8');
const start=source.indexOf('  async function checkUpdate()');
const end=source.indexOf('  async function activateUpdate()',start);
assert(start>=0);
function harness(update=()=>Promise.resolve()){
  let disposed=false,idle=true,lease=null,maintenance=null,updateCheck=null,calls=0,observer=()=>{};
  let registration={waiting:null,update(){calls++;return update();}};
  const state={error:'',message:'',update:'none'},safeIdle=()=>!disposed&&idle;
  const notify=()=>{if(!disposed)observer();},scheduleRegistration=()=>{};
  const check=eval(`(()=>{${source.slice(start,end<0?source.length:end)}\nreturn checkUpdate;})()`);
  return {check,state,calls:()=>calls,observe:fn=>observer=fn,hold:()=>maintenance='clear',dispose:()=>disposed=true,wait:()=>registration.waiting={},swap:()=>registration={waiting:{},update(){calls++;return Promise.resolve();}}};
}
test('observer reentry cannot dispatch a second native check',async()=>{const h=harness();h.observe(()=>{h.observe(()=>{});void h.check();});await h.check();assert.equal(h.calls(),1);});
test('new maintenance during publication prevents native check',async()=>{const h=harness();h.observe(()=>h.hold());await h.check();assert.equal(h.calls(),0);assert.match(h.state.message,/deferred/);});
test('disposal during publication prevents native check',async()=>{const h=harness();h.observe(()=>h.dispose());await h.check();assert.equal(h.calls(),0);});
test('synchronous native exception becomes a retryable error',async()=>{let first=true;const h=harness(()=>{if(first){first=false;throw Error('fixture');}return Promise.resolve();});await h.check();assert.match(h.state.error,/fixture/);await h.check();assert.equal(h.calls(),2);assert.equal(h.state.error,'');});
test('replaced registration cannot publish the old check as available',async()=>{let resolve;const h=harness(()=>new Promise(r=>resolve=r));const pending=h.check();await Promise.resolve();h.swap();resolve();await pending;assert.equal(h.state.update,'none');});
test('ordinary waiting update remains available',async()=>{const h=harness();h.wait();await h.check();assert.equal(h.calls(),1);assert.equal(h.state.update,'available');});
