// tests/gameplay-input-impact-gap.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
import {impactPaintGate} from '../src/combat-clock.js';
import {createCombatLiveness} from '../src/combat-liveness.js';

class Target {
 listeners=new Map();
 addEventListener(type,fn){const list=this.listeners.get(type)??[];list.push(fn);this.listeners.set(type,list);}
 emit(type,fields){const e={defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...fields};for(const fn of this.listeners.get(type)??[])fn(e);}
}
const pad=(kick=false)=>({id:'A',index:0,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:kick&&i===1}))});
const neutral={x:0,z:0,run:false,guard:false,act:null};

test('ten captured mixed edges survive a simulated service gap without false stage attribution or stale contact advance',t=>{
 const win=new Target(),doc=new Target(),root=new Target();doc.hidden=false;doc.hasFocus=()=>true;
 let selected=pad(),clock=0;
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,v] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[selected]}}))Object.defineProperty(globalThis,k,{configurable:true,value:v});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 const match={version:39,phase:'live',tick:301};
 const pending={game:match,tick:301,at:0};
 const liveness=createCombatLiveness({now:()=>clock});
 liveness.matchActivity(match,true,0);liveness.sample('frame',0);
 assert.deepEqual(controls.sample(),neutral);
 const got=[];
 for(let i=0;i<5;i++){
  selected={id:'A',index:0};
  win.emit('keydown',{code:'KeyE'});win.emit('keyup',{code:'KeyE'});
  if(i===0){
   clock=5000;liveness.sample('frame',clock);
   clock=0;liveness.measureStage('input',()=>{clock=5000;});
  }
  selected=pad(true);
  got.push(controls.sample(),controls.sample());
  selected=pad(false);assert.deepEqual(controls.sample(),neutral);
 }
 assert.deepEqual(got,Array.from({length:10},(_,i)=>({...neutral,act:i%2?'kick':'action',pressId:i+1})));
 assert.equal(controls.dropped,0);
 assert.equal(liveness.report(clock).channels.frame.maxGapMs,5000);
 assert.equal(liveness.report(clock).stages.input.samples,0);
 assert.equal(impactPaintGate(pending,match,false,clock,false,true,true),'wait');
 assert.equal(impactPaintGate(pending,match,false,clock,false,true),'clear');
});
