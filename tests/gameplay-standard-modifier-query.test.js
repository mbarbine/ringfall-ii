// tests/gameplay-standard-modifier-query.test.js
// Auxiliary modifier failure must not retire an observed controller baseline.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';

const pad=(pressed=[],axes=[0,0])=>({index:0,id:'selected',connected:true,axes,buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i)}))});
const neutral={x:0,z:0,guard:false,run:false,act:null};
function fixture(run,rules=39){
 const prior=new Map(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const listeners=new Map();let snapshot=[],active=true;
 const node={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){}};
 const fire=(type,fields={})=>{const e={type,timeStamp:performance.now(),preventDefault(){},...fields};for(const fn of listeners.get(type)??[])fn(e);};
 try{
  Object.defineProperties(globalThis,{
   window:{configurable:true,value:{addEventListener(type,fn){const list=listeners.get(type)??[];list.push(fn);listeners.set(type,list);}}},
   document:{configurable:true,value:{addEventListener(){},getElementById:()=>node,querySelector:()=>node,querySelectorAll:()=>[]}},
   navigator:{configurable:true,value:{getGamepads(){if(snapshot instanceof Error)throw snapshot;return snapshot;}}},
  });
  const input=new Input(()=>active,undefined,undefined,()=>rules);
  return run({input,active:value=>{active=value;},pads:value=>{snapshot=value;},sample:()=>input.sample(null,rules),poll:()=>input.pollGamepad(true),key:code=>{fire('keydown',{code});fire('keyup',{code});},connect:gamepad=>fire('gamepadconnected',{gamepad}),disconnect:gamepad=>fire('gamepaddisconnected',{gamepad})});
 }finally{for(const [k,d] of prior)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
const failure=()=>new Error('temporarily unavailable');
const actions=rows=>rows.map(r=>[r.act,r.pressId]);
const edge=(act,pressId)=>({...neutral,act,pressId});

test('keyboard Action does not swallow the next controller kick after a transient modifier query',()=>fixture(f=>{
 f.pads([pad()]);assert.deepEqual(f.sample(),neutral);
 f.pads(failure());f.key('KeyE');f.pads([pad([1])]);
 assert.deepEqual(f.sample(),edge('action',1));assert.deepEqual(f.sample(),edge('kick',2));assert.deepEqual(f.sample(),neutral);
}));
test('ten alternating Action and kick edges retain their original order and receipt IDs',()=>fixture(f=>{
 f.pads([pad()]);f.sample();const rows=[];
 for(let i=0;i<5;i++){
  f.pads([pad()]);assert.deepEqual(f.sample(),neutral);
  f.pads(failure());f.key('KeyE');f.pads([pad([1])]);rows.push(f.sample(),f.sample());
 }
 assert.deepEqual(actions(rows),Array.from({length:10},(_,i)=>[i%2?'kick':'action',i+1]));
 assert.deepEqual(f.input.recentCaptures().map(r=>[r.pressId,r.status]),Array.from({length:10},(_,i)=>[i+1,'dispatched']));
 assert.deepEqual(f.sample(),neutral);
}));
test('an unavailable aim preview does not discard the idle baseline or leak stale modifiers',()=>fixture(f=>{
 f.pads([pad([5,10],[1,0])]);f.sample();f.pads([pad()]);f.poll();
 f.pads(failure());assert.deepEqual(f.input.aim,neutral);
 f.pads([pad([1])]);assert.equal(f.sample().act,'kick');assert.deepEqual(f.sample(),neutral);
}));
test('a transient movement modifier read leaves the next controller attack eligible',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads(failure());f.key('KeyD');
 f.pads([pad([1])]);assert.equal(f.sample().act,'kick');assert.equal(f.sample().act,null);
}));
test('held kick is not duplicated by transient query failure',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([1,5,10],[1,0])]);assert.equal(f.sample().act,'kick');
 f.pads(failure());f.key('KeyE');f.pads([pad([1,5,10],[1,0])]);
 assert.deepEqual(f.sample(),edge('action',2));assert.equal(f.sample().act,null);
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',3));
}));
for(const [name,read] of [['permission denial',f=>{f.pads(new DOMException('denied','SecurityError'));f.key('KeyE');}],['successful absence',f=>{f.pads([]);f.key('KeyE');}],['unavailable poll',f=>{f.pads(failure());f.poll();f.key('KeyE');}],['explicit clear',f=>{f.pads(failure());f.input.clear();f.key('KeyE');}]])test(`${name} still rearms conservatively`,()=>fixture(f=>{
 f.pads([pad()]);f.sample();read(f);f.pads([pad([1])]);
 assert.deepEqual(f.sample(),edge('action',1));assert.deepEqual(f.sample(),neutral);
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',2));
}));
test('archived rules retain their existing local query behavior',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads(failure());f.key('KeyE');f.pads([pad([1])]);
 assert.equal(f.sample().act,'action');assert.equal(f.sample().act,null);
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.equal(f.sample().act,'kick');
},38));

