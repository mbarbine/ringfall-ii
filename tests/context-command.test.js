// tests/context-command.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch } from "../src/simulation.js";
import { contextualChoice, contextualCommand, canContextCover } from "../src/context-command.js";
import { venues } from "../src/league.js";

function setup(venue="dome") {
  const m=createMatch({ids:["chad","dale"],venue,format:"singles",seed:87});
  m.version=21;
  const [f,p]=m.players;
  Object.assign(f,{mode:"ready",x:0,z:0,stamina:80,hype:0});
  Object.assign(p,{mode:"ready",x:1,z:0,stamina:80,hype:0});
  return {m,f,p};
}
const press=(act,extra={})=>({x:0,z:0,guard:false,run:false,act,...extra});

test("Jump is unchanged in open combat and becomes a legal pin or defensive beat on every input path",()=>{
  const {m,f,p}=setup();
  const jump=press("jump");
  assert.equal(contextualCommand(m,f,p,jump),jump);
  Object.assign(p,{mode:"down",age:50,landed:true});
  assert.equal(canContextCover(m,f,p),true);
  // Pin keeps its binding and word; it is no longer flagged urgent —
  // the quality plan teaches one route (Action: Cover) instead of
  // lighting both. See src/context-command.js and
  // docs/UNLEASHED-PRESENTATION-INPUT-QUALITY.md, case (c).
  assert.deepEqual(contextualChoice(m,f,p,jump),{command:"action",word:"Pin",urgent:false});
  assert.equal(contextualCommand(m,f,p,jump).act,"action");
  f.x=venues.dome.x-.4;f.z=venues.dome.z-.4;p.x=f.x-.7;p.z=f.z;
  const inward=press("jump",{x:-1,z:-1});
  assert.deepEqual(contextualCommand(m,f,p,inward),{...inward,x:0,z:0,act:"action"});
  assert.equal(inward.act,"jump");
  m.pin={attacker:p.slot,defender:f.slot};f.mode="covered";
  assert.equal(contextualChoice(m,f,p,jump).word,"Kick out");
  m.pin=null;m.standCount={defender:f.slot};f.mode="down";
  assert.equal(contextualChoice(m,f,p,jump).word,"Get up");
});

test("Jump never invents a cover in a brawl, at ringside, behind a table, or during a landing",()=>{
  const {m,f,p}=setup("backstage");
  Object.assign(p,{mode:"down",age:50,landed:true});
  m.options.format="brawl";
  assert.equal(contextualCommand(m,f,p,press("jump")).act,"jump");
  m.options.format="singles";f.outside=true;
  assert.equal(contextualCommand(m,f,p,press("jump")).act,"jump");
  f.outside=false;
  Object.assign(f,{x:m.table.x-1,z:m.table.z});
  Object.assign(p,{x:m.table.x+.6,z:m.table.z});
  assert.equal(canContextCover(m,f,p),false);
  assert.equal(contextualCommand(m,f,p,press("jump")).act,"jump");
  Object.assign(p,{x:m.table.x,z:m.table.z,age:3,landed:false,angle:0});
  assert.equal(canContextCover(m,f,p),false);
});

test("Action selects an eligible lift while Guard, finish, rear grip and stamina retain their meanings",()=>{
  const {m,f,p}=setup();
  Object.assign(p,{mode:"down",age:50,landed:true});
  assert.equal(contextualChoice(m,f,p,press("action")).word,"Cover");
  assert.equal(contextualCommand(m,f,p,press("action")).act,"action");
  m.options.format="brawl";
  assert.equal(contextualChoice(m,f,p,press("action")).word,"Lift");
  assert.equal(contextualCommand(m,f,p,press("action")).act,"prop");
  Object.assign(f,{mode:"grip",target:p.slot});
  Object.assign(p,{mode:"held",target:f.slot});
  assert.equal(contextualCommand(m,f,p,press("action")).act,"prop");
  assert.equal(contextualCommand(m,f,p,press("action",{guard:true})).act,"action");
  f.inside={id:"tie_knee",start:3};
  assert.equal(contextualCommand(m,f,p,press("action")).act,"action");
  delete f.inside;
  f.rear=true;
  assert.equal(contextualCommand(m,f,p,press("action")).act,"action");
  f.rear=false;f.hype=75;
  assert.equal(contextualChoice(m,f,p,press("action")).word,"Finish");
  f.hype=0;f.stamina=11;
  assert.equal(contextualCommand(m,f,p,press("action")).act,"action");
});

test("Action keeps ring return, corner and finisher priority over nearby equipment",()=>{
  const {m,f,p}=setup();
  m.objects[0].owner=f.slot;
  assert.equal(contextualChoice(m,f,p,press("action")).word,"Drop");
  f.hype=75;
  assert.equal(contextualChoice(m,f,p,press("action")).word,"Finish");
  f.hype=0;f.x=venues.dome.x-.4;f.z=venues.dome.z-.4;
  assert.equal(contextualChoice(m,f,p,press("action",{x:-1,z:-1})).word,"Climb");
  f.outside=true;f.x=venues.dome.x+.6;f.z=0;
  assert.equal(contextualChoice(m,f,p,press("action")).word,"Return");
  assert.equal(contextualCommand(m,f,p,press("action")).act,"action");
});

test("pickup and carry escape use the same contextual command without changing older replay rules",()=>{
  const {m,f,p}=setup("backstage");
  const chair=m.objects.find(o=>o.kind==="chair");
  f.x=chair.x;f.z=chair.z;p.x=2.5;p.z=2.5;
  assert.equal(contextualChoice(m,f,p,press("action")).word,"Pick up");
  assert.equal(contextualCommand(m,f,p,press("action")).act,"prop");
  Object.assign(f,{mode:"carried",age:20});
  assert.equal(contextualChoice(m,f,p,press("action")).word,"Slip");
  assert.equal(contextualCommand(m,f,p,press("action")).act,"grapple");
  for(let version=7;version<=20;version++) {
    m.version=version;
    for(const act of ["jump","action","prop","punch"]) {
      const input=press(act);
      assert.equal(contextualCommand(m,f,p,input),input);
    }
  }
});
