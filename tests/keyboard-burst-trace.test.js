import test from "node:test";
import assert from "node:assert/strict";
import {Input} from "../src/input.js";
import {recentInputSequence} from "../src/input-readout.js";
import {createMatch,step} from "../src/simulation.js";
function withKeyboard(run) {
  const previous=new Map(["window","document","navigator"].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const listeners=new Map();
  const node={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){}};
  try {
    Object.defineProperties(globalThis,{
      window:{configurable:true,value:{addEventListener(type,fn){listeners.set(type,fn);}}},
      navigator:{configurable:true,value:{getGamepads:()=>[]}},
      document:{configurable:true,value:{addEventListener(){},getElementById:()=>node,querySelector:()=>node,querySelectorAll:()=>[]}},
    });
    const input=new Input(()=>true,undefined,undefined,()=>39);
    const tap=code=>{for(const edge of ["keydown","keyup"])listeners.get(edge)({code,repeat:false,timeStamp:performance.now(),preventDefault(){}});};
    return run(input,tap);
  } finally {
    for(const [key,descriptor] of previous)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}
test("five rapid keyboard punches are accounted for by authority and replay exactly",()=>{
  for(const seat of [0,1])withKeyboard((input,tap)=>{
    const options={rules:39,closeStart:true},m=createMatch(options),replay=createMatch(options),commands=[];
    const fighter=m.players[seat],opponent=m.players[1-seat];
    for(let id=0;id<5;id++)tap("KeyJ");assert.equal(input.edges.length,5);
    const observed=new Map();
    for(let tick=0;tick<220;tick++) {
      const command=input.sample(fighter,39),packet={[seat]:command,[1-seat]:{guard:true}};
      commands.push(packet);step(m,packet);input.observeAuthority(fighter);
      for(const row of fighter.inputReceipts??[])if(row.status==="started")observed.set(row.pressId,row);
    }
    assert.deepEqual([...observed.keys()],[1,2,3,4,5]);assert.equal(opponent.blocks,5);
    for(const packet of commands)step(replay,packet);assert.deepEqual(m,replay);
    const retained=input.recentCaptures({inputReceipts:[]});
    assert.deepEqual(retained.map(row=>row.authority?.status),Array(5).fill("started"));
    assert.match(recentInputSequence(retained,performance.now()),/Last taps: Punch started(?: \/ Punch started){4}$/);
  });
});
test("the trace distinguishes overflow, waiting, dispatch and terminal results",()=>{
  const entries=[
    {at:0,act:"kick",status:"captured"},{at:150,act:"grapple",status:"rejected",reason:"queue-full"},
    {at:160,act:"dodge",status:"dispatched"},{at:170,act:"punch",status:"dispatched",authority:{status:"queued"}},
    {at:180,act:"kick",status:"dispatched",authority:{status:"canceled"}},{at:190,act:"throw",status:"dispatched",authority:{status:"started"}},
  ];
  assert.equal(recentInputSequence(entries,220)," · Last taps: Grab rejected / Dodge sent / Punch queued / Kick canceled / Throw started");
  assert.equal(recentInputSequence(entries,5200),"");
});