const otherPad={...pad(),index:1,id:'other'};
for(const [name,observe] of [['keyboard',f=>f.key('KeyE')],['aim',f=>assert.deepEqual(f.input.aim,neutral)],['connect',f=>f.connect(otherPad)],['disconnect',f=>f.disconnect(otherPad)]])test(`observed ${name} release rearms the next selected controller kick`,()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',1));
 f.pads([pad()]);observe(f);f.pads([pad([1])]);
 if(name==='keyboard')assert.deepEqual(f.sample(),edge('action',2));
 assert.deepEqual(f.sample(),edge('kick',name==='keyboard'?3:2));assert.deepEqual(f.sample(),neutral);
}));
test('ten alternating observed releases preserve all selected controller kick edges',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([1])]);assert.equal(f.sample().act,'kick');const rows=[];
 for(let i=0;i<5;i++){
  f.pads([pad()]);f.key('KeyE');f.pads([pad([1])]);rows.push(f.sample(),f.sample());
 }
 assert.deepEqual(actions(rows),Array.from({length:10},(_,i)=>[i%2?'kick':'action',i+2]));assert.deepEqual(f.sample(),neutral);
}));
test('an absent auxiliary button record does not rearm a held kick',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([1])]);assert.equal(f.sample().act,'kick');
 const incomplete=pad([1]);delete incomplete.buttons[1];f.pads([incomplete]);assert.deepEqual(f.input.aim,neutral);
 f.pads([pad([1])]);assert.deepEqual(f.sample(),neutral);
}));
test('a pressed auxiliary observation does not consume a new controller edge',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([1])]);assert.deepEqual(f.input.aim,neutral);
 assert.deepEqual(f.sample(),edge('kick',1));assert.deepEqual(f.sample(),neutral);
}));
test('an unavailable unrelated connect snapshot does not retire the selected controller',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads(failure());f.connect(otherPad);
 f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',1));assert.deepEqual(f.sample(),neutral);
}));
test('same selected device connection with unavailable snapshot still invalidates the old baseline',()=>fixture(f=>{
 const first=pad();f.pads([first]);f.sample();f.pads(failure());f.connect(first);
 f.pads([pad([1])]);assert.deepEqual(f.sample(),neutral);
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',1));
}));
test('archived rules do not rearm a held controller from an auxiliary release',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([1])]);assert.equal(f.sample().act,'kick');
 f.pads([pad()]);assert.deepEqual(f.input.aim,neutral);f.pads([pad([1])]);assert.equal(f.sample().act,null);
},38));

// Incomplete polls are observations of unknown button state, not releases.
const partialPad=(pressed=[],missing=1)=>{const p=pad(pressed);delete p.buttons[missing];return p;};
test('sparse poll dispatches the queued keyboard action without replaying a held kick',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',1));
 f.pads([partialPad([1])]);f.key('KeyE');assert.deepEqual(f.sample(),edge('action',2));
 f.pads([pad([1])]);assert.deepEqual(f.sample(),neutral);
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',3));
}));
test('shortened poll retains the held baseline until a real release',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',1));
 f.pads([{...pad(),buttons:pad().buttons.slice(0,1)}]);assert.deepEqual(f.sample(),neutral);
 f.pads([pad([1])]);assert.deepEqual(f.sample(),neutral);
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',2));
}));
test('incomplete first snapshot baselines unknown buttons conservatively',()=>fixture(f=>{
 f.pads([partialPad()]);assert.deepEqual(f.sample(),neutral);
 f.pads([pad([1])]);assert.deepEqual(f.sample(),neutral);
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',1));
}));
test('clear tolerates an incomplete snapshot without inheriting a held attack',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',1));
 f.pads([partialPad([1])]);f.input.clear();f.pads([pad([1])]);assert.deepEqual(f.sample(),neutral);
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',2));
}));
test('ten ordered action and kick edges survive partial polls after known releases',()=>fixture(f=>{
 f.pads([pad()]);f.sample();const rows=[];
 for(let i=0;i<5;i++){
  f.pads([pad()]);f.poll();f.pads([partialPad()]);f.poll();f.key('KeyE');
  f.pads([pad([1])]);rows.push(f.sample(),f.sample());
 }
 assert.deepEqual(actions(rows),Array.from({length:10},(_,i)=>[i%2?'kick':'action',i+1]));
 assert.deepEqual(f.input.recentCaptures().map(r=>[r.pressId,r.status]),Array.from({length:10},(_,i)=>[i+1,'dispatched']));
 assert.deepEqual(f.sample(),neutral);
}));

