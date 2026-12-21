// tests/call-pad-revision.test.js
// Renderer changes must not carry modern disabled or queued UI into archived rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import {attachCalls} from '../src/call-pad.js';
import {createMatch,step} from '../src/simulation.js';
import {updatePiece} from '../src/environment.js';
import {pendingLandingCall,releaseLocalLandingCall} from '../src/local-landing-reservation.js';

function panel() {
  const element=()=>{
    const attributes=new Map();
    return {hidden:false,disabled:false,textContent:'',dataset:{},
      get title(){return attributes.get('title')??'';},
      set title(value){attributes.set('title',String(value));},
      setAttribute:(name,value)=>attributes.set(name,String(value)),
      getAttribute:name=>attributes.get(name)??null,
      removeAttribute:name=>attributes.delete(name),hasAttribute:name=>attributes.has(name),
      toggleAttribute:(name,on)=>on?attributes.set(name,''):attributes.delete(name)};
  };
  const buttons=Array.from({length:4},element),root={...element(),hidden:true,querySelectorAll:()=>buttons};
  const input={keys:{},aim:{guard:false}},render=attachCalls(root,input);
  return {root,buttons,input,paint:(m,f=m.players[0],p=m.players[1],landing=false)=>render(m,f,p,{},null,false,landing)};
}

function standing(rules=39) {
  const m=createMatch({rules,mode:'singles',venue:'yard',ids:['chad','dale'],seed:17});
  Object.assign(m.players[0],{x:-.55,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(m.players[1],{x:.55,z:0,angle:-Math.PI/2,stamina:100});
  return m;
}

function archivedPresentation(ui) {
  assert.deepEqual(ui.buttons.map(button=>button.textContent),['Uppercut','Wheel kick','Jump knee','Sweep']);
  assert.equal(ui.root.hasAttribute('data-live-context'),false);
  assert.equal(ui.root.hasAttribute('data-landing'),false);
  for(const [i,button] of ui.buttons.entries()){
    assert.equal(button.disabled,false);
    assert.equal(button.title,'');
    assert.equal(button.hasAttribute('aria-label'),false);
    assert.equal(button.hasAttribute('aria-pressed'),false);
    assert.equal(button.dataset.key,String(i+1));
    assert.equal(button.getAttribute('aria-keyshortcuts'),String(i+1));
  }
}

test('a disabled current chair bank cannot disable or misname an archived bank, and returning current repaints it',()=>{
  const ui=panel(),current=standing();current.players[0].stamina=0;
  updatePiece(current,'chair',{owner:0});ui.paint(current);
  assert.equal(ui.buttons[0].disabled,true);
  assert.equal(ui.buttons[0].textContent,'Chair sweep');
  assert.match(ui.buttons[0].getAttribute('aria-label'),/Chair sweep.*stamina/);
  const modernResolver=ui.input.resolveCall;

  const archived=standing(38);ui.paint(archived);
  archivedPresentation(ui);assert.notEqual(ui.input.resolveCall,modernResolver);
  const command=ui.input.resolveCall('call1');
  assert.deepEqual(command,{act:'punch',x:0,z:-1,guard:false,run:false});
  step(archived,[command,{}]);assert.equal(archived.players[0].mode,'attack');

  const archiveResolver=ui.input.resolveCall;
  ui.input.keys.Digit2='kick';ui.paint(current);
  assert.notEqual(ui.input.resolveCall,archiveResolver);
  assert.equal(ui.root.hasAttribute('data-live-context'),true);
  assert.equal(ui.buttons[0].disabled,true);
  assert.equal(ui.buttons[0].textContent,'Chair sweep');
  assert.match(ui.buttons[0].title,/stamina/);
  assert.equal(ui.input.resolveCall('call1'),undefined);
  assert.equal(ui.input.resolveCall('call4').act,'prop');
  assert.equal(ui.buttons[1].dataset.key,'');
  assert.equal(ui.buttons[1].hasAttribute('aria-keyshortcuts'),false);
});

test('a real queued landing loses its presentation flags across a renderer switch without changing its authority',()=>{
  const m=createMatch({rules:39,mode:'singles',venue:'dome',ids:['chad','dale'],seed:418001,closeStart:true});
  const f=m.players[1],p=m.players[0];
  Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,stamina:100,speed:0,vx:0,vz:0});
  Object.assign(p,{x:.55,z:0,angle:-Math.PI/2,stamina:100,speed:0,vx:0,vz:0});
  const tick=(command={})=>step(m,{1:command,0:{}});
  tick({act:'slam',pressId:1});
  for(let n=0;n<100&&!(f.mode==='throw'&&f.duration-f.age<=30);n++)tick();
  assert.equal(f.mode,'throw');assert.equal(f.duration-f.age,30);
  const ui=panel();ui.paint(m,f,p,true);
  tick(releaseLocalLandingCall(m,f,p,{...ui.input.resolveCall('call4'),pressId:2}));
  ui.paint(m,f,p,true);
  assert.equal(ui.root.hasAttribute('data-landing'),true);
  assert.equal(ui.buttons[3].getAttribute('aria-pressed'),'true');
  assert.equal(pendingLandingCall(m,f).act,'fly');
  const before=JSON.stringify(m),queued={...pendingLandingCall(m,f)};

  ui.paint(standing(38));archivedPresentation(ui);
  assert.equal(ui.input.resolveCall('call4').act,'kick');
  assert.equal(JSON.stringify(m),before);
  assert.deepEqual(pendingLandingCall(m,f),queued);

  ui.paint(standing());
  assert.equal(ui.root.hasAttribute('data-landing'),false);
  assert.ok(ui.buttons.every(button=>!button.hasAttribute('aria-pressed')));
  assert.equal(ui.input.resolveCall('call4').act,'kick');
});
