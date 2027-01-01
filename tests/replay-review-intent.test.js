// tests/replay-review-intent.test.js — Verify latest replay intent across both result actions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const start=source.indexOf('async function watchRetainedReplay(id){');
const marker=source.indexOf('\nlet focusUntil',start);
assert(start>=0,'Replay entrypoints missing');
const entry=source.slice(start,marker<0?undefined:marker);
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const tape=id=>({id,kind:'command-replay',schema:1,v:39,through:100,expiresAt:123456,options:{mode:'singles',ids:['a','b']}});
function fixture({get=async id=>tape(id),save=async()=>({durable:true}),write=null}={}){
  const reads=[],saves=[],plays=[],routes=[],overlays=[],message={textContent:''};
  const context={epoch:1,retainedReplayRequest:0,resultWrite:write,screen:'game',restoreOverlay:null,
    replayLibrary:{get:id=>{reads.push(id);return get(id);},save:value=>{saves.push(value);return save(value);}},
    play:(_options,value)=>{plays.push(value.id);context.epoch++;return Promise.resolve();},
    location:{assign:url=>routes.push(url)},URLSearchParams,pwa:null,overlay:(...args)=>overlays.push(args),
    leave(){},syncReplayButton(){},refreshLastReplay(){},$:()=>message};
  const [watch,review]=runInNewContext(entry+'\n[watchRetainedReplay,reviewRetainedMotion]',context);
  return {context,watch,review,reads,saves,plays,routes,overlays};
}
test('older watch cannot start while a newer watch is awaiting storage',async()=>{
  const first=deferred(),second=deferred(),f=fixture({get:id=>id==='old'?first.promise:second.promise});
  const a=f.watch('old'),b=f.watch('new');first.resolve(tape('old'));await a;
  const before=[...f.plays];second.resolve(tape('new'));await b;
  assert.deepEqual(before,[]);assert.deepEqual(f.plays,['new']);
});
test('older watch failure cannot replace the overlay while newer review awaits storage',async()=>{
  const first=deferred(),second=deferred(),f=fixture({get:id=>id==='old'?first.promise:second.promise});
  const a=f.watch('old'),b=f.review('new',7);first.reject(Error('unavailable'));await a;
  second.resolve(tape('new'));await b;assert.equal(f.overlays.length,0);assert.deepEqual(f.routes,['/motion-lab?replay=new&at=7']);
});
test('older review cannot navigate after a newer watch while its save is pending',async()=>{
  const save=deferred(),next=deferred(),f=fixture({get:id=>id==='new'?next.promise:Promise.resolve(tape(id)),save:()=>save.promise});
  const a=f.review('old');await turn();assert.equal(f.saves.length,1);const b=f.watch('new');
  save.resolve({durable:true});await a;const before=[...f.routes];next.resolve(tape('new'));await b;
  assert.deepEqual(before,[]);assert.deepEqual(f.plays,['new']);assert.equal(f.saves[0].expiresAt,123456);
});
test('older review cannot begin saving after another review has been requested',async()=>{
  const first=deferred(),second=deferred(),f=fixture({get:id=>id==='old'?first.promise:second.promise});
  const a=f.review('old'),b=f.review('new',9);first.resolve(tape('old'));await a;
  second.resolve(tape('new'));await b;assert.deepEqual(f.saves.map(x=>x.id),['new']);assert.deepEqual(f.routes,['/motion-lab?replay=new&at=9']);
});
test('navigation still retires a pending review without saving or publishing',async()=>{
  const read=deferred(),f=fixture({get:()=>read.promise});const work=f.review('old');f.context.epoch++;
  read.resolve(tape('old'));await work;assert.deepEqual(f.saves,[]);assert.deepEqual(f.routes,[]);
});
test('latest review still reports a failed durable write',async()=>{
  const f=fixture({save:async()=>({durable:false})});await f.review('current');assert.equal(f.overlays.length,1);assert.deepEqual(f.routes,[]);
});