// A Guard+View chord consumes Guard until a real bumper release, including
// release observations made between polling callbacks.
function heldThrow(f){
 f.pads([pad()]);assert.deepEqual(f.sample(),neutral);
 f.pads([pad([5,8])]);assert.deepEqual(f.sample(),edge('throw',1));
 assert.deepEqual(f.sample(),neutral);
}
for(const [name,observe] of [['aim',f=>assert.deepEqual(f.input.aim,neutral)],['connect',f=>f.connect(otherPad)],['disconnect',f=>f.disconnect(otherPad)]])test(`bumper release observed by ${name} ends the consumed chord`,()=>fixture(f=>{
 heldThrow(f);f.pads([pad()]);observe(f);
 f.pads([pad([5])]);f.key('KeyE');
 assert.deepEqual(f.sample(),{...edge('action',2),guard:true});
 assert.deepEqual(f.sample(),{...neutral,guard:true});
}));
test('keyboard observation of bumper release restores held Guard before the next poll',()=>fixture(f=>{
 heldThrow(f);f.pads([pad()]);f.key('KeyE');
 f.pads([pad([5])]);f.key('KeyK');
 assert.deepEqual(f.sample(),edge('action',2));
 assert.deepEqual(f.sample(),{...edge('kick',3),guard:true});
 assert.deepEqual(f.sample(),{...neutral,guard:true});
}));
test('an absent bumper observation cannot release a consumed chord',()=>fixture(f=>{
 heldThrow(f);f.pads([partialPad([5,8],5)]);assert.deepEqual(f.input.aim,neutral);
 f.pads([pad([5])]);f.key('KeyE');assert.deepEqual(f.sample(),edge('action',2));assert.deepEqual(f.sample(),neutral);
}));
test('archived chord release remains poll-owned',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([5,12])]);assert.equal(f.sample().act,'kung');
 f.pads([pad()]);assert.deepEqual(f.input.aim,neutral);f.pads([pad([5])]);assert.equal(f.input.aim.guard,false);
},38));

// Input resets discard commands, not evidence that a physical chord ended.
for(const [name,snapshot] of [
 ['sparse bumper',()=>partialPad([5,8],5)],
 ['shortened buttons',()=>({...pad([5,8]),buttons:pad().buttons.slice(0,5)})],
 ['unknown bumper',()=>{const p=pad([5,8]);p.buttons[5]={};return p;}],
])test(`reset with ${name} cannot restore consumed Guard`,()=>fixture(f=>{
 heldThrow(f);f.pads([snapshot()]);f.input.clear();
 f.pads([pad([5])]);f.key('KeyE');assert.deepEqual(f.sample(),edge('action',2));
 assert.deepEqual(f.sample(),neutral);
 f.pads([pad()]);f.poll();f.pads([pad([5])]);f.key('KeyK');
 assert.deepEqual(f.sample(),{...edge('kick',3),guard:true});
}));
test('reset with an explicit bumper release restores the next Guard press',()=>fixture(f=>{
 heldThrow(f);f.pads([pad()]);f.input.clear();
 f.pads([pad([5])]);f.key('KeyE');assert.deepEqual(f.sample(),{...edge('action',2),guard:true});
}));
test('reset with confirmed absence retires the old device chord',()=>fixture(f=>{
 heldThrow(f);f.pads([]);f.input.clear();
 f.pads([pad([5])]);f.key('KeyE');assert.deepEqual(f.sample(),{...edge('action',2),guard:true});
}));
test('archived reset retains its missing-bumper chord behavior',()=>fixture(f=>{
 f.pads([pad()]);f.sample();f.pads([pad([5,12])]);assert.equal(f.sample().act,'kung');
 const p=pad();p.buttons.length=5;f.pads([p]);f.input.clear();
 f.pads([pad([5])]);assert.equal(f.input.aim.guard,true);
},38));

