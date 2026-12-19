import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {localCombatCommand} from "../src/local-combat-context.js";
import {fighters,venues,moves} from "../src/league.js";
import {describeStrikeContact} from "../src/strike-context.js";
import {strikeFall} from "../src/strike-fall.js";

const head={id:"axis_high_kick",damage:21,minimumRange:.25,knockdownStrength:.92,category:"heavy"};
const leg={id:"ankle_reap_kick",damage:12,minimumRange:.20,knockdownStrength:.384,category:"heavy"};
const pose={x:0,z:0,angle:0,vx:0,vz:0,stamina:100,hp:100,poise:100};
const source={...pose,z:-.7,stepIn:{travel:.45}};
const geometry={dx:0,dz:.7,range:.7,lateral:0,reach:1};
const contact=(p,over={},a=head,zone="head",f=source)=>
  describeStrikeContact(f,p,a,{...geometry,...over},zone,300);

test("range, lateral contact and signed closing speed affect real-strength estimates",()=>{
  const centred=contact(pose), clipped=contact(pose,{range:.98,lateral:.55}),
    incoming=contact({...pose,vz:-4.4}), retreat=contact({...pose,vz:4.4});
  assert.ok(clipped.quality<centred.quality && clipped.damageScale<centred.damageScale);
  assert.ok(incoming.damageScale>centred.damageScale && incoming.impactScale!==centred.impactScale);
  assert.ok(retreat.damageScale<incoming.damageScale);
  assert.ok(incoming.driven && !retreat.driven);
  const jam=contact(pose,{dx:0,dz:.16,range:.16},head);
  assert.ok(jam.quality<centred.quality);
});
test("supported first hits stay up unless a narrowly defined moving collision overwhelms support",()=>{
  const normal=contact(pose), fragile={...pose,vx:2.4,vz:-4.5};
  const severe=contact(fragile);
  assert.ok(normal.fresh && !normal.exceptional);
  assert.ok(severe.fresh && severe.exceptional);
  const result=strikeFall(source,pose,head,"head",43,300,normal);
  assert.equal(result.fall,false);
  assert.equal(strikeFall(source,fragile,head,"head",43,300,severe).fall,true);
  assert.equal(contact(fragile,{range:.99,lateral:.55}).exceptional,false);
  const weary={...pose,hp:49,poise:23,stamina:21,damageMap:{leg:[.9,.1]},legHit:{t:270,load:.9,side:-1},reaction:{t:283,impulse:1}};
  const weakened=contact(weary,{},leg,"leg");
  const resilient=contact(pose,{},leg,"leg");
  assert.ok(weakened.balanceScale>resilient.balanceScale && weakened.recent>0);
  assert.equal(strikeFall(source,weary,leg,"leg",29,300,weakened).fall,true);
  const aged=contact({...weary,reaction:{t:150,impulse:1}}, {},leg,"leg");
  assert.equal(aged.recent,0);
  assert.ok(weakened.balanceScale>aged.balanceScale);
});
test("rotating a moving collision preserves its damage and rotates the landing vector",()=>{
  const p={...pose,poise:14,hp:48,vx:3,vz:-1};
  const rotate=(a,t)=>({...a,x:a.x*Math.cos(t)+a.z*Math.sin(t),z:a.z*Math.cos(t)-a.x*Math.sin(t),
    angle:a.angle+t,vx:a.vx*Math.cos(t)+a.vz*Math.sin(t),vz:a.vz*Math.cos(t)-a.vx*Math.sin(t)});
  const r=contact(p), initial=strikeFall(source,p,head,"head",32,300,r);
  for(const theta of [.4,1.6,-2.5]){
    const a=rotate(source,theta), b=rotate(p,theta);
    const v=contact(b,{dx:.7*Math.sin(theta),dz:.7*Math.cos(theta)},head,"head",a);
    const result=strikeFall(a,b,head,"head",32,300,v);
    assert.ok(Math.abs(v.damageScale-r.damageScale)<1e-10);
    assert.equal(result.kind,initial.kind);
    assert.ok(Math.cos(result.axis-initial.axis-theta)>.999999);
  }
  assert.notEqual(initial.axis,strikeFall(source,{...p,vx:0},head,"head",32,300,contact({...p,vx:0})).axis);
});

