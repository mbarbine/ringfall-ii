// tests/gameplay-stick-touch-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

function fixture(run){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),pad=new EventTarget(),other={};
 const flicks=[];let captured=null;
 Object.assign(pad,{style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){},toggle(){}},
  getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture:id=>{captured=id;},
  hasPointerCapture:id=>captured===id,releasePointerCapture:()=>{captured=null;},contains:x=>x===pad});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  const binding=bindStick(pad,()=>true,()=>{},flick=>flicks.push(flick));
  function fire(type,fields,target=win){const e=new Event(type,{cancelable:true});for(const [key,value] of Object.entries(fields))Object.defineProperty(e,key,{value});target.dispatchEvent(e);return e;}
  const touch=(identifier,clientX=99,target=pad)=>({identifier,clientX,clientY:50,target});
  const down=(pointerId=7,clientX=99,timeStamp=10)=>fire('pointerdown',{pointerId,pointerType:'touch',clientX,clientY:50,button:0,buttons:1,timeStamp},pad);
  const start=(changedTouches,touches=changedTouches,timeStamp=10)=>fire('touchstart',{changedTouches,touches,timeStamp});
  const end=(type,touches,changedTouches,timeStamp=40)=>fire(type,{touches,changedTouches,timeStamp});
  const move=(touches,changedTouches,timeStamp=35)=>fire('touchmove',{touches,changedTouches,timeStamp});
  const pointer=(type,pointerId,buttons,timeStamp)=>fire(type,{pointerId,pointerType:'touch',buttons,timeStamp,clientX:10,clientY:50});
  const up=(pointerId=7,timeStamp=40)=>fire('pointerup',{pointerId,timeStamp});
  const neutral=()=>assert.deepEqual(binding.stick,{x:0,z:0,run:false});
  return run({binding,touch,down,start,end,move,pointer,up,neutral,flicks,other,captured:()=>captured});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const type of ['touchend','touchcancel'])test(`${type}: fallback retires the owning finger even if another finger remains on the same pad`,()=>fixture(f=>{
 const owner=f.touch(101),other=f.touch(205,10);
 f.down();f.start([owner]);f.start([other],[owner,other]);assert.equal(f.binding.stick.run,true);
 f.end(type,[other],[owner]);f.neutral();assert.equal(f.captured(),null);
 if(type==='touchend')assert.ok(f.flicks.at(-1)?.x>0);else assert.equal(f.flicks.at(-1),null);
 const count=f.flicks.length;f.up();assert.equal(f.flicks.length,count);
}));
test('another finger ending on the same pad preserves the initiating finger',()=>fixture(f=>{
 const owner=f.touch(101),other=f.touch(205,10);f.down();f.start([owner]);f.start([other],[owner,other]);
 const before={...f.binding.stick};f.end('touchend',[owner],[other]);assert.deepEqual(f.binding.stick,before);assert.equal(f.flicks.filter(Boolean).length,0);
 f.end('touchend',[],[owner]);f.neutral();assert.equal(f.flicks.filter(Boolean).length,1);
}));
test('ambiguous simultaneous touch coordinates retain conservative target fallback',()=>fixture(f=>{
 const a=f.touch(101),b=f.touch(205);f.down();f.start([a,b]);const before={...f.binding.stick};
 f.end('touchend',[b],[a]);assert.deepEqual(f.binding.stick,before);
 f.end('touchend',[],[b]);f.neutral();
}));
test('a new owner does not inherit the previous touch identifier',()=>fixture(f=>{
 const a=f.touch(101),b=f.touch(205,10);f.down();f.start([a]);f.up();f.neutral();
 f.down(8,10,50);f.start([b],[b],50);const before={...f.binding.stick};
 f.end('touchend',[b],[a],60);assert.deepEqual(f.binding.stick,before);
 f.end('touchend',[],[b],70);f.neutral();assert.ok(f.flicks.at(-1)?.x<0);
}));
test('without a matching touchstart, retain historical target-based fallback',()=>fixture(f=>{
 const a=f.touch(101),b=f.touch(205,10);f.down();f.start([f.touch(302,10,f.other)]);f.start([b],[a,b]);
 const before={...f.binding.stick};f.end('touchend',[a],[b]);assert.deepEqual(f.binding.stick,before);
 f.end('touchend',[],[a]);f.neutral();
}));
test('a later coincident touchstart cannot establish identity',()=>fixture(f=>{
 const a=f.touch(101,10),b=f.touch(205);f.down();f.start([b],[a,b],25);
 const before={...f.binding.stick};f.end('touchend',[a],[b]);assert.deepEqual(f.binding.stick,before);
 f.end('touchend',[],[a]);f.neutral();
}));
test('an already live coincident finger makes a changed contact ambiguous',()=>fixture(f=>{
 const a=f.touch(101),b=f.touch(205);f.down();f.start([a],[a,b]);
 const before={...f.binding.stick};f.end('touchend',[b],[a]);assert.deepEqual(f.binding.stick,before);
 f.end('touchend',[],[b]);f.neutral();
}));

