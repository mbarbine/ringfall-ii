// tests/pwa-ready-reentrancy.test.js
// Exercise the exact startup callback queue independently of browser admission I/O.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/pwa.js',import.meta.url),'utf8');
const run=source.indexOf('  const runReady=()=>{');
const guard=source.lastIndexOf('  let drainingReady=false;',run);
const end=source.indexOf('  const notify=',run);
const start=source.indexOf('  function whenReady(action) {');
const stop=source.indexOf('  function lookupRegistration()',start);
assert(run>=0&&end>run&&start>=0&&stop>start);
function harness(){
  let disposed=false,admitted=false,maintenance=null;
  const readyCallbacks=new Set(),canNavigate=()=>!disposed&&admitted;
  const queue=eval(`(()=>{${source.slice(guard>=0?guard:run,end)}\n${source.slice(start,stop)}\nreturn {whenReady,runReady};})()`);
  return {...queue,admit(){admitted=true;queue.runReady();},hold(){maintenance='clear';},release(){maintenance=null;queue.runReady();},dispose(){disposed=true;readyCallbacks.clear();}};
}
test('nested registration does not repeat another startup callback',()=>{const h=harness(),seen=[];h.whenReady(()=>{seen.push('route-start');h.whenReady(()=>seen.push('new'));seen.push('route-end');});h.whenReady(()=>seen.push('prefetch'));h.admit();assert.deepEqual(seen,['route-start','route-end','prefetch','new']);h.runReady();assert.equal(seen.length,4);});
test('nested drain does not dispatch a second startup action before the first returns',()=>{const h=harness(),seen=[];h.whenReady(()=>{seen.push('start');h.runReady();seen.push('end');});h.whenReady(()=>seen.push('next'));h.admit();assert.deepEqual(seen,['start','end','next']);});
test('maintenance raised by a callback retains later registrations',()=>{const h=harness(),seen=[];h.whenReady(()=>{seen.push(1);h.whenReady(()=>seen.push(3));h.hold();});h.whenReady(()=>seen.push(2));h.admit();assert.deepEqual(seen,[1]);h.release();assert.deepEqual(seen,[1,2,3]);});
test('duplicate pending registrations are coalesced and disposal stops dispatch',()=>{const h=harness(),seen=[],fn=()=>seen.push(1);h.whenReady(fn);h.whenReady(fn);h.whenReady(()=>h.dispose());h.whenReady(()=>seen.push(2));h.admit();h.whenReady(fn);assert.deepEqual(seen,[1]);});
test('a callback exception releases the drain guard without replaying consumed actions',()=>{const h=harness(),seen=[];h.whenReady(()=>{seen.push(1);throw Error('fixture');});h.whenReady(()=>seen.push(2));assert.throws(()=>h.admit(),/fixture/);h.runReady();assert.deepEqual(seen,[1,2]);});
test('already admitted callbacks still run synchronously',()=>{const h=harness(),seen=[];h.admit();h.whenReady(()=>seen.push(1));assert.deepEqual(seen,[1]);});
