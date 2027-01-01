// tests/replay-watch-admission.test.js — Exercise the actual retained replay entrypoint with controlled storage settlement.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const start=source.indexOf('async function watchRetainedReplay(id){');
const end=source.indexOf('\nasync function reviewRetainedMotion(',start);
assert(start>=0&&end>start,'Retained replay entrypoint not found');
const entry=source.slice(start,end);
const tape={id:'recorded',options:{ids:['a','b']}};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const turn=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({write=null,get=async()=>tape,screen='desk'}={}){
  const reads=[],plays=[],overlays=[],message={textContent:''};let refreshed=0,synced=0;
  const context={epoch:1,retainedReplayRequest:0,resultWrite:write,screen,replayLibrary:{get:id=>{reads.push(id);return get(id);}},
    play:(...args)=>{plays.push(args);return Promise.resolve();},overlay:(...args)=>overlays.push(args),leave(){},
    syncReplayButton(){synced++;},refreshLastReplay(){refreshed++;},$:()=>message};
  const watch=runInNewContext(entry+'\nwatchRetainedReplay',context);
  return {context,watch,reads,plays,overlays,message,counts:()=>[synced,refreshed]};
}
test('result replay waits for its own pending save, including a memory-only fallback',async()=>{
  const pending=deferred();let retained=null;
  const f=fixture({write:{id:tape.id,ready:pending.promise},get:async()=>retained});
  const work=f.watch(tape.id);await turn();
  const before=[...f.reads];retained=tape;pending.resolve({durable:false});await work;
  assert.deepEqual(before,[]);assert.deepEqual(f.reads,[tape.id]);assert.deepEqual(f.plays,[[tape.options,tape]]);
  assert.equal(f.message.textContent,'');
});
test('unrelated pending write never blocks the selected recording',async()=>{
  const pending=deferred(),f=fixture({write:{id:'other',ready:pending.promise}});
  await f.watch(tape.id);assert.deepEqual(f.reads,[tape.id]);assert.equal(f.plays.length,1);
});
test('navigation while a matching write is pending prevents an obsolete storage read',async()=>{
  const pending=deferred(),f=fixture({write:{id:tape.id,ready:pending.promise}});
  const work=f.watch(tape.id);f.context.epoch++;pending.resolve({durable:true});await work;
  assert.deepEqual(f.reads,[]);assert.equal(f.plays.length,0);assert.equal(f.message.textContent,'');
});
test('rejected matching write still checks for a retained fallback',async()=>{
  const pending=deferred();let retained=null;
  // A rejected write is observed by the caller and the viewer may still read a fallback.
  void pending.promise.catch(()=>{});
  const f=fixture({write:{id:tape.id,ready:pending.promise},get:async()=>retained});
  const work=f.watch(tape.id);await turn();retained=tape;pending.reject(Error('storage failed'));await work;
  assert.equal(f.plays.length,1);assert.equal(f.message.textContent,'');
});
test('read failure presents the desk unavailable state rather than rejecting the UI handler',async()=>{
  const f=fixture({get:async()=>{throw Error('invalid replay clock');}});
  await f.watch(tape.id);assert.match(f.message.textContent,/expired or is unavailable/);
  assert.deepEqual(f.counts(),[1,1]);assert.equal(f.plays.length,0);
});
test('read failure from a match result offers the match desk recovery action',async()=>{
  const f=fixture({screen:'game',get:async()=>{throw Error('unavailable');}});
  await f.watch(tape.id);assert.equal(f.overlays.length,1);assert.equal(f.overlays[0][1],'Replay unavailable');
  assert.equal(f.overlays[0][3][0][0],'Match desk');assert.equal(f.plays.length,0);
});
test('late read rejection cannot overwrite the newly navigated screen',async()=>{
  const pending=deferred(),f=fixture({get:()=>pending.promise});const work=f.watch(tape.id);
  f.context.epoch++;pending.reject(Error('unavailable'));await work;
  assert.equal(f.message.textContent,'');assert.equal(f.overlays.length,0);assert.deepEqual(f.counts(),[0,0]);
});
test('expired recording continues to use the ordinary unavailable state',async()=>{
  const f=fixture({get:async()=>null});await f.watch(tape.id);
  assert.match(f.message.textContent,/expired or is unavailable/);assert.deepEqual(f.counts(),[1,1]);assert.equal(f.plays.length,0);
});
test('ordinary stored replay starts the exact admitted tape and card',async()=>{
  const f=fixture();await f.watch(tape.id);assert.deepEqual(f.plays,[[tape.options,tape]]);assert.deepEqual(f.counts(),[0,0]);
});
