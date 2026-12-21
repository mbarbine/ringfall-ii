import {callPanel} from "./call-pad-fixture.js";
// tests/call-shortcuts.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {Input} from "../src/input.js";
import {attachCalls,callChoices} from "../src/call-pad.js";
import {moves} from "../src/league.js";

function pair(rules=39,seat=0,rear=false,venue='dome') {
  const m=createMatch({rules,mode:"online",ids:["chad","dale"],seed:77,venue});
  const f=m.players[seat],p=m.players[1-seat];
  Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(p,{x:.55,z:0,angle:-Math.PI/2,stamina:100});
  step(m,{[seat]:{act:"grapple",},[1-seat]:{}});
  for(let i=0;i<40;i++)step(m,[{},{}]);
  assert.equal(f.mode,"grip");
  if(rear) {
    step(m,{[seat]:{act:"dodge",},[1-seat]:{}});
    for(let i=0;i<19;i++)step(m,[{},{}]);
    assert.equal(f.rear,true);
  }
  return {m,f,p};
}

function pad(rules,keys={}) {
  const root=callPanel(true),{buttons}=root;
  const input=Object.create(Input.prototype);
  Object.assign(input,{active:()=>true,rules:()=>rules,held:new Set(),touches:new Map(),
    edges:[],padButtons:[],guardTap:0,pressSerial:10,keys});
  Object.defineProperty(input,"aim",{value:{guard:false}});
  return {input,buttons,root,paint:attachCalls(root,input)};
}

test("each front/rear throw shortcut becomes one actual release in either seat",()=>{
  for(const seat of [0,1])for(const rear of [false,true])for(const index of rear?[0,1,3]:[3]) {
    const {m,f,p}=pair(39,seat,rear),ui=pad(39);
    ui.paint(m,f,p,{tie:true},null,false);
    assert.equal(ui.root.hasAttribute("data-landing"),false);
    const label=ui.buttons[index].textContent;
    ui.input.push("call"+(index+1),performance.now(),{});
    const command=ui.input.sample(f,39);
    assert.equal(command.act,"throw");assert.equal(command.pressId,11);
    step(m,{[seat]:command,[1-seat]:{}});
    assert.equal(f.mode,"throw");assert.equal(p.mode,"thrown");
    assert.equal(moves[f.action].displayName,label);
    assert.equal(f.inputReceipts.filter(r=>r.pressId===11 && r.status==="started").length,1);
    assert.equal(ui.input.sample(f,39).act,null);
  }
});

test("inside shortcuts preserve hand/knee ownership and guard chooses the shown release",()=>{
  for(const [index,key] of [[0,"punch"],[1,"kick"]]) {
    const {m,f,p}=pair();
    const option=callChoices(m,f,p,{tie:true},false,null)[index];
    assert.equal(option.command.act,key);
    step(m,[{...option.command,pressId:11},{}]);
    assert.equal(f.mode,"grip");assert.ok(f.inside);assert.equal(f.throws,0);
  }
  for(const index of [0,1]) {
    const {m,f,p}=pair(39,0,false,'yard');
    const option=callChoices(m,f,p,{tie:true},true,null)[index];
    step(m,[{...option.command,pressId:11},{}]);
    assert.equal(f.mode,"throw");assert.equal(moves[f.action].displayName,option.name);
  }
});

test('guarded ring shortcuts expose the advertised native rope and corner whip in either seat',()=>{
  for(const seat of [0,1])for(const index of [0,1]){
    const {m,f,p}=pair(39,seat),ui=pad(39);ui.input.aim.guard=true;
    ui.paint(m,f,p,{tie:true},null,false);
    assert.equal(ui.buttons[index].textContent,index?'Corner whip':'Irish whip');
    ui.input.push('call'+(index+1),performance.now(),{});
    const command=ui.input.sample(f,39);
    assert.equal(command.act,index?'corner':'grapple');assert.equal(command.run,!index);
    step(m,{[seat]:command,[1-seat]:{}});
    assert.equal(p.mode,'whipped');assert.equal(f.throws,0);
    assert.equal(f.inputReceipts.filter(r=>r.pressId===command.pressId&&r.status==='started').length,1);
  }
});

test("public31 shortcuts retain their published release grammar",()=>{
  const {m,f,p}=pair(31);
  const options=callChoices(m,f,p,{tie:true},false,null);
  assert.deepEqual(options.map(x=>x.command.act),["punch","kick","prop","grapple"]);
  const ui=pad(31);ui.paint(m,f,p,{tie:true},null,false);
  ui.input.push("call4",performance.now(),{});
  const command=ui.input.sample(f,31);
  assert.equal(command.act,"grapple");assert.equal(Object.hasOwn(command,"pressId"),false);
  step(m,[command,{}]);assert.equal(f.mode,"throw");
});

test("hidden calls cannot dispatch and custom digit bindings hide their shortcut label",()=>{
  const {m,f,p}=pair(),ui=pad(38,{Digit1:"kick"});
  ui.paint(m,f,p,{tie:true},null,false);
  assert.equal(ui.buttons[0].dataset.key,"");assert.equal(ui.buttons[1].dataset.key,"2");
  ui.paint(m,f,p,{tie:true},null,true);
  ui.input.push("call4",performance.now(),{});
  assert.equal(ui.input.edges.length,0);
});

test("front-grip Slam shortcut executes the advertised release in both seats, never for the defender",()=>{
  for(const seat of [0,1]) {
    const {m,f,p}=pair(39,seat),ui=pad(39);
    ui.paint(m,f,p,{tie:true},null,false);
    const label=ui.buttons[2].textContent;
    assert.match(label,/^Slam · /);assert.equal(ui.buttons[2].disabled,false);
    ui.input.push("call3",performance.now(),{});
    const command=ui.input.sample(f,39);
    assert.equal(command.act,"slam");
    step(m,{[seat]:command,[1-seat]:{}});
    assert.equal(f.mode,"throw");assert.equal(p.mode,"thrown");
    assert.equal("Slam · "+moves[f.action].displayName,label);
    assert.equal(f.inputReceipts.filter(r=>r.pressId===command.pressId&&r.status==="started").length,1);
    const fresh=pair(39,seat);
    fresh.f.stamina=0;
    const options=callChoices(fresh.m,fresh.f,fresh.p,{tie:true},false,null);
    assert.equal(options[2].enabled,false);
    assert.ok(!callChoices(fresh.m,fresh.p,fresh.f,{tie:true},false,null).some(o=>o?.command.act==="slam"));
  }
});
