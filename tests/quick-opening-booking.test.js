// tests/quick-opening-booking.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {openingCard,pinQuickOpeningSeed,readQuickOpeningBooking} from './browser/quick-opening-booking.mjs';

async function withFixture(run,own=false){
  const saved=Object.fromEntries(['document','crypto'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const button=new EventTarget();
  let selected='',nativeCalls=0;
  const native=function(array){nativeCalls++;array.fill(17);return array;};
  const entropy=own?{getRandomValues:native}:Object.create({getRandomValues:native});
  Object.defineProperties(globalThis,{
    document:{configurable:true,value:{querySelector:selector=>selector==='#quick'?button:selector==='#seed-book select'?{value:selected}:null}},
    crypto:{configurable:true,value:entropy},
  });
  try{await run({button,entropy,native,calls:()=>nativeCalls,set:value=>{selected=value;}});}
  finally{for(const [key,descriptor] of Object.entries(saved))if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
}

for(const own of [false,true])test(`pins exactly one matching call and restores ${own?'own':'inherited'} entropy`,()=>withFixture(async({button,entropy,native,calls})=>{
  pinQuickOpeningSeed(openingCard.seed);
  assert.equal(entropy.getRandomValues(new Uint32Array(1))[0],17);
  let observed;
  button.addEventListener('click',()=>{
    assert.equal(entropy.getRandomValues(new Uint8Array(1))[0],17);
    assert.deepEqual([...entropy.getRandomValues(new Uint32Array(2))],[17,17]);
    observed=entropy.getRandomValues(new Uint32Array(1))[0];
    assert.equal(entropy.getRandomValues,native);
    assert.equal(entropy.getRandomValues(new Uint32Array(1))[0],17);
  },{once:true});
  button.dispatchEvent(new Event('click'));
  assert.equal(observed,openingCard.seed);
  assert.equal(entropy.getRandomValues,native);
  assert.equal(Object.hasOwn(entropy,'getRandomValues'),own);
  assert.equal(calls(),4);
  await new Promise(resolve=>setTimeout(resolve,0));
},own));

test('restores entropy when launcher makes no synchronous matching call',()=>withFixture(async({button,entropy,native})=>{
  pinQuickOpeningSeed(424);button.dispatchEvent(new Event('click'));
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(entropy.getRandomValues,native);
  assert.equal(entropy.getRandomValues(new Uint32Array(1))[0],17);
}));

test('reads the actual saved booking without starting or changing a match',()=>withFixture(async({set})=>{
  assert.equal(readQuickOpeningBooking(),null);
  set('#booking='+encodeURIComponent(JSON.stringify(openingCard)));
  assert.deepEqual(readQuickOpeningBooking(),openingCard);
  set('#invalid');assert.equal(readQuickOpeningBooking(),null);
}));
