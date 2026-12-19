import test from "node:test";
import assert from "node:assert/strict";
import {Highlight,sampleFrame} from "../src/broadcast.js";
import {createMatch,step} from "../src/simulation.js";
import {localCombatCommand} from "../src/local-combat-context.js";
import {venues} from "../src/league.js";

const result=(m,slot)=>m.events.find(e=>e.attacker===slot&&e.outcome==="hit");
function match({slot=0,level=1,poise=100,wear=0,angle=-Math.PI/2,
                gap=.78,offset=0,enabled=true,lockFacing=true,mode="singles",priorKicks=0}={}){
  const card={rules:39,mode,venue:"dome",ids:["chad","dale"],seed:17,closeStart:true};
  if(enabled)card.strikeFalls=true;
  const m=createMatch(card), f=m.players[slot], p=m.players[1-slot];
  Object.assign(f,{x:offset-gap/2,z:0,angle:Math.PI/2,mode:"ready",speed:0,kicks:priorKicks});
  Object.assign(p,{x:offset+gap/2,z:0,angle,mode:lockFacing?"stun":"ready",duration:lockFacing?120:0,
    poise,speed:0,legHit:wear?{side:-1,t:0,load:wear}:null});
  const raw={act:"kick",x:0,z:level,pressId:1};
  const cmd=localCombatCommand(m,f,p,raw,venues.dome,()=>false,undefined,undefined,{});
  const advance=(cmd={})=>step(m,{[slot]:cmd,[1-slot]:{}});
  advance(cmd);
  for(let i=0;i<55&&!result(m,slot);i++)advance();
  assert.ok(result(m,slot),"the actual authored kick should resolve a hit");
  return {m,f,p,advance,hit:result(m,slot)};
}

for(const slot of [0,1])test("real low kicks progress from check through one and two knees without flooring a fresh rival: seat "+slot,()=>{
  for(const [poise,wear,kind] of [[100,0,"check"],[48,.6,"knee"],[25,.6,"knees"]]){
    const {p,hit,advance}=match({slot,poise,wear});
    assert.equal(hit.zone,"leg");
    assert.equal(hit.balance,kind);
    assert.equal(p.mode,"stun");
    assert.equal(p.reaction.strikeFall.kind,kind);
    assert.equal(p.falls,0);
    for(let i=0;i<35;i++)advance();
    assert.equal(p.mode,"ready");
    assert.equal(p.reaction?.strikeFall,undefined);
  }
});
for(const slot of [0,1])for(const [direction,angle] of [["backward",-Math.PI/2],["forward",Math.PI/2],["side",0]])
  test(`a ${direction} strike fall lands once on the mat with no extra damage: seat ${slot}`,()=>{
    const {m,p,hit,advance}=match({slot,poise:20,level:-1,angle});
    assert.equal(p.mode,"down");
    assert.equal(p.downStrikeFall.direction,direction);
    assert.equal(hit.fallDirection,direction);
    assert.equal(p.angle,p.downStrikeFall.groundFacing);
    const originalHp=p.hp, start=m.tick;
    for(let i=0;i<45;i++)advance();
    const contacts=m.events.filter(e=>e.type==="fall-land");
    assert.equal(contacts.length,1);
    assert.equal(contacts[0].t,start+24);
    assert.equal(contacts[0].slot,slot);
    assert.equal(contacts[0].target,1-slot);
    assert.ok(contacts[0].deck.every(Number.isFinite));
    assert.equal(p.hp,originalHp);
    assert.equal(p.landed,false,"this marker means already-placed, not natural contact");
    for(let i=0;i<170;i++)advance();
    assert.equal(p.mode,"ready");
    assert.equal(p.downStrikeFall,undefined);
  });

test("old local cards and online cards do not acquire the new fall behavior",()=>{
  const {m,p,advance}=match({enabled:false,poise:20,level:-1});
  assert.equal(m.options.strikeFalls,undefined);
  assert.equal(p.mode,"down");
  assert.equal(p.downStrikeFall,undefined);
  for(let i=0;i<36;i++)advance();
  assert.equal(m.events.some(e=>e.type==="fall-land"),false);
  assert.equal(createMatch({rules:39,mode:"online",strikeFalls:true}).options.strikeFalls,undefined);
});
test("a fall that does not fit on the mat retains the established rope-side pose",()=>{
  const {p,hit,advance,m}=match({level:-1,poise:20,offset:venues.dome.x-1.10});
  assert.equal(p.mode,"down");
  assert.equal(p.downStrikeFall,undefined);
  assert.equal(hit.fallDirection,undefined);
  for(let i=0;i<36;i++)advance();
  assert.equal(m.events.some(e=>e.type==="fall-land"),false);
});
test("opted-in local tape round-trips the plan, motion authority and mat cue",()=>{
  const {m,advance}=match({level:-1,poise:20,angle:Math.PI/2});
  const snapshot=structuredClone(m);
  const replay=JSON.parse(JSON.stringify(snapshot));
  assert.equal(replay.options.strikeFalls,true);
  for(let i=0;i<28;i++){advance();step(replay,{0:{},1:{}});}
  assert.deepEqual(structuredClone(m),structuredClone(replay));
});

test("a real sweep can drop a depleted opponent sideways",()=>{
  const {p,hit}=match({poise:18,wear:1,gap:1.12,priorKicks:2});
  assert.equal(hit.move,"ankle_reap_kick");
  assert.equal(hit.zone,"leg");
  assert.equal(p.mode,"down");
  assert.equal(p.downStrikeFall.direction,"side");
});
test("the highlight retains the directional plan and lands on the recorded tick",()=>{
  const {m,p,advance}=match({level:-1,poise:20,angle:Math.PI/2});
  const first=m.tick;
  const h=new Highlight();
  h.record(m);
  for(let i=0;i<44;i++){advance();h.record(m);}
  const frames=h.best.frames;
  assert.equal(h.best.event.type,"fall-land");
  assert.equal(h.best.event.t,first+24);
  const a=frames.find(f=>f.tick===first+24), b=frames.find(f=>f.tick===first+26);
  assert.equal(a.players[p.slot].downStrikeFall.direction,"forward");
  assert.notEqual(a.players[p.slot].downStrikeFall,p.downStrikeFall);
  const sampled=sampleFrame(a,b,first+25.25).players[p.slot];
  assert.equal(sampled.downStrikeFall.groundFacing,sampled.angle);
  assert.equal(sampled.age,25.25);
});
