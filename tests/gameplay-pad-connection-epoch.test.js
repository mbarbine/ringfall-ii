// tests/gameplay-pad-connection-epoch.test.js
// Device notifications observe selection without reserving a physical attack.
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
const pad=(id,index,buttons=[])=>({id,index,connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 doc.hidden=false;doc.hasFocus=()=>true;let pads=[],active=true,polls=0;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>{polls++;if(pads instanceof Error)throw pads;return pads;}}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 const emit=(type,fields)=>{const e=new Event(type,{cancelable:true});Object.assign(e,fields);win.dispatchEvent(e);};
 const key=code=>{emit('keydown',{code});emit('keyup',{code});};
 return {controls,pads:v=>{pads=v;},active:v=>{active=v;},polls:()=>polls,key,connect:p=>emit('gamepadconnected',{gamepad:p}),disconnect:p=>emit('gamepaddisconnected',{gamepad:p})};
}
const attack=(act,pressId)=>({...neutral,act,pressId});
test('first connection observed idle admits a later kick before first poll',t=>{
 const f=fixture(t),p=pad('first',0);f.pads([p]);f.connect(p);
 f.pads([pad('first',0,[1])]);assert.deepEqual(f.controls.sample(),attack('kick',1));assert.deepEqual(f.controls.sample(),neutral);
});
for(const [name,oldIndex,newIndex] of [['same-slot replacement',0,0],['lower-slot takeover',1,0]])test(`${name}: observed idle baseline preserves fresh kick`,t=>{
 const f=fixture(t),old=pad('old',oldIndex),next=pad('next',newIndex);f.pads([old]);f.controls.sample();
 f.pads(oldIndex===newIndex?[next]:[next,old]);f.connect(next);
 f.pads(oldIndex===newIndex?[pad('next',newIndex,[1])]:[pad('next',newIndex,[1]),old]);
 assert.deepEqual(f.controls.sample(),attack('kick',1));assert.deepEqual(f.controls.sample(),neutral);
});
test('disconnect observes a different already-connected fallback without swallowing its next edge',t=>{
 const f=fixture(t),old=pad('old',0),next=pad('next',1);f.pads([old,next]);f.controls.sample();
 f.pads([null,next]);f.disconnect(old);f.pads([null,pad('next',1,[1])]);
 assert.deepEqual(f.controls.sample(),attack('kick',1));assert.deepEqual(f.controls.sample(),neutral);
});
test('ten mixed ordered physical edges survive five connection notifications',t=>{
 const f=fixture(t);f.pads([pad('old',0)]);f.controls.sample();const got=[];
 for(let i=0;i<5;i++){
  f.key('KeyE');const p=pad(`new-${i}`,0);f.pads([p]);f.connect(p);f.pads([pad(p.id,0,[1])]);
  got.push(f.controls.sample(),f.controls.sample());
 }
 assert.deepEqual(got,Array.from({length:10},(_,i)=>attack(i%2?'kick':'action',i+1)));assert.equal(f.controls.dropped,0);
});
test('notification baselines held attacks, release rearms and same-pad events stay conservative',t=>{
 const f=fixture(t),held=pad('first',0,[1]);f.pads([held]);f.connect(held);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('first',0)]);assert.deepEqual(f.controls.sample(),neutral);f.pads([held]);assert.deepEqual(f.controls.sample(),attack('kick',1));
 f.connect(held);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('first',0)]);f.controls.sample();f.pads([held]);assert.deepEqual(f.controls.sample(),attack('kick',2));
});
test('same-model disconnect with stale snapshot does not inherit a replacement hold',t=>{
 const f=fixture(t),old=pad('same',0);f.pads([old]);f.controls.sample();f.disconnect(old);
 f.pads([pad('same',0,[1])]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('same',0)]);f.controls.sample();f.pads([pad('same',0,[1])]);assert.deepEqual(f.controls.sample(),attack('kick',1));
});
test('closed ownership gate neither polls on connection nor inherits a held attack',t=>{
 const f=fixture(t),p=pad('first',0);f.active(false);f.pads([p]);const before=f.polls();f.connect(p);assert.equal(f.polls(),before);
 f.active(true);f.pads([pad('first',0,[1])]);assert.deepEqual(f.controls.sample(),neutral);
});

