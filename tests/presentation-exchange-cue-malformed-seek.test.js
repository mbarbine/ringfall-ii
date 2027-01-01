// tests/presentation-exchange-cue-malformed-seek.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';

const live=[{x:-.6,z:0,mode:'ready',hp:100,outside:false},{x:.6,z:0,mode:'ready',hp:100,outside:false}];
const hit={t:100,type:'strike',outcome:'hit',move:'uppercut'};
const splash={t:100,type:'splash',contact:{kind:'splash',outcome:'hit'}};
const future=Array.from({length:40000},(_,i)=>({t:110+i,type:'throw'}));
const select=(events,tick=105,phone=false,venue=null)=>exchangeCinema({version:39,tick,events},live,phone,venue);
function count(history,tick=105){
  let reads=0;
  const events=new Proxy(history,{get(o,k,r){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(o,k,r);}});
  return {cue:select(events,tick),reads};
}
for(const n of [1,32,128])test(`invalid suffix ${n} does not traverse the future tape`,()=>{
  const history=[hit,splash,...future,...Array(n).fill(null)];
  const {cue,reads}=count(history);
  assert.deepEqual(cue,select([hit,splash]));
  assert.ok(reads<=n+64,`read ${reads} receipts`);
});
for(const n of [32,4096,18000])test(`asymmetric invalid midpoint ${n} retains contact without scanning the future tape`,()=>{
  const history=[hit,splash,...future],mid=Math.floor((history.length-1)/2);
  history.fill(null,mid,mid+n);
  const {cue,reads}=count(history);
  assert.deepEqual(cue,select([hit,splash]));
  assert.ok(reads<100,`read ${reads} receipts`);
});
test('ordered finite clocks, duplicate contacts and gaps preserve every camera field across rewinds',()=>{
  const invalid=[null,undefined,{t:NaN},{t:Infinity},{t:-Infinity},{t:'101'},{t:null}];
  const events=[{...hit,t:80},{...splash,t:80},...invalid,hit,...invalid,splash,{...hit,t:100.5},...invalid,{...splash,t:102},{...hit,t:106,outcome:'miss'},...future.slice(0,64),...invalid];
  const snapshot=structuredClone(events);
  for(const tick of [79,80,80.5,99,100,100.5,101,102,105,106,109,110,129,130,136,175,203])for(const phone of [false,true])for(const venue of [null,{ring:false}]){
    const prefix=events.filter(e=>Number.isFinite(e?.t)&&e.t<=tick);
    assert.deepEqual(select(events,tick,phone,venue),select(prefix,tick,phone,venue));
  }
  assert.deepEqual(events,snapshot);
});
test('empty and all-invalid tapes preserve neutral framing without probing negative indexes',()=>{
  for(const history of [[],Array(128).fill(null)]){
    const events=new Proxy(history,{get(o,k,r){assert.notEqual(k,'-1');return Reflect.get(o,k,r);}});
    assert.deepEqual(select(events),select([]));
  }
});
