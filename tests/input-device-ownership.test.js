// tests/input-device-ownership.test.js
// The public input layer must preserve real edges across contextual controls and selected-device changes.
import test from "node:test";
import assert from "node:assert/strict";
import {Input} from "../src/input.js";

function globals(values,run){
  const previous=new Map(Object.keys(values).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  try{
    for(const [key,value] of Object.entries(values))Object.defineProperty(globalThis,key,{configurable:true,value});
    return run();
  }finally{
    for(const [key,descriptor] of previous)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}
const pad=(index,id,pressed=[],axes=[0,0],connected=true)=>({index,id,connected,axes,buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i)}))});
function controller(rules,run){
  let pads=[],active=true;
  const input=Object.assign(Object.create(Input.prototype),{held:new Set(),touches:new Map(),edges:[],padButtons:[],guardTap:0,
    active:()=>active,rules:()=>rules,resetStick(){},openTray(){}});
  input.resolveCall=act=>({...input.aim,act});
  const set=(...devices)=>{pads=[];for(const device of devices)if(device)pads[device.index]=device;};
  return globals({navigator:{getGamepads:()=>pads},document:{querySelectorAll:()=>[]}},()=>run({input,set,
    active:value=>{active=value;},poll:()=>input.pollGamepad(true),sample:()=>input.sample(null,rules)}));
}
const mapped=[[0,"punch"],[1,"kick"],[2,"grapple"],[3,"action"],[4,"dodge"],[6,"corner"],[7,"jump"],[8,"taunt"],[9,"fly"],[11,"prop"],[12,"headbutt"],[13,"call2"],[14,"call1"],[15,"call3"]];
// A replacement is not a press. Release and re-press must retain the original mapping,
// including legacy command shapes; the very first interaction must still expose a pad.
for(const rules of [20,21,30,31,38,39])for(const [button,act] of mapped){
  test(`rules ${rules}: initial ${act} edge remains playable`,()=>controller(rules,({input,set,poll,sample})=>{
    poll();set(pad(0,"A",[button]));poll();poll();
    const first=sample();assert.equal(first.act,act);assert.equal(first.pressId,rules===39?1:undefined);
    assert.equal(sample().act,null);set(pad(0,"A"));poll();set(pad(0,"A",[button]));
    assert.equal(sample().act,act);assert.equal(input.recentCaptures().at(-1).pressId,2);assert.equal(sample().act,null);
  }));
  for(const handoff of ["different-index","different-id","observed-reconnect","identical-model-different-index"]){
    test(`rules ${rules}: ${handoff} cannot manufacture ${act}`,()=>controller(rules,({input,set,poll,sample})=>{
      set(pad(0,"A"));poll();
      if(handoff==="observed-reconnect"){set();poll();}
      const index=handoff.endsWith("index")?1:0;
      const id=handoff==="observed-reconnect"||handoff==="identical-model-different-index"?"A":"B";
      set(pad(index,id,[button]));poll();assert.equal(sample().act,null);assert.deepEqual(input.recentCaptures(),[]);
      set(pad(index,id));poll();set(pad(index,id,[button]));const fresh=sample();
      assert.equal(fresh.act,act);assert.equal(fresh.pressId,rules===39?1:undefined);
      assert.deepEqual(input.recentCaptures().map(({pressId,status})=>[pressId,status]),[[1,"dispatched"]]);assert.equal(sample().act,null);
    }));
  }
}
for(const [button,act] of [[12,"kung"],[13,"slam"],[14,"smack"],[15,"drag"],[8,"throw"]]){
  test(`selected controller change releases ${act} chord ownership without replaying the chord`,()=>controller(39,({input,set,poll,sample})=>{
    set(pad(0,"A",[5,button]));poll();assert.equal(sample().act,act);assert.equal(sample().guard,false);
    set(pad(1,"B",[5,button]));assert.equal(input.aim.guard,true);poll();
    const replacement=sample();assert.equal(replacement.act,null);assert.equal(replacement.guard,true);
    assert.equal(input.padUsed,null);set(pad(1,"B",[5]));poll();set(pad(1,"B",[5,button]));
    const fresh=sample();assert.equal(fresh.act,act);assert.equal(fresh.guard,false);assert.equal(fresh.pressId,2);
  }));
}
for(const direction of [[1,0],[-1,0],[0,1],[0,-1],[.8,.6],[-.8,.6],[.8,-.6],[-.8,-.6]]){
  test(`old controller flick ${direction} cannot cross a selected-device boundary`,()=>controller(39,({input,set,poll,sample})=>{
    set(pad(0,"A",[],direction));poll();assert.equal(input.pendingMovement,true);
    set(pad(1,"B"));poll();const next=sample();assert.deepEqual([next.x,next.z],[0,0]);assert.equal(input.pendingMovement,false);
    set(pad(1,"B",[],direction));poll();set(pad(1,"B"));poll();const fresh=sample();assert.deepEqual([fresh.x,fresh.z],direction);assert.equal(sample().x,0);
  }));
  test(`a held replacement stick ${direction} needs a new deflection before producing a flick`,()=>controller(39,({input,set,poll,sample})=>{
    set(pad(0,"A"));poll();set(pad(1,"B",[],direction));poll();set(pad(1,"B"));poll();
    assert.deepEqual([sample().x,sample().z],[0,0]);assert.equal(input.pendingMovement,false);
  }));
}
test("a queued physical edge retains its identity through selection change",()=>controller(39,({input,set,poll,sample})=>{
  set(pad(0,"A",[0],[-1,0]));poll();set(pad(1,"B",[1],[1,0]));poll();
  const first=sample();assert.deepEqual([first.act,first.pressId,first.x],["punch",1,-1]);assert.equal(sample().act,null);
  set(pad(1,"B",[],[1,0]));poll();set(pad(1,"B",[1],[1,0]));const next=sample();assert.deepEqual([next.act,next.pressId,next.x],["kick",2,1]);
  assert.deepEqual(input.recentCaptures().map(({pressId,status})=>[pressId,status]),[[1,"dispatched"],[2,"dispatched"]]);
}));
test("the replacement clears a pending pad brake, not a later keyboard brake",()=>controller(39,({input,set,poll,sample})=>{
  set(pad(0,"A",[5]));poll();set(pad(1,"B"));poll();assert.equal(sample().guard,false);
  input.captureGuard(10);set(pad(0,"A"));poll();assert.equal(sample().guard,true);
}));
test("the first visible selected pad is not suppressed, even after a no-pad poll",()=>controller(39,({set,poll,sample})=>{
  poll();set(pad(0,"A",[0]));assert.equal(sample().act,"punch");assert.equal(sample().act,null);
}));
test("fresh JS wrapper objects with the same selected index and model never repeat a held edge",()=>controller(39,({set,poll,sample})=>{
  set(pad(0,"A",[0]));assert.equal(sample().act,"punch");set(pad(0,"A",[0]));poll();assert.equal(sample().act,null);
  set(pad(0,"A"));poll();set(pad(0,"A",[0]));assert.equal(sample().pressId,2);
}));
test("a disconnected object does not prevent the connected selected controller from being observed",()=>controller(39,({set,poll,sample})=>{
  set(pad(0,"A",[0],[0,0],false),pad(1,"B",[1]));poll();assert.equal(sample().act,"kick");
}));
test("focus reset and inactive polling cannot replay a held action",()=>controller(39,({input,set,poll,sample,active})=>{
  set(pad(0,"A",[0]));input.clear();assert.equal(sample().act,null);set(pad(0,"A"));poll();
  active(false);set(pad(1,"B",[1]));poll();active(true);assert.equal(sample().act,null);
  set(pad(1,"B"));poll();set(pad(1,"B",[1]));assert.equal(sample().act,"kick");
}));