for(const [label,oldSlot,nextSlot] of [['same slot',0,0],['lower slot',1,0],['fallback slot',0,1]])test(`delayed old-model connection: ${label} preserves a distinguishable idle replacement's fresh kick`,t=>{
 const f=fixture(t),old=pad('old',oldSlot),next=pad('new',nextSlot);
 f.pads([old]);f.controls.sample();
 f.pads([next]);f.connect(old);
 f.pads([pad('new',nextSlot,[1])]);
 assert.deepEqual(f.controls.sample(),attack('kick',1));assert.deepEqual(f.controls.sample(),neutral);
});
test('delayed old-model connection baselines a held replacement without inheriting its attack',t=>{
 const f=fixture(t),old=pad('old',0);f.pads([old]);f.controls.sample();
 f.pads([pad('new',0,[1])]);f.connect(old);
 assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('new',0)]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('new',0,[1])]);assert.deepEqual(f.controls.sample(),attack('kick',1));
});
test('ten ordered mixed edges survive delayed notifications for the previously selected model',t=>{
 const f=fixture(t);let old=pad('old',0);f.pads([old]);f.controls.sample();const got=[];
 for(let i=0;i<5;i++){
  f.key('KeyE');const next=pad(`replacement-${i}`,0);f.pads([next]);f.connect(old);
  f.pads([pad(next.id,0,[1])]);got.push(f.controls.sample(),f.controls.sample());old=next;
 }
 assert.deepEqual(got,Array.from({length:10},(_,i)=>attack(i%2?'kick':'action',i+1)));assert.equal(f.controls.dropped,0);
});

// Two removals can be notified in either order before the next sample.
for(const [label,oldSlot,nextSlot] of [['same slot',0,0],['lower slot',1,0],['fallback slot',0,1]])test(`unrelated disconnect: ${label} observes the idle selected replacement before its next kick`,t=>{
 const f=fixture(t),old=pad('old',oldSlot),next=pad('new',nextSlot),other=pad('other',3);
 f.pads([old,other]);f.controls.sample();
 f.pads([next]);f.disconnect(other);
 f.pads([pad('new',nextSlot,[1])]);
 assert.deepEqual(f.controls.sample(),attack('kick',1));assert.deepEqual(f.controls.sample(),neutral);
});
test('unrelated disconnect baselines a held replacement, never inheriting its attack',t=>{
 const f=fixture(t),old=pad('old',0),other=pad('other',3);f.pads([old,other]);f.controls.sample();
 f.pads([pad('new',0,[1])]);f.disconnect(other);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('new',0)]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('new',0,[1])]);assert.deepEqual(f.controls.sample(),attack('kick',1));
});
test('unrelated disconnect preserves a pending fresh edge on the same selected controller',t=>{
 const f=fixture(t),old=pad('old',0),other=pad('other',3);f.pads([old,other]);f.controls.sample();
 f.pads([pad('old',0,[1])]);f.disconnect(other);
 assert.deepEqual(f.controls.sample(),attack('kick',1));assert.deepEqual(f.controls.sample(),neutral);
});
test('a stale snapshot of the disconnected device cannot replace the observed owner',t=>{
 const f=fixture(t),old=pad('old',0),other=pad('other',3);f.pads([old,other]);f.controls.sample();
 f.pads([other]);f.disconnect(other);f.pads([pad('old',0,[1])]);
 assert.deepEqual(f.controls.sample(),attack('kick',1));assert.deepEqual(f.controls.sample(),neutral);
});
test('ten ordered action/kick edges survive unrelated disconnect notifications during replacement',t=>{
 const f=fixture(t);let old=pad('old',0);f.pads([old]);f.controls.sample();const got=[];
 for(let i=0;i<5;i++){
  const other=pad(`departing-${i}`,3);f.pads([old,other]);f.key('KeyE');
  const next=pad(`replacement-${i}`,0);f.pads([next]);f.disconnect(other);
  f.pads([pad(next.id,0,[1])]);got.push(f.controls.sample(),f.controls.sample());old=next;
 }
 assert.deepEqual(got,Array.from({length:10},(_,i)=>attack(i%2?'kick':'action',i+1)));assert.equal(f.controls.dropped,0);
});

