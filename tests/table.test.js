import {gripTicks} from "../src/chain.js";
// tests/table.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step, canCover } from "../src/simulation.js";
import { tableGap, bodyOnTable, clearTable } from "../src/table.js";
import { landingAt } from "../src/environment.js";
import { readFrame, packFrame, sampleFrame } from "../src/broadcast.js";

function walk(rules) {
  const m=createMatch({venue:"yard",ids:["chad_young","chad"],rules});
  for(const p of m.players)Object.assign(p,{x:p.slot?.49:-.49,z:-2.19});
  for(let i=0;i<49;i++) {
    const input=i<33 ? {z:-1} : {};
    step(m,[input,input]);
    if(rules>=12) for(const p of m.players)
      assert.ok(tableGap(m.table,p)>=.53-1e-8);
  }
  return m;
}

test("two wrestlers walking side by side stop before the Yard tabletop, old tapes keep their path",()=>{
  const before=walk(11),after=walk(12);
  for(const p of before.players)assert.equal(tableGap(before.table,p),0);
  for(const p of after.players) {
    assert.ok(Math.abs(p.z+2.7375)<1e-7);
    assert.equal(p.speed,0);
  }
  assert.ok(!after.table.broken);
});

test("running, corner corrections and sideways movement preserve clearance on both floors",()=>{
  for(const venue of ["yard","backstage","dome"]) {
    const m=createMatch({venue}),[f,p]=m.players;
    const outside=venue==="dome", radius=outside?.34:.53;
    for(let i=0;i<32;i++) {
      const a=Math.PI*i/16;
      Object.assign(f,{outside,x:m.table.x+.85*Math.sin(a),z:m.table.z+.38*Math.cos(a)});
      clearTable(m,f);
      assert.ok(tableGap(m.table,f)>=radius-1e-8);
    }
    Object.assign(f,{x:m.table.x,z:m.table.z+1.3});
    p.x=-3;
    for(let i=0;i<34;i++) {
      step(m,[{z:-1,run:true},{}]);
      assert.ok(tableGap(m.table,f)>=radius-1e-8);
    }
    const x=f.x;
    for(let i=0;i<10;i++)step(m,[{x:-1,z:-1,run:true},{}]);
    assert.ok(f.x<x-.12);
    assert.ok(!m.table.broken);
  }
});

test("a body crosses the board on descent, breaks it once, then takes one landing",()=>{
  const m=createMatch({venue:"yard",ids:["chad_young","chad"]}),[a,b]=m.players;
  a.x=b.x=0;a.z=-1.47;b.z=-2.48;
  // The carry preview must recognise the torso even when the boots miss.
  assert.equal(landingAt(m,a.x,a.z-1.36,false,0),"table");
  assert.notEqual(landingAt(m,a.x,a.z-1.36,false,Math.PI),"table");
  // Grab at tick 20 commits the release after the initial tie.
  const delay=gripTicks(m)-(20-11);
  let pre,post;
  while(m.tick<98+delay) {
    step(m,[m.tick===10?{act:"grapple"}:m.tick===19?{act:"grapple"}:{},{}]);
    if(m.tick===74+delay)pre=readFrame(createMatch(m.options),packFrame(m));
    if(m.tick===78+delay)post=readFrame(pre,packFrame(m,pre.serial));
  }
  const breaks=m.events.filter(e=>e.prop==="table");
  assert.equal(breaks.length,1);
  assert.equal(breaks[0].t,76+delay);
  assert.ok(!sampleFrame(pre,post,75.9+delay).table.broken);
  assert.equal(sampleFrame(pre,post,76+delay).table.brokeAt,76+delay);
  assert.ok(post.table.broken);
  assert.equal(post.players[1].hp,100);
  assert.equal(m.marks.length,1);
  assert.equal(m.marks[0].t,86+delay);
  // Opening reserve scales damage. The table bonus sets a 390-tick sell.
  assert.ok(Math.abs(b.hp-94.834)<.001);
  assert.equal(b.sell.duration,390);
  assert.equal(a.hits,1);
  assert.ok(tableGap(m.table,b)>.26);
  Object.assign(a,{x:m.table.x,z:m.table.z,mode:"ready"});
  clearTable(m,a);
  assert.equal(tableGap(m.table,a),0);
});

test("a knockdown across the edge cannot be covered before the board breaks",()=>{
  const m=createMatch({venue:"backstage"}),[a,b]=m.players;
  Object.assign(a,{x:0,z:-1.7});
  Object.assign(b,{x:0,z:-2.7,mode:"down",duration:115,angle:0,landed:false});
  assert.ok(bodyOnTable(m,b));
  assert.ok(!canCover(m,a,b));
  for(let i=0;i<13;i++)step(m,[{},{}]);
  assert.ok(m.table.broken);
  assert.ok(canCover(m,a,b));
  assert.equal(m.marks.length,1);
});

test("opponents route around either axis of an intact table to resume combat",()=>{
  for(const [x,z] of [[0,1.1],[1.65,0],[.13,1.3],[-1.78,.25]]) {
    const m=createMatch({venue:"yard",difficulty:"hard",ids:["chad","dale"]});
    for(const p of m.players){
      p.x=(p.slot?-1:1)*x;p.z=m.table.z+(p.slot?-1:1)*z;
    }
    const engaged=()=>m.events.some(e=>e.outcome==="hit"||e.type==="grip");
    while(m.tick<180&&!engaged())step(m);
    assert.ok(engaged());
    assert.ok(!m.table.broken);
  }
});

test("legacy backstage grapple recorded inside the table still breaks it at the landing",()=>{
  const m=createMatch({venue:"backstage",rules:11}),[a,b]=m.players;
  a.x=-.48;b.x=.48;a.z=b.z=-3.6;
  step(m,[{act:"grapple"},{}]);
  step(m,[{act:"kick"},{}]);
  for(let i=0;i<50;i++)step(m,[{},{}]);
  assert.equal(m.events.filter(e=>e.type==="break").length,1);
  assert.equal(m.table.brokeAt,m.marks[0].t);
});
