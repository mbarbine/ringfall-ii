import test from "node:test";
import assert from "node:assert/strict";
import {createMatch, cleanInput, step} from "../src/simulation.js";
import {localCombatAdvice, localCombatCommand} from "../src/local-combat-context.js";
import {kickDirection} from "../src/directed-kick.js";
import {contactZone} from "../src/impact.js";
import {Input} from "../src/input.js";
import {venues} from "../src/league.js";

const falseRoute=()=>false;
function fixture(slot,gap,mode="singles",rules=39){
  const m=createMatch({rules,mode,ids:["chad","dale"],venue:"dome",seed:17,closeStart:true});
  const f=m.players[slot],p=m.players[1-slot];
  Object.assign(f,{x:-gap/2,z:0,angle:Math.PI/2,stamina:100,vx:0,vz:0});
  Object.assign(p,{x:gap/2,z:0,angle:-Math.PI/2,stamina:100,vx:0,vz:0});
  const local=(edge,context={})=>localCombatCommand(m,f,p,edge,venues.dome,falseRoute,undefined,undefined,context);
  const advance=(cmd={})=>step(m,{[slot]:cmd,[1-slot]:{}});
  return {m,f,p,slot,local,advance};
}
const result=(m,slot)=>m.events.find(e=>e.attacker===slot&&e.outcome);
const upper=id=>["head","body"].includes(contactZone(id));
const lower=id=>contactZone(id)==="leg";
test("held vertical input is explicit; neutral, lateral, guard and run keep their existing routes",()=>{
  assert.equal(kickDirection({act:"kick",x:0,z:-1}),"upper");
  assert.equal(kickDirection({act:"kick",x:.48,z:.48}),"lower");
  for(const controls of [{x:1,z:-.3},{x:0,z:.45},{z:-1,guard:true},{z:-1,run:true},{z:-1,neutral:true}]){
    assert.equal(kickDirection({act:"kick",...controls}),null);
  }
  const {m,local,f}=fixture(0,.9);
  for(const context of [{network:true},{replay:true},{gym:{lesson:{id:"practice"}}}]){
    assert.equal(local({act:"kick",x:0,z:-1},context).aimKick,undefined);
  }
  f.mode="jump";
  assert.equal(local({act:"kick",x:0,z:-1}).aimKick,undefined);
  f.mode="perched";
  assert.equal(local({act:"kick",x:0,z:-1}).aimKick,undefined);
  f.mode="ready";f.runTicks=25;
  assert.equal(local({act:"kick",x:0,z:-1}).aimKick,undefined);
  assert.equal(cleanInput({act:"punch",aimKick:true},m.version).aimKick,undefined);
  assert.equal(cleanInput({act:"kick",aimKick:true},38).aimKick,undefined);
});
for(const slot of [0,1])for(const z of [-1,1])test(`direction ${z} changes the real kick by distance in seat ${slot}`,()=>{
  const moves=[];
  for(const gap of [.70,1.12,1.48,2.60]){
    const {m,f,p,local,advance}=fixture(slot,gap);
    const aimed=localCombatAdvice(m,f,p,{x:0,z},venues.dome,undefined,undefined,{},falseRoute).directedKick;
    const edge=local({x:0,z,act:"kick",pressId:42});
    assert.equal(edge.aimKick,true);
    const decoded=cleanInput(JSON.parse(JSON.stringify(edge)),m.version);
    assert.equal(decoded.aimKick,true);
    advance(decoded);
    assert.equal(f.action,aimed.id);
    assert.ok((z<0?upper:lower)(f.action));
    assert.equal(aimed.inReach,gap<2);
    for(let tick=0;tick<90&&!result(m,slot);tick++)advance();
    assert.equal(result(m,slot)?.outcome,gap<2?"hit":"short");
    if(gap<2)moves.push(aimed.id);
  }
  assert.equal(new Set(moves).size,3,"proximity changed the selected animation");
});
for(const slot of [0,1])test(`rapid held-direction taps preserve each edge, stamina and replay from seat ${slot}`,()=>{
  const original=fixture(slot,2.60), replay=fixture(slot,2.60);
  const commands=new Map([[1,-1],[2,1],[3,1],[4,-1],[5,1]]);
  for(let tick=1;tick<=190;tick++){
    const z=commands.get(tick);
    const c=z ? original.local({x:0,z,act:"kick",pressId:tick}):{};
    original.advance(c);replay.advance(JSON.parse(JSON.stringify(c)));
  }
  const starts=original.f.inputReceipts.filter(r=>r.status==="started"&&commands.has(r.pressId));
  assert.equal(starts.length,commands.size,JSON.stringify(original.f.inputReceipts));
  for(const r of starts)assert.ok((commands.get(r.pressId)<0?upper:lower)(r.move),JSON.stringify(r));
  assert.deepEqual(replay.m,original.m);
});
test("a too-tired upper kick is rejected rather than silently becoming a cheap low kick",()=>{
  const {f,local,advance}=fixture(0,.8);
  f.stamina=7;
  advance(local({x:0,z:-1,act:"kick",pressId:1}));
  assert.ok(f.inputReceipts.some(r=>r.pressId===1&&r.status==="rejected"&&r.reason==="stamina"));
  assert.notEqual(f.mode,"attack");
});
test("a room match ignores the new marker and historical commands never need it",()=>{
  const a=fixture(0,1.12,"online"),b=fixture(0,1.12,"online");
  a.advance({x:0,z:-1,act:"kick",pressId:1});
  b.advance({x:0,z:-1,act:"kick",pressId:1,aimKick:true});
  assert.equal(a.f.action,b.f.action);
  assert.deepEqual(a.f.inputReceipts,b.f.inputReceipts);
  const {local}=fixture(0,1.12,"singles",38);
  assert.equal(local({act:"kick",z:-1}).aimKick,undefined);
});

test("the real keyboard capture keeps Up or Down even if direction changes before dispatch",()=>{
  const input=Object.assign(Object.create(Input.prototype),{
    held:new Set(["ArrowUp"]),touches:new Map(),edges:[],active:()=>true,rules:()=>39,
    captureHistory:[],pollGamepad(){return this.controls();},
  });
  const {f,local}=fixture(0,1.12);
  let at=performance.now();
  input.push("kick",at);
  input.held.delete("ArrowUp");input.held.add("KeyS");
  input.push("kick",at+.1);
  input.held.clear();
  const upperEdge=local(input.sample(f,39)), lowerEdge=local(input.sample(f,39));
  assert.equal(upperEdge.z,-1);
  assert.equal(lowerEdge.z,1);
  assert.equal(upperEdge.aimKick,true);
  assert.equal(lowerEdge.aimKick,true);
  assert.notEqual(upperEdge.pressId,lowerEdge.pressId);
});
