// tests/context-call-input.test.js
// Exercise actual input edges against native contextual choices without a renderer clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';
import {attachCalls} from '../src/call-pad.js';
import {callPanel} from './call-pad-fixture.js';
import {createMatch,step,currentRules} from '../src/simulation.js';
import {guidance} from '../src/controls.js';
import {arenaContextCalls} from '../src/arena-context-calls.js';
import {updatePiece} from '../src/environment.js';
import {gripPolicy} from '../src/grip-policy.js';
import {venues} from '../src/league.js';

function withInput(run) {
  const previous=new Map(['window','document','navigator'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const nodes=new Map();
  function element(node={hidden:false,disabled:false,dataset:{}},tagName='DIV') {
    const listeners=new Map(),classes=new Set();
    Object.assign(node,{tagName,style:{setProperty(){},removeProperty(){}},
      classList:{add:t=>classes.add(t),remove:t=>classes.delete(t),contains:t=>classes.has(t),
        toggle(t,force){const on=force??!classes.has(t);if(on)classes.add(t);else classes.delete(t);return on;}},
      addEventListener(type,fn){const list=listeners.get(type)??[];list.push(fn);listeners.set(type,list);},
      setPointerCapture(){},
      closest(selector){
        if(selector==='button'&&this.tagName==='BUTTON'||selector==='[data-control]'&&this.dataset.control)return this;
        return this.parentElement?.closest(selector)??null;
      },
      fire(type,options={}){
        const event={type,target:this,timeStamp:performance.now(),defaultPrevented:false,
          preventDefault(){this.defaultPrevented=true;},...options};
        for(const listener of listeners.get(type)??[])listener(event);
        return event;
      }});
    node.setAttribute??=()=>{};
    return node;
  }
  const find=id=>{
    if(!nodes.has(id))nodes.set(id,element(undefined,id==='more-moves'?'BUTTON':'DIV'));
    return nodes.get(id);
  };
  const root=element(callPanel(true));nodes.set('calls',root);
  root.buttons.forEach((button,i)=>{
    element(button,'BUTTON');button.dataset.control='call'+(i+1);button.parentElement=root;
  });
  const guard=element(undefined,'BUTTON'),punch=element(undefined,'BUTTON');
  guard.dataset.control='guard';punch.dataset.control='punch';
  const controls=[guard,punch,...root.buttons],outside=find('window');
  find('moves-tray').hidden=true;
  let active=true,hit=null;
  try {
    Object.defineProperties(globalThis,{
      window:{configurable:true,value:outside},navigator:{configurable:true,value:{getGamepads:()=>[]}},
      document:{configurable:true,value:{getElementById:find,querySelector:find,addEventListener(){},
        elementFromPoint:()=>hit,querySelectorAll:selector=>selector==='[data-control]'?controls:
          selector==='.held'?controls.filter(node=>node.classList.contains('held')):[]}}
    });
    const input=new Input(()=>active,undefined,undefined,()=>currentRules),paint=attachCalls(root,input);
    return run({input,root,guard,punch,outside,find,setHit:node=>{hit=node;},setActive:value=>{active=value;},
      paint(m,f,p,watching=false){return paint(m,f,p,guidance(m,f,input.keys,input.aim,p),null,watching);}});
  } finally {
    for(const [key,descriptor] of previous)
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}

function perched() {
  const m=createMatch({rules:39,mode:'singles',venue:'dome',ids:['chad','dale'],seed:41123});
  const [f,p]=m.players,v=venues.dome;
  Object.assign(f,{x:v.x-.35,z:v.z-.35,stamina:100,vx:0,vz:0,speed:0});
  Object.assign(p,{x:f.x-1.6,z:f.z-1.2,stamina:100,vx:0,vz:0,speed:0});
  step(m,[arenaContextCalls(m,f,p).find(c=>c?.name==='Climb corner').command,{}]);
  assert.equal(f.mode,'perched');
  return {m,f,p};
}

test('Guard slide resolves one displayed flip through its native shortcut, with no compatibility repeat',()=>withInput(ui=>{
  const {m,f,p}=perched();
  // The staged native climb has already consumed its own input edge.
  ui.input.pressSerial=Math.max(0,...f.inputReceipts.map(receipt=>receipt.pressId));
  const pressId=ui.input.pressSerial+1;
  ui.guard.fire('pointerdown',{pointerId:1});ui.paint(m,f,p);
  assert.equal(ui.root.buttons[0].textContent,'Flip elbow');
  const before=JSON.stringify(m);
  let resolutions=0;const resolve=ui.input.resolveCall;
  ui.input.resolveCall=id=>{resolutions++;return resolve(id);};
  ui.setHit(ui.root.buttons[0]);
  ui.outside.fire('pointerup',{pointerId:1});
  ui.guard.fire('lostpointercapture',{pointerId:1});
  ui.guard.fire('click',{detail:1,pointerType:'touch'});
  ui.root.buttons[0].fire('click',{detail:1,pointerType:'touch'});
  assert.equal(resolutions,1);
  assert.equal(JSON.stringify(m),before,'capturing an edge cannot advance or mutate authority');
  const command=ui.input.sample(f,currentRules);
  assert.deepEqual(command,{act:'punch',x:0,z:0,guard:true,run:false,pressId});
  assert.equal(ui.input.sample(f,currentRules).act,null);
  assert.equal(ui.input.aim.guard,false);
  assert.equal(ui.input.guardTap,0);
  step(m,[command,{}]);
  assert.equal(f.mode,'attack');assert.equal(f.action,'aerial_elbow');
  assert.equal(f.inputReceipts.filter(receipt=>receipt.pressId===pressId&&receipt.status==='started').length,1);
}));

test('Guard slide preserves the explicit unguarded running command of Irish whip',()=>withInput(ui=>{
  const m=createMatch({rules:39,mode:'singles',venue:'dome',ids:['chad','dale'],seed:17,gripPolicy});
  const [f,p]=m.players;
  Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(p,{x:.55,z:0,angle:-Math.PI/2,stamina:100});
  step(m,[{act:'grapple'},{}]);for(let i=0;i<24;i++)step(m,[{},{}]);
  ui.input.pressSerial=Math.max(0,...f.inputReceipts.map(receipt=>receipt.pressId));
  const pressId=ui.input.pressSerial+1;
  ui.guard.fire('pointerdown',{pointerId:1});ui.paint(m,f,p);
  assert.equal(ui.root.buttons[0].textContent,'Irish whip');
  ui.setHit(ui.root.buttons[0]);ui.outside.fire('pointerup',{pointerId:1});
  const command=ui.input.sample(f,currentRules);
  assert.deepEqual(command,{act:'grapple',x:0,z:0,guard:false,run:true,pressId});
  step(m,[command,{}]);assert.equal(p.mode,'whipped');
  assert.equal(ui.input.sample(f,currentRules).act,null);
}));

test('hidden, disabled and stale contextual slide destinations cannot dispatch',()=>{
  for(const changed of ['hidden','disabled','stale'])withInput(ui=>{
    let m,f,p;
    if(changed==='disabled'){
      m=createMatch({rules:39,mode:'singles',venue:'yard',ids:['chad','dale'],seed:17});
      [f,p]=m.players;f.stamina=0;updatePiece(m,'chair',{owner:f.slot});
    }else({m,f,p}=perched());
    ui.guard.fire('pointerdown',{pointerId:1});ui.paint(m,f,p);
    if(changed==='hidden')ui.paint(m,f,p,true);
    if(changed==='stale')f.stamina=0;
    if(changed==='disabled')assert.equal(ui.root.buttons[0].disabled,true);
    const before=JSON.stringify(m);
    ui.setHit(ui.root.buttons[0]);ui.outside.fire('pointerup',{pointerId:1});
    assert.equal(ui.input.edges.length,0,changed);
    assert.equal(JSON.stringify(m),before,changed+' must not change authority');
    assert.equal(ui.input.touches.size,0);
    assert.equal(ui.input.aim.guard,false);
  });
});

test('cancellation, lost capture and an already-held destination never synthesize a second call',()=>{
  for(const reason of ['pointercancel','lostpointercapture','held'])withInput(ui=>{
    const {m,f,p}=perched();ui.guard.fire('pointerdown',{pointerId:1});ui.paint(m,f,p);
    ui.setHit(ui.root.buttons[0]);
    let resolutions=0;const resolve=ui.input.resolveCall;
    ui.input.resolveCall=id=>{resolutions++;return resolve(id);};
    if(reason==='held'){
      ui.root.buttons[0].fire('pointerdown',{pointerId:2});
      assert.equal(ui.input.edges.length,1);
      ui.outside.fire('pointerup',{pointerId:1});
      ui.outside.fire('pointerup',{pointerId:2});
      assert.equal(resolutions,1);assert.equal(ui.input.edges.length,1);
    }else{
      (reason==='pointercancel'?ui.outside:ui.guard).fire(reason,{pointerId:1});
      ui.outside.fire('pointerup',{pointerId:1});
      assert.equal(resolutions,0);assert.equal(ui.input.edges.length,0);
      assert.equal(ui.input.guardTap,0);
    }
    assert.equal(ui.input.touches.size,0);
    assert.equal(ui.input.aim.guard,false);
  });
});

test('focused shortcut Space and Enter retain standard click activation while global bindings remain available',()=>withInput(ui=>{
  const {m,f,p}=perched();ui.paint(m,f,p);
  const button=ui.root.buttons[0];
  for(const code of ['Space','Enter']){
    const down=ui.outside.fire('keydown',{code,target:button,repeat:false});
    assert.equal(down.defaultPrevented,false);
    assert.equal(ui.input.edges.length,0,'keydown must leave button activation to the browser');
    const repeat=ui.outside.fire('keydown',{code,target:button,repeat:true});
    assert.equal(repeat.defaultPrevented,true,'a held activation key cannot repeat attacks');
    ui.outside.fire('keyup',{code,target:button});
    button.fire('click',{detail:0});
    assert.equal(ui.input.sample(f,currentRules).act,'punch');
    assert.equal(ui.input.sample(f,currentRules).act,null);
  }
  const more=ui.find('more-moves');
  ui.outside.fire('keydown',{code:'Space',target:more,repeat:false});
  assert.equal(ui.input.edges.length,0);
  more.fire('click',{detail:0});assert.equal(ui.find('moves-tray').hidden,false);
  ui.outside.fire('keydown',{code:'Space',repeat:false});
  assert.equal(ui.input.sample(f,currentRules).act,'jump','unfocused Space retains its binding');
  ui.outside.fire('keyup',{code:'Space'});
  ui.input.keys.Space='kick';
  ui.outside.fire('keydown',{code:'Space',repeat:false});
  assert.equal(ui.input.sample(f,currentRules).act,'kick','custom bindings still own non-button keys');
}));

test('click-only Guard toggles an independent hold and clears on blur, reset and inactive menus',()=>withInput(ui=>{
  const click=()=>ui.guard.fire('click',{detail:0});
  click();assert.equal(ui.input.aim.guard,true);
  assert.equal(ui.input.sample(null,currentRules).guard,true);
  click();assert.equal(ui.input.aim.guard,false);
  assert.equal(ui.input.sample(null,currentRules).guard,false);
  ui.outside.fire('keydown',{code:'KeyI',repeat:false});
  ui.input.sample(null,currentRules);
  click();click();assert.equal(ui.input.aim.guard,true,'keyboard hold survives toggling the click hold');
  ui.outside.fire('keyup',{code:'KeyI'});ui.input.sample(null,currentRules);
  ui.guard.fire('pointerdown',{pointerId:1});
  click();click();assert.equal(ui.input.aim.guard,true,'physical touch still holds Guard');
  ui.outside.fire('pointercancel',{pointerId:1});assert.equal(ui.input.aim.guard,false);
  click();ui.input.clear();assert.equal(ui.input.aim.guard,false);
  click();ui.outside.fire('blur');assert.equal(ui.input.aim.guard,false);
  click();ui.setActive(false);ui.input.pollGamepad(true);
  assert.equal(ui.input.aim.guard,false);
  click();assert.equal(ui.input.aim.guard,false,'an inactive menu cannot toggle Guard');
  assert.equal(ui.input.edges.length,0,'Guard never creates an attack command');
}));