// An observed inactive press belongs to the menu, not the next combat tick.
for(const [name,establish] of [['first',false],['known',true]])test(`${name} inactive aim snapshot cannot arm a held kick`,()=>fixture(f=>{
 if(establish){f.pads([pad()]);f.poll();}
 f.active(false);f.pads([pad([1])]);assert.deepEqual(f.input.aim,neutral);
 f.active(true);f.key('KeyE');
 assert.deepEqual(f.sample(),edge('action',1));assert.deepEqual(f.sample(),neutral);
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',2));
 assert.deepEqual(f.input.recentCaptures().map(r=>[r.pressId,r.status]),[[1,'dispatched'],[2,'dispatched']]);
}));
test('unrelated connect observation while inactive cannot arm a held kick',()=>fixture(f=>{
 f.pads([pad()]);f.poll();f.active(false);f.pads([pad([1]),otherPad]);f.connect(otherPad);
 f.active(true);assert.deepEqual(f.sample(),neutral);
 f.pads([pad(),otherPad]);f.poll();f.pads([pad([1]),otherPad]);assert.deepEqual(f.sample(),edge('kick',1));
}));
test('inactive unknown button record cannot manufacture a release',()=>fixture(f=>{
 f.pads([pad()]);f.poll();f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',1));
 f.active(false);f.pads([partialPad([1])]);assert.deepEqual(f.input.aim,neutral);
 f.active(true);f.pads([pad([1])]);assert.deepEqual(f.sample(),neutral);
}));
test('inactive observed idle leaves the next active kick eligible',()=>fixture(f=>{
 f.active(false);f.pads([pad()]);assert.deepEqual(f.input.aim,neutral);
 f.active(true);f.pads([pad([1])]);assert.deepEqual(f.sample(),edge('kick',1));
}));
test('archived inactive auxiliary observations preserve prior behavior',()=>fixture(f=>{
 f.pads([pad()]);f.poll();f.active(false);f.pads([pad([1])]);assert.deepEqual(f.input.aim,neutral);
 f.active(true);assert.equal(f.sample().act,'kick');
},38));

// Steering follows the same physical-observation boundary as button edges.
test('inactive aim observation cannot arm an already held stick on resume',()=>fixture(f=>{
 f.pads([pad()]);f.poll();f.active(false);f.pads([pad([],[1,0])]);assert.equal(f.input.aim.x,1);
 f.active(true);f.poll();f.pads([pad()]);assert.deepEqual(f.sample(),neutral);
}));
test('an active auxiliary neutral observation rearms the next physical flick',()=>fixture(f=>{
 f.pads([pad()]);f.poll();f.pads([pad([],[1,0])]);assert.equal(f.sample().x,1);
 f.pads([pad()]);assert.deepEqual(f.input.aim,neutral);
 f.pads([pad([],[-1,0])]);f.poll();f.pads([pad()]);assert.deepEqual(f.sample(),{...neutral,x:-1});
 assert.deepEqual(f.sample(),neutral);
}));
test('an incomplete polling axis snapshot cannot rearm a continuously held stick',()=>fixture(f=>{
 f.pads([pad()]);f.poll();f.pads([pad([],[1,0])]);assert.equal(f.sample().x,1);
 f.pads([pad([],[])]);f.poll();f.pads([pad([],[1,0])]);f.poll();f.pads([pad()]);
 assert.deepEqual(f.sample(),neutral);
}));
test('active auxiliary deflection must not consume a fresh movement flick',()=>fixture(f=>{
 f.pads([pad()]);f.poll();f.pads([pad([],[0,-1])]);assert.equal(f.input.aim.z,-1);
 f.poll();f.pads([pad()]);assert.deepEqual(f.sample(),{...neutral,z:-1});assert.deepEqual(f.sample(),neutral);
}));
test('archived rules retain no queued stick flick across polls',()=>fixture(f=>{
 f.pads([pad()]);f.poll();f.pads([pad([],[1,0])]);f.poll();f.pads([pad()]);assert.deepEqual(f.sample(),neutral);
},38));
