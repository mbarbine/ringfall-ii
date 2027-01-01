// tests/gameplay-standard-pointer-release.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';

const neutral={x:0,z:0,guard:false,run:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const nodes=new Map();
 function node(key){
  if(nodes.has(key))return nodes.get(key);
  const listeners=new Map(),classes=new Set();
  const el={dataset:{},hidden:key==='moves-tray',style:{setProperty(){},removeProperty(){}},
   classList:{add:(...v)=>v.forEach(c=>classes.add(c)),remove:(...v)=>v.forEach(c=>classes.delete(c)),contains:c=>classes.has(c),toggle:(c,on)=>on?classes.add(c):classes.delete(c)},
   addEventListener(type,fn){const list=listeners.get(type)??[];list.push(fn);listeners.set(type,list);},setAttribute(){},setPointerCapture(){},
   fire(type,props={}){const e={type,timeStamp:performance.now(),preventDefault(){this.defaultPrevented=true;},...props};for(const fn of listeners.get(type)??[])fn(e);return e;},
   closest(){return this;}};
  nodes.set(key,el);return el;
 }
 const buttons=['up','run','guard','action','kick'].map(code=>{const el=node(code);el.dataset.control=code;return el;});
 const win=node('window');let hit;
 const doc={getElementById:node,querySelector:node,addEventListener(){},elementFromPoint:()=>hit,
  querySelectorAll:s=>s==='[data-control]'?buttons:buttons.filter(el=>el.classList.contains('held'))};
 for(const [key,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,key,{configurable:true,value});
 t.after(()=>{for(const [key,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,key,d);else delete globalThis[key];});
 const input=new Input(()=>true,undefined,undefined,()=>39);
 const point=(code,type='pointerdown',{id=1,kind='pen',button=0,buttons=1}={})=>
  (type==='pointerdown'?node(code):win).fire(type,{pointerId:id,pointerType:kind,button,buttons});
 return {input,node,point,sample:()=>input.sample(null,39),setHit:code=>{hit=code?node(code):null;}};
}
for(const kind of ['mouse','pen'])for(const [code,modifier] of [['up',{z:-1}],['run',{run:true}],['guard',{guard:true}]])test(`${kind} ${code} releases on primary lift, not final chord release`,t=>{
 const f=fixture(t);f.setHit('kick');f.point(code,'pointerdown',{kind});assert.deepEqual(f.sample(),{...neutral,...modifier});
 f.point(code,'pointermove',{kind,button:2,buttons:3});assert.deepEqual(f.sample(),{...neutral,...modifier});
 const lift=f.point(code,'pointermove',{kind,buttons:2});assert.equal(Boolean(lift.defaultPrevented),false);
 assert.deepEqual(f.sample(),neutral);assert.equal(f.node(code).classList.contains('held'),false);
 f.point(code,'pointerup',{kind,button:2,buttons:0});assert.deepEqual(f.sample(),neutral);assert.deepEqual(f.input.recentCaptures(),[]);
 f.setHit(null);f.point(code,'pointerdown',{kind});assert.deepEqual(f.sample(),{...neutral,...modifier});
 f.point(code,'pointercancel',{kind,buttons:0});assert.deepEqual(f.sample(),neutral);
});
test('pen release keeps another touch and its recorded attack modifier, but not stale Guard',t=>{
 const f=fixture(t);f.point('up','pointerdown',{kind:'touch',id:2});f.point('guard');f.point('action','pointerdown',{kind:'touch',id:3});
 f.point('guard','pointermove',{buttons:2});assert.deepEqual(f.sample(),{...neutral,z:-1,guard:true,act:'action',pressId:1});
 f.point('kick','pointerdown',{kind:'touch',id:4});assert.deepEqual(f.sample(),{...neutral,z:-1,act:'kick',pressId:2});
 f.point('up','pointermove',{kind:'touch',id:2,buttons:0});assert.equal(f.sample().z,-1);
 for(const [code,id] of [['up',2],['action',3],['kick',4]])f.point(code,'pointercancel',{kind:'touch',id,buttons:0});
 assert.deepEqual(f.sample(),neutral);
});
test('capture loss retargeted outside the original element clears its hold without a slide',t=>{
 const f=fixture(t);f.setHit('kick');f.point('guard');f.point('up','pointerdown',{kind:'touch',id:2});
 f.point('guard','lostpointercapture');assert.deepEqual(f.sample(),{...neutral,z:-1});assert.equal(f.node('guard').classList.contains('held'),false);
 f.point('guard','pointerup',{buttons:0});assert.deepEqual(f.sample(),{...neutral,z:-1});assert.deepEqual(f.input.recentCaptures(),[]);
});
test('ten action/kick edges after a pen Guard chord remain ordered, unmodified and individually receipted',t=>{
 const f=fixture(t);f.point('guard');f.point('guard','pointermove',{buttons:3,button:2});f.point('guard','pointermove',{buttons:2});
 for(let i=0;i<10;i++){const code=i%2?'kick':'action';f.point(code,'pointerdown',{kind:'touch',id:i+2});f.point(code,'pointerup',{kind:'touch',id:i+2,buttons:0});}
 const expected=Array.from({length:10},(_,i)=>({...neutral,act:i%2?'kick':'action',pressId:i+1}));
 assert.deepEqual(expected.map(()=>f.sample()),expected);assert.deepEqual(f.sample(),neutral);
 assert.deepEqual(f.input.recentCaptures().map(({act,pressId,status})=>({act,pressId,status})),expected.map(({act,pressId})=>({act,pressId,status:'dispatched'})));
 assert.equal(f.input.rejected??null,null);
});
test('a deliberate touch Guard slide remains one guarded attack',t=>{
 const f=fixture(t);f.setHit('kick');f.point('guard','pointerdown',{kind:'touch'});f.point('guard','pointerup',{kind:'touch',buttons:0});
 assert.deepEqual(f.sample(),{...neutral,guard:true,act:'kick',pressId:1});assert.deepEqual(f.sample(),neutral);
});
test('a detached owner without capture is canceled on movement, independently of other touches',t=>{
 const f=fixture(t);f.point('up','pointerdown',{kind:'mouse'});f.point('run','pointerdown',{kind:'touch',id:2});
 f.node('up').isConnected=false;f.point('up','pointermove',{kind:'mouse',buttons:1});
 assert.deepEqual(f.sample(),{...neutral,run:true});assert.equal(f.node('up').classList.contains('held'),false);
 f.point('run','pointercancel',{kind:'touch',id:2,buttons:0});assert.deepEqual(f.sample(),neutral);
});
test('a detached Guard cannot turn its eventual release into a new contextual attack',t=>{
 const f=fixture(t);f.setHit('kick');f.point('guard','pointerdown',{kind:'touch'});f.node('guard').isConnected=false;
 f.point('guard','pointerup',{kind:'touch',buttons:0});assert.deepEqual(f.input.recentCaptures(),[]);assert.deepEqual(f.sample(),neutral);
});

for(const kind of ['mouse','pen'])test(`${kind} reentry without the initiating button retires stale Guard and leaves a queued Kick intact`,t=>{
 const f=fixture(t);f.point('guard','pointerdown',{kind});
 f.point('kick','pointerdown',{id:2,kind:'touch'});f.setHit('action');
 f.point('guard','pointerover',{kind,buttons:0});
 assert.deepEqual(f.sample(),{...neutral,guard:true,act:'kick',pressId:1});
 assert.deepEqual(f.sample(),neutral);assert.equal(f.input.touches.has(1),false);
});
for(const type of ['touchend','touchcancel'])test(`${type} releases stranded touch controls only after the final contact`,t=>{
 const f=fixture(t);f.point('guard','pointerdown',{kind:'touch'});f.point('run','pointerdown',{kind:'pen',id:2});
 f.node('window').fire(type,{touches:[{}]});assert.deepEqual(f.sample(),{...neutral,guard:true,run:true});
 f.node('window').fire(type,{touches:[]});assert.deepEqual(f.sample(),{...neutral,run:true});
 assert.equal(f.node('guard').classList.contains('held'),false);
});
for(const change of ['detach','disabled','rebind','resting','fieldset'])test(`${change}: stale Guard cannot modify an attack after the control becomes unavailable`,t=>{
 const f=fixture(t),el=f.node('guard');f.point('guard','pointerdown',{kind:'touch'});
 if(change==='detach')el.isConnected=false;
 if(change==='disabled')el.disabled=true;
 if(change==='rebind')el.dataset.command='action';
 if(change==='resting')el.dataset.resting='';
 if(change==='fieldset')el.matches=s=>s===':disabled';
 f.point('kick','pointerdown',{kind:'touch',id:3});
 assert.deepEqual(f.sample(),{...neutral,act:'kick',pressId:1});
 assert.deepEqual(f.sample(),neutral);assert.equal(el.classList.contains('held'),false);
});
test('a legitimately recaptured Guard survives the previous button’s capture loss',t=>{
 const f=fixture(t);let captured=true;f.node('guard').hasPointerCapture=()=>captured;
 f.point('guard');f.point('guard','lostpointercapture');assert.equal(f.input.aim.guard,true);
 captured=false;f.point('guard','lostpointercapture');assert.deepEqual(f.sample(),neutral);
});
test('a completed pointer with no future release retains one attack without stranding Guard or Run',t=>{
 const f=fixture(t);
 for(const code of ['guard','run','action']) {
  f.node(code).setPointerCapture=()=>{throw new DOMException('inactive','NotFoundError');};
  f.point(code);
 }
 assert.equal(f.input.touches.size,0);
 assert.deepEqual(f.sample(),{...neutral,act:'action',pressId:1});assert.deepEqual(f.sample(),neutral);
});
test('a new primary contact with a reused ID retires its previous hold before guessing the chord',t=>{
 const f=fixture(t);f.point('guard','pointerdown',{kind:'touch'});
 f.point('guard','pointerdown',{kind:'touch',id:2});
 f.node('window').fire('pointerdown',{pointerId:1,pointerType:'touch',button:0,buttons:1});
 assert.equal(f.input.touches.has(1),false);assert.equal(f.input.touches.has(2),true);
 f.node('window').fire('pointerdown',{pointerId:2,pointerType:'touch',button:0,buttons:1});
 f.point('kick','pointerdown',{kind:'touch',id:2});
 assert.deepEqual(f.sample(),{...neutral,act:'kick',pressId:1});
});

// Match the thumbstick's lifetime boundary on the ordinary control buttons.
// These DOM-event fixtures exercise dispatch, not rendered combat or physical devices.
for(const [kind,code] of [['mouse','run'],['pen','guard']])test(`${kind}: a nonprimary down after missed primary release clears ${code} before the next attack`,t=>{
 const f=fixture(t);f.point(code,'pointerdown',{kind});
 const e=f.node('window').fire('pointerdown',{pointerId:1,pointerType:kind,button:2,buttons:2});
 assert.equal(Boolean(e.defaultPrevented),false);
 f.point('action','pointerdown',{id:2,kind:'touch'});
 assert.deepEqual(f.sample(),{...neutral,act:'action',pressId:1});
 assert.equal(f.input.touches.has(1),false);assert.equal(f.node(code).classList.contains('held'),false);
 assert.deepEqual(f.sample(),neutral);
});
for(const type of ['pointermove','pointerover'])test(`${type}: a changed known device retires the old touch Guard before Kick`,t=>{
 const f=fixture(t);f.point('guard','pointerdown',{kind:'touch'});
 f.point('guard',type,{kind:'mouse',buttons:1});
 f.point('kick','pointerdown',{id:2,kind:'touch'});
 assert.deepEqual(f.sample(),{...neutral,act:'kick',pressId:1});
 assert.equal(f.input.touches.has(1),false);assert.deepEqual(f.sample(),neutral);
});
test('a reused pointer ID with a different device and a held primary chord cannot strand Run',t=>{
 const f=fixture(t);f.point('run','pointerdown',{kind:'touch'});
 f.node('window').fire('pointerdown',{pointerId:1,pointerType:'pen',button:2,buttons:3});
 f.point('kick','pointerdown',{id:2,kind:'touch'});
 assert.deepEqual(f.sample(),{...neutral,act:'kick',pressId:1});assert.deepEqual(f.sample(),neutral);
});
test('a different-device pointerup is cancellation, never a Guard slide',t=>{
 const f=fixture(t);f.setHit('kick');f.point('guard','pointerdown',{kind:'touch'});
 f.point('guard','pointerup',{kind:'mouse',buttons:0});
 assert.deepEqual(f.input.recentCaptures(),[]);assert.deepEqual(f.sample(),neutral);
 assert.equal(f.node('guard').classList.contains('held'),false);
});
test('a genuine secondary chord and an unrelated device preserve their own live modifiers',t=>{
 const f=fixture(t);f.point('run','pointerdown',{kind:'mouse'});
 f.node('window').fire('pointerdown',{pointerId:1,pointerType:'mouse',button:2,buttons:3});
 f.point('run','pointerover',{id:2,kind:'pen',buttons:0});
 assert.deepEqual(f.sample(),{...neutral,run:true});
 f.point('action','pointerdown',{id:3,kind:'touch'});
 assert.deepEqual(f.sample(),{...neutral,run:true,act:'action',pressId:1});
 f.point('run','pointerup',{kind:'mouse',buttons:0});assert.deepEqual(f.sample(),neutral);
});
test('unknown device type does not prove reuse and a genuine Guard slide still works',t=>{
 const f=fixture(t);f.setHit('kick');f.point('guard','pointerdown',{kind:'touch'});
 f.point('guard','pointerover',{kind:'',buttons:1});
 assert.equal(f.input.aim.guard,true);
 f.point('guard','pointerup',{kind:'',buttons:0});
 assert.deepEqual(f.sample(),{...neutral,guard:true,act:'kick',pressId:1});assert.deepEqual(f.sample(),neutral);
});
test('ten alternating presses after nonprimary reentry retain unique IDs and no stale Guard',t=>{
 const f=fixture(t);f.point('guard','pointerdown',{kind:'pen'});
 f.node('window').fire('pointerdown',{pointerId:1,pointerType:'pen',button:2,buttons:2});
 for(let i=0;i<10;i++){
  const code=i%2?'kick':'action',id=i+2;
  f.point(code,'pointerdown',{kind:'touch',id});f.point(code,'pointerup',{kind:'touch',id,buttons:0});
 }
 const expected=Array.from({length:10},(_,i)=>({...neutral,act:i%2?'kick':'action',pressId:i+1}));
 assert.deepEqual(expected.map(()=>f.sample()),expected);assert.deepEqual(f.sample(),neutral);
 assert.deepEqual(f.input.recentCaptures().map(({pressId,act,status})=>({pressId,act,status})),expected.map(({pressId,act})=>({pressId,act,status:'dispatched'})));
});

// A final secondary-button release after a missed primary-up is cancellation,
// not the deliberate primary release required to book a Guard-slide attack.
for(const [kind,button,buttons] of [['mouse',2,3],['mouse',1,5],['pen',2,3]])test(`${kind} button ${button}: final secondary release after a missed primary-up cannot book a Guard slide`,t=>{
 const f=fixture(t);f.setHit('kick');f.point('guard','pointerdown',{kind});
 f.point('guard','pointermove',{kind,button,buttons});
 f.point('guard','pointerup',{kind,button,buttons:0});
 assert.deepEqual(f.input.recentCaptures(),[]);assert.deepEqual(f.sample(),neutral);
 assert.equal(f.input.touches.has(1),false);assert.equal(f.node('guard').classList.contains('held'),false);
});
test('a final secondary release with unspecified device type still cancels a known pen owner',t=>{
 const f=fixture(t);f.setHit('kick');f.point('guard','pointerdown',{kind:'pen'});
 f.point('guard','pointerup',{kind:'',button:2,buttons:0});
 assert.deepEqual(f.input.recentCaptures(),[]);assert.deepEqual(f.sample(),neutral);
});
test('a canceled secondary release preserves an already captured guarded Action without adding a Kick',t=>{
 const f=fixture(t);f.point('guard','pointerdown',{kind:'pen'});
 f.point('action','pointerdown',{kind:'touch',id:2});f.setHit('kick');
 f.point('guard','pointerup',{kind:'pen',button:2,buttons:0});
 assert.deepEqual(f.sample(),{...neutral,guard:true,act:'action',pressId:1});assert.deepEqual(f.sample(),neutral);
 assert.deepEqual(f.input.recentCaptures().map(({act,pressId,status})=>({act,pressId,status})),[{act:'action',pressId:1,status:'dispatched'}]);
});
test('secondary release cannot cancel an independent touch Guard or manufacture its attack',t=>{
 const f=fixture(t);f.setHit('kick');f.point('guard','pointerdown',{kind:'mouse'});
 f.point('guard','pointerdown',{kind:'touch',id:2});
 f.point('guard','pointerup',{kind:'mouse',button:2,buttons:0});
 assert.deepEqual(f.input.recentCaptures(),[]);assert.deepEqual(f.sample(),{...neutral,guard:true});
 assert.equal(f.input.touches.has(2),true);assert.equal(f.node('guard').classList.contains('held'),true);
 f.point('guard','pointerup',{kind:'touch',id:2,buttons:0});
 assert.deepEqual(f.sample(),{...neutral,guard:true,act:'kick',pressId:1});assert.deepEqual(f.sample(),neutral);
});
for(const kind of ['mouse','pen'])test(`${kind}: deliberate primary Guard release still books exactly one slide`,t=>{
 const f=fixture(t);f.setHit('kick');f.point('guard','pointerdown',{kind});
 f.point('guard','pointerup',{kind,button:0,buttons:0});
 assert.deepEqual(f.sample(),{...neutral,guard:true,act:'kick',pressId:1});assert.deepEqual(f.sample(),neutral);
 assert.equal(f.input.recentCaptures().length,1);
});