function run({id="chad",mode="singles",lateral=0,policy="situational-v1",level=-1,poise=100}={}){
  const other=id==="dale"?"chad":"dale";
  const m=createMatch({rules:39,mode,ids:[id,other],venue:"dome",seed:17,closeStart:true,strikeFalls:true,strikeContact:policy});
  const [f,p]=m.players;
  Object.assign(f,{x:-.44,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(p,{x:.44,z:0,mode:"stun",duration:120,angle:-Math.PI/2,poise});
  const raw={act:"kick",x:0,z:level,pressId:1};
  const edge=localCombatCommand(m,f,p,raw,venues.dome,()=>false);
  step(m,{0:edge,1:{}});
  // The target sidesteps during the wind-up; the kick's line remains fixed.
  p.z=lateral;
  for(let i=0;i<50&&!m.events.some(e=>e.outcome);i++)step(m,{0:{},1:{}});
  return {m,p,e:m.events.find(e=>e.outcome)};
}
test("a landed authored kick clips for less; moving outside its envelope still misses",()=>{
  const clean=run(),glance=run({lateral:.48}),miss=run({lateral:.57});
  assert.equal(clean.e.contactQuality,"clean");
  assert.equal(glance.e.contactQuality,"glancing");
  assert.equal(clean.e.move,glance.e.move);
  assert.equal(glance.e.outcome,"hit");
  assert.ok(glance.e.loss<clean.e.loss && glance.p.poise>clean.p.poise);
  assert.notEqual(miss.e.outcome,"hit");
  assert.equal(miss.p.hp,100);
});
test("ordinary fresh openers stay standing across the roster in both height bands",()=>{
  let n=0;
  for(const id of Object.keys(fighters))for(const level of [-1,1]){
    const {p,e}=run({id,level});
    assert.equal(e.outcome,"hit",id);
    assert.notEqual(p.mode,"down",id);
    assert.equal(p.falls,0,id);
    n++;
  }
  assert.ok(n>=46);
});
test("local tapes replay exactly and prior fall-only tapes and online rules keep their contact outcomes",()=>{
  const a=run({lateral:.48}),b=run({lateral:.48});
  assert.equal(a.m.options.strikeContact,"situational-v1");
  assert.deepEqual(a.m,b.m);
  const oldClean=run({policy:null}),oldEdge=run({lateral:.48,policy:null});
  assert.equal(oldClean.m.options.strikeContact,undefined);
  assert.equal(oldClean.e.loss,oldEdge.e.loss);
  assert.equal(oldClean.e.contactQuality,undefined);
  assert.equal(createMatch({rules:39,mode:"online",strikeFalls:true,strikeContact:"situational-v1"}).options.strikeContact,undefined);
});

test("the same landed kick hits harder when a rival is actually moving into it",()=>{
  const results=[];
  for(const vx of [-3.5,0,3.5]){
    const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],closeStart:true,
      strikeFalls:true,strikeContact:"situational-v1",seed:17,venue:"dome"});
    const [a,d]=m.players;
    Object.assign(a,{x:-.44,z:0,angle:Math.PI/2});
    Object.assign(d,{x:.44,z:0,angle:-Math.PI/2,mode:"stun",duration:110});
    const edge=localCombatCommand(m,a,d,{act:"kick",x:0,z:-1,pressId:1},venues.dome,()=>false);
    step(m,{0:edge,1:{}});
    const active=Math.ceil(moves[a.action].anticipationDuration*60);
    while(a.age<active-1)step(m,{0:{},1:{}});
    Object.assign(d,{mode:"ready",vx,vz:0,speed:Math.abs(vx)});
    step(m,{0:{},1:{x:Math.sign(vx),z:0,run:!!vx}});
    const event=m.events.find(e=>e.outcome==="hit");
    assert.ok(event);
    results.push(event);
    assert.equal(d.falls,0);
  }
  const [incoming,planted,retreating]=results;
  assert.equal(incoming.move,planted.move);
  assert.equal(planted.move,retreating.move);
  assert.equal(incoming.contactQuality,"into-motion");
  assert.ok(incoming.loss>planted.loss && planted.loss>retreating.loss);
  assert.ok(incoming.impulse>planted.impulse && planted.impulse>retreating.impulse);
});

test("real consecutive leg hits earn a later fall without injecting injury or balance",()=>{
  const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],closeStart:true,
    strikeFalls:true,strikeContact:"situational-v1",seed:17,venue:"dome"});
  const [a,d]=m.players, reactions=[];
  for(let n=1;n<=5;n++){
    // Return both wrestlers to drill spacing; leave damage, stamina, balance
    // and the recorded contact history untouched.
    Object.assign(a,{x:-.48,z:0,angle:Math.PI/2});
    Object.assign(d,{x:.48,z:0,angle:-Math.PI/2,mode:"stun",duration:110});
    const previous=m.serial;
    const edge=localCombatCommand(m,a,d,{act:"kick",x:0,z:1,pressId:n},venues.dome,()=>false);
    step(m,{0:edge,1:{}});
    const latest=()=>m.events.find(e=>e.n>previous&&e.outcome==="hit");
    for(let i=0;i<60&&!latest();i++)step(m,{0:{},1:{}});
    const hit=latest();
    assert.ok(hit);
    reactions.push(hit.balance??hit.fallDirection);
    if(d.mode==="down")break;
    for(let i=0;i<60&&a.mode!=="ready";i++)step(m,{0:{},1:{}});
  }
  assert.deepEqual(reactions,["check","stagger","stagger","knee","side"]);
  assert.ok(d.damageMap.leg[0]>.65);
  assert.equal(d.falls,1);
});