// An unrelated connection is not evidence that a known selected device departed.
for(const [label,unavailable] of [['empty',[]],['failed',new Error('temporary device query')]])test(`unrelated connection with ${label} snapshot preserves a fresh selected kick`,t=>{
 const f=fixture(t),old=pad('old',0),other=pad('other',3);f.pads([old]);f.controls.sample();
 f.pads(unavailable);f.connect(other);f.pads([pad('old',0,[1]),other]);
 assert.deepEqual(f.controls.sample(),attack('kick',1));assert.deepEqual(f.controls.sample(),neutral);
});
test('ten ordered mixed edges survive temporarily unavailable unrelated connection snapshots',t=>{
 const f=fixture(t),old=pad('old',0);f.pads([old]);f.controls.sample();const got=[];
 for(let i=0;i<5;i++){
  f.pads([old]);assert.deepEqual(f.controls.sample(),neutral);f.key('KeyE');
  f.pads([]);const other=pad(`other-${i}`,3);f.connect(other);
  f.pads([pad('old',0,[1]),other]);got.push(f.controls.sample(),f.controls.sample());
 }
 assert.deepEqual(got,Array.from({length:10},(_,i)=>attack(i%2?'kick':'action',i+1)));assert.equal(f.controls.dropped,0);
});
test('unrelated unavailable snapshot preserves a held baseline without replaying a kick',t=>{
 const f=fixture(t),old=pad('old',0),held=pad('old',0,[1]);f.pads([old]);f.controls.sample();
 f.pads([held]);assert.deepEqual(f.controls.sample(),attack('kick',1));
 f.pads([]);f.connect(pad('other',3));f.pads([held]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([old]);f.controls.sample();f.pads([held]);assert.deepEqual(f.controls.sample(),attack('kick',2));
});
test('same-slot unavailable connection conservatively rearms a held replacement',t=>{
 const f=fixture(t),old=pad('old',0),replacement=pad('new',0,[1]);f.pads([old]);f.controls.sample();
 f.pads([]);f.connect(pad('new',0));f.pads([replacement]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('new',0)]);f.controls.sample();f.pads([replacement]);assert.deepEqual(f.controls.sample(),attack('kick',1));
});
test('an actual unavailable poll invalidates the old baseline after unrelated notification',t=>{
 const f=fixture(t),old=pad('old',0),held=pad('old',0,[1]);f.pads([old]);f.controls.sample();
 f.pads([]);f.connect(pad('other',3));assert.deepEqual(f.controls.sample(),neutral);
 f.pads([held]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([old]);f.controls.sample();f.pads([held]);assert.deepEqual(f.controls.sample(),attack('kick',1));
});

// A failed optional modifier query is not a device departure observation.
test('keyboard modifier query failure preserves a known idle pad and its next kick',t=>{
 const f=fixture(t),idle=pad('current',0);f.pads([idle]);f.controls.sample();
 f.pads(new Error('temporary query failure'));f.key('KeyE');f.pads([pad('current',0,[1])]);
 assert.deepEqual(f.controls.sample(),attack('action',1));assert.deepEqual(f.controls.sample(),attack('kick',2));assert.deepEqual(f.controls.sample(),neutral);
});
test('ten action/kick edges survive five failed keyboard modifier snapshots',t=>{
 const f=fixture(t),idle=pad('current',0);f.pads([idle]);f.controls.sample();const got=[];
 for(let i=0;i<5;i++){
  f.pads([idle]);assert.deepEqual(f.controls.sample(),neutral);
  f.pads(new Error('temporary query failure'));f.key('KeyE');f.pads([pad('current',0,[1])]);
  got.push(f.controls.sample(),f.controls.sample());
 }
 assert.deepEqual(got,Array.from({length:10},(_,i)=>attack(i%2?'kick':'action',i+1)));assert.equal(f.controls.dropped,0);
});
test('failed keyboard modifier snapshot neither replays a held kick nor carries stale analog aim',t=>{
 const f=fixture(t),idle=pad('current',0),held={...pad('current',0,[1,5,10]),axes:[1,0]};
 f.pads([idle]);f.controls.sample();f.pads([held]);assert.equal(f.controls.sample().act,'kick');
 f.pads(new Error('temporary query failure'));f.key('KeyE');f.pads([held]);
 assert.deepEqual(f.controls.sample(),attack('action',2));assert.equal(f.controls.sample().act,null);
 f.pads([idle]);f.controls.sample();f.pads([pad('current',0,[1])]);assert.deepEqual(f.controls.sample(),attack('kick',3));
});
test('successful empty keyboard snapshot still invalidates ownership and baselines a replacement',t=>{
 const f=fixture(t),idle=pad('current',0);f.pads([idle]);f.controls.sample();
 f.pads([]);f.key('KeyE');f.pads([pad('current',0,[1])]);
 assert.deepEqual(f.controls.sample(),attack('action',1));assert.deepEqual(f.controls.sample(),neutral);
 f.pads([idle]);f.controls.sample();f.pads([pad('current',0,[1])]);assert.deepEqual(f.controls.sample(),attack('kick',2));
});

// A successful auxiliary snapshot can observe a release between samples.
for(const boundary of ['keyboard','connect','disconnect'])test(`${boundary} observation of a released kick rearms the selected pad before the next poll`,t=>{
 const f=fixture(t),idle=pad('current',0),held=pad('current',0,[1]),other=pad('other',3);
 f.pads([idle]);f.controls.sample();f.pads([held]);assert.deepEqual(f.controls.sample(),attack('kick',1));
 f.pads([idle]);
 if(boundary==='keyboard')f.key('KeyE');else if(boundary==='connect')f.connect(other);else f.disconnect(other);
 f.pads([held]);
 if(boundary==='keyboard')assert.deepEqual(f.controls.sample(),attack('action',2));
 assert.deepEqual(f.controls.sample(),attack('kick',boundary==='keyboard'?3:2));assert.deepEqual(f.controls.sample(),neutral);
});
test('ten action/kick edges survive releases observed only by keyboard modifier reads',t=>{
 const f=fixture(t),idle=pad('current',0),held=pad('current',0,[1]);f.pads([idle]);f.controls.sample();
 f.pads([held]);assert.deepEqual(f.controls.sample(),attack('kick',1));const got=[];
 for(let i=0;i<5;i++){
  f.pads([idle]);f.key('KeyE');f.pads([held]);got.push(f.controls.sample(),f.controls.sample());
 }
 assert.deepEqual(got,Array.from({length:10},(_,i)=>attack(i%2?'kick':'action',i+2)));assert.equal(f.controls.dropped,0);
});
test('auxiliary snapshots neither reserve newly held attacks nor replay a still-held kick',t=>{
 const f=fixture(t),idle=pad('current',0),held=pad('current',0,[1]),other=pad('other',3);
 f.pads([idle]);f.controls.sample();f.pads([held]);f.connect(other);f.key('KeyE');f.disconnect(other);
 assert.deepEqual(f.controls.sample(),attack('action',1));assert.deepEqual(f.controls.sample(),attack('kick',2));
 f.connect(other);f.key('KeyE');f.disconnect(other);assert.deepEqual(f.controls.sample(),attack('action',3));assert.deepEqual(f.controls.sample(),neutral);
});
test('incomplete auxiliary button snapshot does not invent a physical release',t=>{
 const f=fixture(t),idle=pad('current',0),held=pad('current',0,[1]);f.pads([idle]);f.controls.sample();
 f.pads([held]);assert.deepEqual(f.controls.sample(),attack('kick',1));
 f.pads([{...idle,buttons:[]}]);f.key('KeyE');f.pads([held]);
 assert.deepEqual(f.controls.sample(),attack('action',2));assert.deepEqual(f.controls.sample(),neutral);
});
