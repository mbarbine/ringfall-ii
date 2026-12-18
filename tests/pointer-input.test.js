// tests/pointer-input.test.js
// A lost capture must not erase a tap or turn its compatibility click into a second attack.
import test from "node:test";
import assert from "node:assert/strict";
import {Input} from "../src/input.js";
import {currentRules} from "../src/simulation.js";

test("pointer capture failure retains one press, while keyboard activation remains independently playable",()=>{
  const previous=new Map(["window","document","navigator"].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const nodes=new Map();
  function node(key) {
    if(nodes.has(key))return nodes.get(key);
    const listeners=new Map(),classes=new Set();
    const element={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},
      classList:{add:token=>classes.add(token),remove:token=>classes.delete(token),
        contains:token=>classes.has(token),toggle:token=>classes.has(token)?classes.delete(token):classes.add(token)},
      setAttribute(){},addEventListener:(type,fn)=>listeners.set(type,fn),
      setPointerCapture(){throw new Error("Pointer already ended");},
      fire:(type,event={})=>listeners.get(type)?.({type,timeStamp:performance.now(),preventDefault(){},...event})};
    nodes.set(key,element);return element;
  }
  const button=node("punch");button.dataset.control="punch";
  const guard=node("guard");guard.dataset.control="guard";
  const run=node("run");run.dataset.control="run";
  const outside=node("window");
  let active=true,hit;
  button.closest=()=>button;
  try {
    Object.defineProperties(globalThis,{
      window:{configurable:true,value:outside},
      navigator:{configurable:true,value:{getGamepads:()=>[]}},
      document:{configurable:true,value:{getElementById:node,querySelector:node,addEventListener(){},
        elementFromPoint:()=>hit,querySelectorAll:selector=>selector==="[data-control]"?[button,guard,run]:[]}},
    });
    const input=new Input(()=>active,undefined,undefined,()=>currentRules);
    button.fire("pointerdown",{pointerId:7});
    outside.fire("pointerup",{pointerId:7});
    button.fire("click",{detail:1,pointerType:"mouse"});
    assert.deepEqual(input.edges.map(edge=>[edge.command.act,edge.command.pressId]),[["punch",1]]);
    assert.equal(input.sample(null,currentRules).act,"punch");
    assert.equal(input.sample(null,currentRules).act,null);
    assert.equal(input.touches.size,0);
    button.fire("click",{detail:0});
    assert.equal(input.sample(null,currentRules).pressId,2);
    assert.equal(input.sample(null,currentRules).act,null);
    for(const pointerId of [8,9])run.fire("pointerdown",{pointerId});
    outside.fire("pointerup",{pointerId:8});
    assert.equal(input.aim.run,true,"the second touch still holds Run");
    assert.equal(run.classList.contains("held"),true);
    outside.fire("pointercancel",{pointerId:9});
    assert.equal(input.aim.run,false);
    assert.equal(run.classList.contains("held"),false);

    hit=button;
    guard.fire("pointerdown",{pointerId:10});
    outside.fire("pointercancel",{pointerId:10});
    assert.equal(input.aim.guard,false);
    assert.equal(input.sample(null,currentRules).act,null,"cancel can't turn Guard into Punch");
    guard.fire("pointerdown",{pointerId:11});
    outside.fire("pointerup",{pointerId:11});
    guard.fire("lostpointercapture",{pointerId:11});
    const slide=input.sample(null,currentRules);
    assert.equal(slide.act,"punch");
    assert.equal(slide.guard,true,"a slide carries the same Guard modifier as a second finger");
    assert.equal(input.sample(null,currentRules).guard,false,"a slide does not leave Guard latched");
    assert.equal(input.sample(null,currentRules).act,null);
    assert.equal(guard.classList.contains("held"),false);

    hit=null;
    button.fire("pointerdown",{pointerId:12});
    outside.fire("pointerup",{pointerId:12});
    guard.fire("pointerdown",{pointerId:13});
    outside.fire("pointerup",{pointerId:13});
    assert.equal(input.sample(null,currentRules).guard,false,"earlier punch stays unguarded");
    for(let tick=0;tick<10;tick++)assert.equal(input.sample(null,currentRules).guard,true);
    assert.equal(input.sample(null,currentRules).guard,false);

    active=false;button.fire("click",{detail:0});button.fire("pointerdown",{pointerId:8});
    assert.equal(input.edges.length,0,"a menu must not queue a future attack");
  } finally {
    for(const [key,descriptor] of previous)
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
});