test('an unrelated touchend revealing a missing identified owner retires without a flick',()=>fixture(f=>{
 const owner=f.touch(101),other=f.touch(205,10,f.other);f.down();f.start([owner]);
 f.end('touchend',[],[other]);f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
 f.up();assert.equal(f.flicks.filter(Boolean).length,0);
 f.down(8,10,50);f.start([f.touch(302,10)],[f.touch(302,10)],50);assert.ok(f.binding.stick.x<0);
}));
test('missing changedTouches is insufficient to authorize an identified-owner flick',()=>fixture(f=>{
 const owner=f.touch(101);f.down();f.start([owner]);f.end('touchend',[],undefined);
 f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('a target-only fallback does not flick when changedTouches explicitly identifies only other controls',()=>fixture(f=>{
 f.down();f.end('touchend',[],[f.touch(205,10,f.other)]);f.neutral();assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('an explicit pad release still supports the uncorrelated quick-flick fallback',()=>fixture(f=>{
 f.down();f.end('touchend',[],[f.touch(101)]);f.neutral();assert.equal(f.flicks.filter(Boolean).length,1);
}));

for(const samePad of [false,true])test(`touchmove retires a missing identified owner while another finger moves (${samePad?'same pad':'other control'})`,()=>fixture(f=>{
 const owner=f.touch(101),other=f.touch(205,10,samePad?owner.target:f.other);f.down();f.start([owner]);f.start([other],[owner,other],20);
 f.move([other],[other]);f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
 const count=f.flicks.length;f.up();assert.equal(f.flicks.length,count);
 const fresh=f.touch(302,10);f.down(8,10,50);f.start([fresh],[other,fresh],50);assert.ok(f.binding.stick.x<0);
}));
test('touchmove preserves a live identified owner even while another finger moves',()=>fixture(f=>{
 const owner=f.touch(101),other=f.touch(205,10,f.other);f.down();f.start([owner]);f.start([other],[owner,other],20);
 const before={...f.binding.stick};f.move([owner,other],[other]);assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
 f.end('touchend',[other],[owner]);f.neutral();assert.equal(f.flicks.filter(Boolean).length,1);
}));
test('touchmove without a correlated identity does not guess ownership',()=>fixture(f=>{
 const other=f.touch(205,10,f.other);f.down();const before={...f.binding.stick};
 f.move([other],[other]);assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
}));
test('touchmove without a live list cannot establish that an identified owner ended',()=>fixture(f=>{
 const owner=f.touch(101),other=f.touch(205,10,f.other);f.down();f.start([owner]);const before={...f.binding.stick};
 f.move(undefined,[other]);assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
}));

test('ambiguous simultaneous pad contacts cannot authorize a final compatibility flick',()=>fixture(f=>{
 const a=f.touch(101),b=f.touch(205);f.down();f.start([a,b]);
 f.end('touchend',[b],[a]);assert.equal(f.binding.stick.run,true);
 f.end('touchend',[],[b]);f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('an uncorrelated second pad contact observed during movement cannot authorize a final compatibility flick',()=>fixture(f=>{
 const a=f.touch(101),b=f.touch(205,10);f.down();f.move([a,b],[b]);
 f.end('touchend',[b],[a]);f.end('touchend',[],[b]);f.neutral();assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('a partial release can itself establish ambiguous target-only ownership',()=>fixture(f=>{
 const a=f.touch(101),b=f.touch(205,10);f.down();f.end('touchend',[b],[a]);
 f.end('touchend',[],[b]);f.neutral();assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('the matching pointer release remains authoritative even after ambiguous compatibility evidence',()=>fixture(f=>{
 const a=f.touch(101),b=f.touch(205);f.down();f.start([a,b]);f.up();f.neutral();assert.equal(f.flicks.filter(Boolean).length,1);
 f.down(8,10,50);f.end('touchend',[],[f.touch(302,10)],70);f.neutral();assert.equal(f.flicks.filter(Boolean).length,2);
}));

for(const event of ['touchmove','touchstart'])test(`${event}: a complete live list retires previously observed target-only pad ownership without a flick`,()=>fixture(f=>{
 const padContact=f.touch(101),other=f.touch(205,10,f.other);
 // Timestamp mismatch prevents correlation; the pad contact itself was observed.
 f.down();f.start([padContact],[padContact],11);
 if(event==='touchmove')f.move([other],[other]);else f.start([other],[other],35);
 f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
 f.up();assert.equal(f.flicks.filter(Boolean).length,0);
 f.down(8,10,50);assert.ok(f.binding.stick.x<0);
 // No live pad contact has been observed in this new ownership lifetime.
 f.move([other],[other],55);assert.ok(f.binding.stick.x<0);
}));
test('target-only ownership survives a complete live list containing another pad contact',()=>fixture(f=>{
 const a=f.touch(101),b=f.touch(205,10),other=f.touch(302,10,f.other);
 f.down();f.start([a,b],[a,b],11);const before={...f.binding.stick};
 f.move([b,other],[other]);assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
 f.move([other],[other],45);f.neutral();assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('an incomplete target list cannot establish target-only absence',()=>fixture(f=>{
 const a=f.touch(101);f.down();f.start([a],[a],11);const before={...f.binding.stick};
 f.move(undefined,[]);f.move([{identifier:205}],[]);assert.deepEqual(f.binding.stick,before);
 f.end('touchend',[],[a]);f.neutral();assert.equal(f.flicks.filter(Boolean).length,1);
}));

for(const release of ['touchend','touchcancel'])for(const later of ['touchstart','touchmove'])test(`${release} first observes a live uncorrelated pad contact; ${later} can retire it on later absence`,()=>fixture(f=>{
 const owner=f.touch(101),other=f.touch(205,10,f.other),next=f.touch(302,10,f.other);
 f.down();const before={...f.binding.stick};
 // The initiating touchstart was not observed; a different finger's release supplies the first live-pad observation.
 f.end(release,[owner],[other],20);assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
 if(later==='touchstart')f.start([next],[next],35);else f.move([next],[next],35);
 f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
 f.up();assert.equal(f.flicks.filter(Boolean).length,0);
 f.down(8,10,50);assert.ok(f.binding.stick.x<0);
}));
test('a first partial compatibility release does not retire an uncorrelated pad contact that remains live',()=>fixture(f=>{
 const owner=f.touch(101),other=f.touch(205,10,f.other),next=f.touch(302,10,f.other);
 f.down();const before={...f.binding.stick};f.end('touchend',[owner],[other],20);
 f.move([owner,next],[next],30);assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
 f.end('touchend',[next],[owner],40);f.neutral();assert.equal(f.flicks.filter(Boolean).length,1);
}));

for(const id of [101,205])test(`new pad contact ${id===101?'reuses':'replaces'} an uncorrelated owner after its missed release`,()=>fixture(f=>{
 const owner=f.touch(101),replacement=f.touch(id,10);
 f.down();f.start([owner],[owner],11);
 f.start([replacement],[replacement],30);
 f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
 f.end('touchend',[],[replacement],45);assert.equal(f.flicks.filter(Boolean).length,0);
 f.down(8,10,50);assert.ok(f.binding.stick.x<0);
}));
test('multiple entirely new pad contacts cannot inherit stale uncorrelated steering',()=>fixture(f=>{
 const owner=f.touch(101),a=f.touch(205,10),b=f.touch(302,80);
 f.down();f.start([owner],[owner],11);f.start([a,b],[a,b],30);
 f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('a newly added pad contact preserves a previously live uncorrelated contact',()=>fixture(f=>{
 const owner=f.touch(101),next=f.touch(205,10);
 f.down();f.start([owner],[owner],11);const before={...f.binding.stick};
 f.start([next],[owner,next],30);assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
}));
test('incomplete changed identifiers cannot prove every pad contact is newly introduced',()=>fixture(f=>{
 const owner=f.touch(101),next=f.touch(205,10);f.down();f.start([owner],[owner],11);
 const before={...f.binding.stick};f.start([{target:next.target}],[next],30);
 assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
}));

test('a reused identified touch on a different target cannot keep stale steering during touchmove',()=>fixture(f=>{
 const owner=f.touch(101),replacement=f.touch(101,10,f.other);
 f.down();f.start([owner]);f.move([replacement],[replacement],35);
 f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('a partial release with the reused identifier on another target retires stale steering',()=>fixture(f=>{
 const owner=f.touch(101),replacement=f.touch(101,10,f.other),third=f.touch(302,10,f.other);
 f.down();f.start([owner]);f.end('touchend',[replacement],[third],35);
 f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('a reused identifier ending on another target cannot authorize a quick flick',()=>fixture(f=>{
 const owner=f.touch(101),replacement=f.touch(101,10,f.other);
 f.down();f.start([owner]);f.end('touchend',[],[replacement],35);
 f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('a correlated contact may move coordinates without changing ownership',()=>fixture(f=>{
 const owner=f.touch(101),moved=f.touch(101,10);
 f.down();f.start([owner]);const before={...f.binding.stick};f.move([moved],[moved],35);
 assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
 f.end('touchend',[],[moved],40);f.neutral();assert.equal(f.flicks.filter(Boolean).length,1);
}));

for(const event of ['pointermove','pointerover'])test(`touch ${event} with explicit primary release retires a missed pointerup without a flick`,()=>fixture(f=>{
 const owner=f.touch(101);f.down();f.start([owner]);
 f.pointer(event,7,0,30);f.neutral();assert.equal(f.captured(),null);assert.equal(f.flicks.filter(Boolean).length,0);
 f.up();assert.equal(f.flicks.filter(Boolean).length,0);
 f.down(8,10,50);assert.ok(f.binding.stick.x<0);
}));
test('another pointer or incomplete button evidence does not retire a live touch',()=>fixture(f=>{
 const owner=f.touch(101);f.down();f.start([owner]);const before={...f.binding.stick};
 f.pointer('pointermove',8,0,30);f.pointer('pointerover',7,undefined,31);
 assert.deepEqual(f.binding.stick,before);assert.equal(f.captured(),7);
 f.pointer('pointermove',7,1,32);assert.ok(f.binding.stick.x<0);
 f.up();f.neutral();assert.equal(f.flicks.filter(Boolean).length,1);
}));
