import test from "node:test";
import assert from "node:assert/strict";
import {Input} from "../src/input.js";
import {createMatch,step} from "../src/simulation.js";

function withControls(run,rules=39) {
  const previous=new Map(["window","navigator","document"].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const nodes=new Map(),buttons=Array.from({length:17},()=>({pressed:false}));
  const pad={mapping:"standard",axes:[0,0,0,0],buttons};
  const node=id=>{
    if(nodes.has(id))return nodes.get(id);
    const listeners=new Map(),classes=new Set();
    const el={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},
      classList:{add:s=>classes.add(s),remove:s=>classes.delete(s),contains:s=>classes.has(s),toggle(){}},
      setAttribute(){},addEventListener:(type,fn)=>listeners.set(type,fn),setPointerCapture(){},releasePointerCapture(){},
      fire(type,event={}){listeners.get(type)?.({type,timeStamp:performance.now(),preventDefault(){},...event});}};
    nodes.set(id,el);return el;
  };
  const throwButton=node("throw");throwButton.dataset.control="throw";throwButton.closest=()=>throwButton;
  const win=node("window");
  try{
    Object.defineProperties(globalThis,{
      window:{configurable:true,value:win},
      navigator:{configurable:true,value:{getGamepads:()=>[pad]}},
      document:{configurable:true,value:{getElementById:node,querySelector:node,addEventListener(){},
        querySelectorAll:selector=>selector==="[data-control]"?[throwButton]:[]}},
    });
    let active=true;
    const input=new Input(()=>active,undefined,undefined,()=>rules);
    return run({input,buttons,pad,active:value=>{active=value;},
      key:code=>{for(const edge of ["keydown","keyup"])win.fire(edge,{code,repeat:false});},
      touch:()=>{throwButton.fire("pointerdown",{pointerId:3});win.fire("pointerup",{pointerId:3});}});
  }finally{
    for(const [key,descriptor] of previous)
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}
const entries=[
  ["keyboard",({key})=>key("KeyY"),"throw",false],
  ["touch",({touch})=>touch(),"throw",false],
  ["gamepad",({buttons})=>{buttons[5].pressed=buttons[8].pressed=true;},"throw",false],
  ["gamepad Action",({buttons})=>{buttons[3].pressed=true;},"action",true],
];
function fight(io,seat) {
  const {input,buttons}=io;
  const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true}),f=m.players[seat],p=m.players[1-seat];
  const packet=cmd=>step(m,{[seat]:cmd,[1-seat]:{}});
  const sample=()=>packet(input.sample(f,39));
  f.hype=90;
  buttons[2].pressed=true;sample();buttons[2].pressed=false;
  assert.equal(f.mode,"grip");assert.equal(p.mode,"held");
  for(let tick=0;tick<20&&m.tick<(f.gripReadyAt??0);tick++)sample();
  return {m,f,p,packet,sample};
}
function assertLanded({m,f,sample},io,seat,move) {
  io.buttons.forEach(button=>{button.pressed=false;});io.pad.axes.fill(0);
  for(let n=0;n<150 && f.mode==="throw";n++)sample();
  assert.ok(m.events.some(e=>e.attacker===seat&&e.defender===1-seat&&e.move===move&&e.outcome==="hit"),move);
}
test("explicit normal throw and signature Action both land from a high-hype front tie",()=>{
  for(const seat of [0,1])for(const [surface,release,expected,signature] of entries)withControls(io=>{
    const state=fight(io,seat),{f,packet,sample}=state;
    release(io);
    const cmd=io.input.sample(f,39);
    assert.equal(cmd.act,expected,surface);
    assert.equal(cmd.guard,false,surface);
    packet(cmd);
    for(let n=0;n<20 && f.mode==="grip";n++)sample();
    assert.equal(f.mode,"throw",surface);
    assert.equal(f.action.startsWith("signature_"),signature,surface);
    if(signature)assert.equal(f.hype,0);else assert.ok(f.hype>=75);
    assertLanded(state,io,seat,f.action);
  });
});
test("throw is one edge, preserving menu, plain Taunt, D-pad and historical chords",()=>{
  withControls(({input,buttons,active})=>{
    active(false);buttons[5].pressed=buttons[8].pressed=true;
    assert.equal(input.sample(null,39).act,null);
    active(true);
    assert.equal(input.sample(null,39).act,null);
    buttons[8].pressed=false;input.sample(null,39);buttons[8].pressed=true;
    assert.equal(input.sample(null,39).act,"throw");
    assert.equal(input.sample(null,39).act,null);
    buttons[5].pressed=buttons[8].pressed=false;
    input.sample(null,39);buttons[8].pressed=true;
    assert.equal(input.sample(null,39).act,"taunt");
    buttons[8].pressed=false;input.sample(null,39);buttons[5].pressed=buttons[12].pressed=true;
    assert.equal(input.sample(null,39).act,"kung");
  });
  withControls(({input,buttons})=>{
    buttons[5].pressed=buttons[8].pressed=true;
    const cmd=input.sample(null,38);
    assert.equal(cmd.act,"taunt");assert.equal(cmd.guard,true);assert.equal(cmd.pressId,undefined);
  },38);
});
test("controller Throw reaches three directional rear throws after a real switch behind",()=>{
  for(const seat of [0,1])for(const [direction,move] of [
    ["neutral","german_suplex"],["forward","full_nelson_slam"],["across","olympic_slam"]
  ])withControls(io=>{
    const {input,buttons,pad}=io,state=fight(io,seat),{m,f,p,packet,sample}=state;
    buttons[4].pressed=true;sample();buttons[4].pressed=false;
    assert.ok(f.rear&&p.rear);
    for(let tick=0;tick<30&&f.age<19;tick++)sample();
    const angle=f.angle;
    if(direction==="forward"){pad.axes[0]=.88*Math.sin(angle);pad.axes[1]=.88*Math.cos(angle);}
    if(direction==="across"){pad.axes[0]=.88*Math.cos(angle);pad.axes[1]=-.88*Math.sin(angle);}
    buttons[5].pressed=buttons[8].pressed=true;
    const cmd=input.sample(f,39);
    assert.equal(cmd.act,"throw");
    packet(cmd);
    if(f.mode!=="throw")for(let tick=0;tick<15&&f.mode==="grip";tick++)sample();
    assert.equal(f.action,move,direction);
    assert.ok(f.hype>=75);
    assertLanded(state,io,seat,move);
  });
});
