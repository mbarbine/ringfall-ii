// tests/standard-input-ownership.test.js
// Keep native widget ownership and physical edge identity outside combat.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';

function fixture(run){
  const prior=new Map(['window','document','navigator'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const nodes=new Map();
  function node(key){
    if(nodes.has(key))return nodes.get(key);
    const handlers=new Map(),classes=new Set();
    const el={dataset:{},hidden:key==='moves-tray',disabled:false,
      style:{setProperty(){},removeProperty(){}},
      classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle:(k,v)=>v?classes.add(k):classes.delete(k)},
      setAttribute(){},setPointerCapture(){},
      addEventListener(type,fn,options){const list=handlers.get(type)??[];list.push({fn,capture:options===true||options?.capture===true});handlers.set(type,list);},
      fire(type,fields={}){
        const e={type,timeStamp:performance.now(),isTrusted:false,repeat:false,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...fields};
        const list=handlers.get(type)??[];
        for(const {fn,capture} of list)if(capture)fn(e);
        if(!fields.stopped)for(const {fn,capture} of list)if(!capture)fn(e);
        return e;
      },
      closest(selector){return selector==='[data-control]'&&el.dataset.control?el:null;}
    };
    nodes.set(key,el);return el;
  }
  const win=node('window'),attack=node('punch'),guard=node('guard');
  attack.dataset.control='punch';guard.dataset.control='guard';
  let target=null,active=true;
  try{
    Object.defineProperties(globalThis,{
      window:{configurable:true,value:win},
      document:{configurable:true,value:{getElementById:node,querySelector:node,addEventListener(){},elementFromPoint:()=>target,querySelectorAll:s=>s==='[data-control]'?[attack,guard]:[]}},
      navigator:{configurable:true,value:{getGamepads:()=>[]}},
    });
    const input=new Input(()=>active,undefined,undefined,()=>39);
    input.resolveCall=act=>({...input.aim,act});
    return run({input,win,attack,guard,down:(code,fields)=>win.fire('keydown',{code,...fields}),up:code=>win.fire('keyup',{code}),sample:()=>input.sample(null,39),target:value=>{target=value;},active:value=>{active=value;}});
  }finally{
    for(const [key,descriptor] of prior)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}
const neutral={x:0,z:0,guard:false,run:false,act:null};
const actions=f=>f.input.recentCaptures().map(x=>x.act);

test('a consumed combat key never creates a capture or steering edge',()=>fixture(f=>{
  f.down('KeyJ',{defaultPrevented:true});f.down('KeyW',{defaultPrevented:true});f.down('KeyI',{defaultPrevented:true});
  assert.deepEqual(f.sample(),neutral);assert.deepEqual(actions(f),[]);assert.equal(f.input.pendingMovement,false);
}));
test('IME composition cannot become combat, movement, or Guard',()=>fixture(f=>{
  for(const code of ['KeyK','KeyD','KeyI'])assert.equal(f.down(code,{isComposing:true}).defaultPrevented,false);
  assert.deepEqual(f.sample(),neutral);assert.deepEqual(actions(f),[]);
}));
test('native form controls and editable descendants retain their keys',()=>fixture(f=>{
  const targets=[{isContentEditable:true},{closest:s=>s.includes('textarea')?{}:null},{closest:s=>s.includes('select')?{}:null}];
  for(const target of targets){for(const code of ['KeyJ','ArrowRight','Space'])assert.equal(f.down(code,{target}).defaultPrevented,false);assert.deepEqual(f.sample(),neutral);}
  assert.deepEqual(actions(f),[]);
}));
test('duplicate non-repeat keydowns and repeat notifications cannot synthesize another attack',()=>fixture(f=>{
  f.down('KeyJ');f.down('KeyJ');f.down('KeyJ',{repeat:true});
  assert.equal(f.sample().pressId,1);assert.deepEqual(f.sample(),neutral);
  f.up('KeyJ');f.down('KeyJ');assert.equal(f.sample().pressId,2);assert.deepEqual(f.sample(),neutral);
  assert.deepEqual(actions(f),['punch','punch']);
}));
test('duplicate Guard notifications do not refresh a physical brake tap',()=>fixture(f=>{
  f.down('KeyI');f.sample();f.sample();const remaining=f.input.guardTap;
  f.down('KeyI');assert.equal(f.input.guardTap,remaining);
  f.up('KeyI');f.down('KeyI');assert.equal(f.input.guardTap,10);
}));
test('focused native buttons own Space while ordinary running attacks remain available',()=>fixture(f=>{
  const target={closest:s=>s==='button'?{}:null};
  assert.equal(f.down('Space',{target}).defaultPrevented,false);assert.deepEqual(f.sample(),neutral);
  f.down('ShiftLeft',{target});f.down('KeyD',{target});f.down('KeyJ',{target});
  assert.deepEqual(f.sample(),{...neutral,x:1,run:true,act:'punch',pressId:1});
  for(const key of ['ShiftLeft','KeyD','KeyJ'])f.up(key);
  assert.deepEqual(f.sample(),neutral);
}));
test('focused composite and activation widgets retain native navigation keys',()=>fixture(f=>{
  for(const [key,role] of [['Space','summary'],['Space',"[role='switch']"],['ArrowLeft',"[role='tablist']"],['ArrowDown',"[role='grid']"]]){
    const target={closest:s=>s.includes(role)?{}:null};
    assert.equal(f.down(key,{target}).defaultPrevented,false);assert.deepEqual(f.sample(),neutral);
  }
  assert.deepEqual(actions(f),[]);
  f.down('Space');assert.equal(f.sample().act,'jump');
}));
test('consumed pointer and accessible click events do not dispatch duplicate actions',()=>fixture(f=>{
  f.attack.fire('pointerdown',{pointerId:1,defaultPrevented:true});f.win.fire('pointerup',{pointerId:1});
  f.attack.fire('click',{detail:0,defaultPrevented:true});assert.deepEqual(f.sample(),neutral);assert.deepEqual(actions(f),[]);
  f.attack.fire('click',{detail:0});assert.equal(f.sample().pressId,1);assert.deepEqual(f.sample(),neutral);
}));
test('a consumed Guard release still clears pointer ownership but cannot become a strike',()=>fixture(f=>{
  f.guard.fire('pointerdown',{pointerId:2});f.target(f.attack);
  f.win.fire('pointerup',{pointerId:2,defaultPrevented:true});
  assert.equal(f.input.touches.size,0);assert.equal(f.input.aim.guard,false);assert.deepEqual(actions(f),[]);
  assert.equal(f.sample().act,null);
}));

test('an auto-repeat notification cannot acquire movement, Run or Guard after a consumed keydown',()=>fixture(f=>{
  for(const key of ['KeyW','ShiftLeft','KeyI'])f.down(key,{defaultPrevented:true});
  for(const key of ['KeyW','ShiftLeft','KeyI'])f.down(key,{repeat:true});
  assert.deepEqual(f.sample(),neutral);assert.equal(f.input.pendingMovement,false);
  assert.deepEqual(actions(f),[]);
  for(const key of ['KeyW','ShiftLeft','KeyI'])f.up(key);
  f.down('ShiftLeft');f.down('KeyW');f.down('KeyI');
  assert.deepEqual(f.sample(),{...neutral,z:-1,run:true,guard:true});
}));
test('clearing input requires a fresh physical press instead of a repeat rearming prior holds',()=>fixture(f=>{
  f.down('KeyD');f.down('ShiftLeft');f.down('KeyI');
  assert.deepEqual(f.sample(),{...neutral,x:1,run:true,guard:true});
  f.input.clear();
  for(const key of ['KeyD','ShiftLeft','KeyI'])f.down(key,{repeat:true});
  assert.deepEqual(f.sample(),neutral);assert.equal(f.input.pendingMovement,false);
  for(const key of ['KeyD','ShiftLeft','KeyI'])f.up(key);
  f.down('KeyD');f.down('KeyK');
  assert.deepEqual(f.sample(),{...neutral,x:1,act:'kick',pressId:1});
}));

test('ten fresh trusted Action and Kick presses survive lost keyup with ordered dispatch receipts',()=>fixture(f=>{
  const expected=Array.from({length:10},(_,i)=>i%2?'kick':'action');
  for(let i=0;i<10;i++)f.down(i%2?'KeyK':'KeyE',{isTrusted:true,repeat:false});
  assert.deepEqual(f.input.recentCaptures().map(x=>[x.pressId,x.act,x.status]),expected.map((act,i)=>[i+1,act,'captured']));
  assert.deepEqual(expected.map(()=>f.sample()).map(x=>[x.pressId,x.act]),expected.map((act,i)=>[i+1,act]));
  assert.deepEqual(f.sample(),neutral);
  assert.deepEqual(f.input.recentCaptures().map(x=>[x.pressId,x.act,x.status]),expected.map((act,i)=>[i+1,act,'dispatched']));
}));
test('a fresh trusted down consumed by a widget retires stale movement and Run without capturing',()=>fixture(f=>{
  f.down('KeyW',{isTrusted:true,repeat:false});f.down('ShiftLeft',{isTrusted:true,repeat:false});
  assert.deepEqual(f.sample(),{...neutral,z:-1,run:true});
  for(const code of ['KeyW','ShiftLeft'])f.down(code,{isTrusted:true,repeat:false,defaultPrevented:true});
  assert.deepEqual(f.input.aim,neutral);assert.deepEqual(f.sample(),neutral);
  assert.deepEqual(actions(f),[]);
}));
test('a trusted fresh down diverted to text editing retires stale Guard before a followup',()=>fixture(f=>{
  f.down('KeyI',{isTrusted:true,repeat:false});f.sample();
  assert.equal(f.down('KeyI',{isTrusted:true,repeat:false,target:{isContentEditable:true}}).defaultPrevented,false);
  f.down('KeyK',{isTrusted:true,repeat:false});
  assert.deepEqual(f.sample(),{...neutral,act:'kick',pressId:1});
}));
test('trusted autorepeat and untrusted duplicates cannot retire a held action',()=>fixture(f=>{
  f.down('KeyE',{isTrusted:true,repeat:false});f.down('KeyE',{isTrusted:true,repeat:true});f.down('KeyE',{isTrusted:false,repeat:false});
  assert.deepEqual(f.sample(),{...neutral,act:'action',pressId:1});assert.deepEqual(f.sample(),neutral);
  f.up('KeyE');f.down('KeyE',{isTrusted:true,repeat:false});
  assert.deepEqual(f.sample(),{...neutral,act:'action',pressId:2});
}));

// A descendant can stop the bubble handler without preventing default.
test('a trusted fresh down stopped by a descendant retires the hold without admitting another attack',()=>fixture(f=>{
  f.down('KeyE',{isTrusted:true,repeat:false});
  assert.equal(f.down('KeyE',{isTrusted:true,repeat:false,stopped:true}).defaultPrevented,false);
  assert.equal(f.input.held.has('KeyE'),false);
  assert.deepEqual(f.sample(),{...neutral,act:'action',pressId:1});
  assert.deepEqual(f.sample(),neutral);
  f.down('KeyE',{isTrusted:true,repeat:false});
  assert.deepEqual(f.sample(),{...neutral,act:'action',pressId:2});
}));
// An observed closed gameplay gate ends the old keyboard ownership epoch.
test('an inactive timer poll retires keyboard steering, Run and Guard until a fresh physical press',()=>fixture(f=>{
  f.down('KeyW',{isTrusted:true});f.down('ShiftLeft',{isTrusted:true});f.down('KeyI',{isTrusted:true});
  assert.deepEqual(f.sample(),{...neutral,z:-1,run:true,guard:true});
  f.active(false);f.input.pollGamepad(true);f.active(true);
  assert.deepEqual(f.input.aim,neutral);
  for(const code of ['KeyW','ShiftLeft','KeyI'])f.down(code,{isTrusted:true,repeat:true});
  assert.deepEqual(f.sample(),neutral);
  f.down('KeyK',{isTrusted:true});assert.deepEqual(f.sample(),{...neutral,act:'kick',pressId:1});
  f.down('KeyW',{isTrusted:true});f.down('ShiftLeft',{isTrusted:true});f.down('KeyI',{isTrusted:true});
  assert.deepEqual(f.sample(),{...neutral,z:-1,run:true,guard:true});
}));
test('an inactive sample cancels old action receipts and cannot reanimate stale keyboard modifiers',()=>fixture(f=>{
  f.down('KeyD',{isTrusted:true});f.down('KeyI',{isTrusted:true});f.down('KeyE',{isTrusted:true});
  assert.deepEqual(f.input.recentCaptures().map(x=>[x.pressId,x.status]),[[1,'captured']]);
  f.active(false);assert.deepEqual(f.sample(),neutral);f.active(true);
  assert.deepEqual(f.input.recentCaptures().map(x=>[x.pressId,x.status,x.reason]),[[1,'canceled','input-inactive']]);
  f.down('KeyK',{isTrusted:true});assert.deepEqual(f.sample(),{...neutral,act:'kick',pressId:2});
  assert.deepEqual(f.input.recentCaptures().map(x=>[x.pressId,x.status]),[[1,'canceled'],[2,'dispatched']]);
}));
test('active timer polls preserve admitted keyboard holds and ordered queued inputs',()=>fixture(f=>{
  f.down('KeyD',{isTrusted:true});f.down('ShiftLeft',{isTrusted:true});
  f.down('KeyE',{isTrusted:true});f.input.pollGamepad(true);f.down('KeyK',{isTrusted:true});f.input.pollGamepad(true);
  assert.deepEqual(f.sample(),{...neutral,x:1,run:true,act:'action',pressId:1});
  assert.deepEqual(f.sample(),{...neutral,x:1,run:true,act:'kick',pressId:2});
  assert.deepEqual(f.sample(),{...neutral,x:1,run:true});
}));
