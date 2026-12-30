import test from "node:test";
import assert from "node:assert/strict";
import {Input} from "../src/input.js";
import {recentInputSequence} from "../src/input-readout.js";
import {createMatch,step} from "../src/simulation.js";
import {moves} from "../src/league.js";
import {createCombatTrace} from "../src/combat-trace.js";
function withDevice(action,run) {
  const previous=new Map(["window","document","navigator"].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const listeners=new Map();
  const node={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){}};
  const pad={axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  const button={dataset:{control:action},classList:{add(){},remove(){}},addEventListener(type,fn){listeners.set("button:"+type,fn);}};
  try {
    Object.defineProperties(globalThis,{
      window:{configurable:true,value:{addEventListener(type,fn){listeners.set(type,fn);}}},
      navigator:{configurable:true,value:{getGamepads:()=>[pad]}},
      document:{configurable:true,value:{addEventListener(){},getElementById:()=>node,querySelector:()=>node,querySelectorAll:q=>q==="[data-control]"?[button]:[]}},
    });
    const input=new Input(()=>true,undefined,undefined,()=>39);
    const tap=code=>{for(const edge of ["keydown","keyup"])listeners.get(edge)({code,repeat:false,timeStamp:performance.now(),preventDefault(){}});};
    return run(input,{
      keyboard:()=>tap(action==="kick"?"KeyK":"KeyJ"),
      touch:pointerId=>{
        listeners.get("button:pointerdown")({pointerId,pointerType:"touch",timeStamp:performance.now(),preventDefault(){}});
        listeners.get("pointerup")({type:"pointerup",pointerId});
      },
      gamepad:()=>{
        for(const pressed of [true,true,false]){
          pad.buttons[action==="kick"?1:0].pressed=pressed;
          input.pollGamepad();
        }
      }
    });
  } finally {
    for(const [key,descriptor] of previous)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}
for(const action of ["punch","kick"])
for(const device of ["keyboard","touch","gamepad"])
test(`five rapid ${device} ${action} presses are accounted for by authority and replay exactly`,()=>{
  for(const seat of [0,1])withDevice(action,(input,press)=>{
    const options={rules:39,closeStart:true},m=createMatch(options),replay=createMatch(options),commands=[];
    const fighter=m.players[seat],opponent=m.players[1-seat];
    const trace=createCombatTrace();
    input.onTrace=(entry,source)=>trace.capture(entry,source,seat,m.tick,performance.now());
    trace.authority(m,seat,performance.now());
    for(let id=0;id<5;id++)press[device](id+1);assert.equal(input.edges.length,5);
    const observed=new Map(),marks=[];
    const times=input.recentCaptures().map(entry=>entry.at);
    for(let tick=0;tick<220;tick++) {
      const command=input.sample(fighter,39),packet={[seat]:command,[1-seat]:{guard:true}};
      commands.push(packet);step(m,packet);input.observeAuthority(fighter);
      trace.authority(m,seat,performance.now());
      const mark=input.strikeCaptureTime(fighter,m.tick);
      if(mark!=null)marks.push(mark);
      for(const row of fighter.inputReceipts??[])if(row.status==="started")observed.set(row.pressId,row);
    }
    assert.deepEqual(marks,times);
    assert.deepEqual([...observed.keys()],[1,2,3,4,5]);assert.equal(opponent.blocks,5);
    for(const packet of commands)step(replay,packet);assert.deepEqual(m,replay);
    const retained=input.recentCaptures({inputReceipts:[]});
    assert.deepEqual(retained.map(row=>row.authority?.status),Array(5).fill("started"));
    const sequence=[...observed.values()].map(row=>row.move);
    const report=trace.report();
    assert.equal(report.invalid,0);
    assert.deepEqual(report.rows.map(row=>row.start.move),sequence);
    assert.ok(report.rows.every(row=>row.input.device===device&&row.seat===seat&&row.decision.status==="started"));
    assert.ok(report.rows.every(row=>row.results.length===1&&row.results[0].outcome==="block"&&row.end));
    assert.ok(report.rows.slice(1).some(row=>row.queued&&row.start.queueTicks>0));
    assert.ok(report.rows.every(row=>!row.presentation&&row.results[0].pose===null),"simulating a strike is not a paint");
    assert.ok(new Set(sequence).size>1);
    assert.deepEqual(retained.map(row=>row.authority.move),sequence);
    assert.equal(recentInputSequence(retained,performance.now()),
      " · Last taps: "+sequence.map(id=>(action==="kick"?"Kick":"Punch")+" → "+moves[id].displayName+" started").join(" / "));
  });
});
test("the trace distinguishes overflow, waiting, dispatch and terminal results",()=>{
  const entries=[
    {at:0,act:"kick",status:"captured"},{at:150,act:"grapple",status:"rejected",reason:"queue-full"},
    {at:160,act:"dodge",status:"dispatched"},{at:170,act:"punch",status:"dispatched",authority:{status:"queued"}},
    {at:180,act:"kick",status:"dispatched",authority:{status:"canceled"}},{at:190,act:"throw",status:"dispatched",authority:{status:"started"}},
  ];
  assert.equal(recentInputSequence(entries,220)," · Last taps: Grab rejected (queue full) / Dodge sent / Punch queued / Kick canceled / Throw started");
  assert.equal(recentInputSequence(entries,5200),"");
});