function pointerFixture(action,run){
  const nodes=new Map();
  function node(key){
    if(nodes.has(key))return nodes.get(key);
    const handlers=new Map(),classes=new Set();
    const el={dataset:{},style:{setProperty(){},removeProperty(){}},hidden:key==="moves-tray",disabled:false,
      classList:{add:token=>classes.add(token),remove:token=>classes.delete(token),contains:token=>classes.has(token),toggle:(token,value)=>value?classes.add(token):classes.delete(token)},
      addEventListener:(type,fn)=>{const list=handlers.get(type)??[];list.push(fn);handlers.set(type,list);},setAttribute(){},
      setPointerCapture(){throw Error("fixture capture unavailable");},fire:(type,event={})=>{for(const fn of handlers.get(type)??[])fn({type,timeStamp:performance.now(),preventDefault(){},...event});}};
    el.closest=()=>el;nodes.set(key,el);return el;
  }
  const button=node("target"),guard=node("guard"),outside=node("window");button.dataset.control="punch";button.dataset.command=action;guard.dataset.control="guard";
  const document={getElementById:node,querySelector:node,addEventListener(){},elementFromPoint:()=>button,querySelectorAll:selector=>selector==="[data-control]"?[button,guard]:[]};
  return globals({window:outside,document,navigator:{getGamepads:()=>[]}},()=>{
    const input=new Input(()=>true,undefined,undefined,()=>39);input.resolveCall=act=>({...input.aim,act});
    return run({input,button,guard,outside,sample:()=>input.sample(null,39)});
  });
}
const actions=["punch","kick","headbutt","grapple","action","dodge","jump","taunt","corner","prop","fly","throw","kung","smack","slam","drag","call1","call2","call3","call4"];
for(const action of actions)for(const status of ["available","resting","disabled","held"])test(`guard slide honors ${status} contextual ${action}`,()=>pointerFixture(action,({input,button,guard,outside,sample})=>{
  if(status==="resting")button.dataset.resting="";if(status==="disabled")button.disabled=true;if(status==="held")button.classList.add("held");
  guard.fire("pointerdown",{pointerId:1});outside.fire("pointerup",{pointerId:1});guard.fire("lostpointercapture",{pointerId:1});
  const command=sample();assert.equal(command.act,status==="available"?action:null);
  if(status==="available"){assert.equal(command.pressId,1);assert.equal(command.guard,true);assert.equal(sample().guard,false);}
  else assert.deepEqual(input.recentCaptures(),[]);
  assert.equal(input.touches.size,0);
}));
for(const action of actions)for(const via of ["direct","accessible"])test(`${via} activation and a subsequent fresh ${action} respect the same resting state`,()=>pointerFixture(action,({input,button,outside,sample})=>{
  button.dataset.resting="";
  const press=()=>{if(via==="direct"){button.fire("pointerdown",{pointerId:1});outside.fire("pointerup",{pointerId:1});}else button.fire("click",{detail:0});};
  press();assert.equal(sample().act,null);assert.deepEqual(input.recentCaptures(),[]);delete button.dataset.resting;
  press();const fresh=sample();assert.equal(fresh.act,action);assert.equal(fresh.pressId,1);assert.equal(sample().act,null);
}));
test("a resting transition while a Guard pointer is down does not become an attack",()=>pointerFixture("kick",({input,button,guard,outside,sample})=>{
  guard.fire("pointerdown",{pointerId:1});button.dataset.resting="";outside.fire("pointerup",{pointerId:1});
  assert.equal(sample().act,null);assert.deepEqual(input.recentCaptures(),[]);
  delete button.dataset.resting;guard.fire("pointerdown",{pointerId:2});outside.fire("pointerup",{pointerId:2});
  const fresh=sample();assert.equal(fresh.act,"kick");assert.equal(fresh.guard,true);assert.equal(fresh.pressId,1);
}));
