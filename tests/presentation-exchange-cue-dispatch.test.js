// tests/presentation-exchange-cue-dispatch.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';

const a={x:-.6,z:0,mode:'ready',hp:100,outside:false};
const b={...a,x:.6};
const strike=(outcome,move='jab')=>({type:'strike',outcome,move,t:100});
const select=(events=[],pair=[a,b],phone=false,venue=null,tick=105)=>exchangeCinema({version:39,tick,events},pair,phone,venue);

test('automatic live cue dispatch does not construct or scan transient membership lists',()=>{
  const original=Array.prototype.includes;
  const frames=600,outputs=[];
  let scans=0;
  try{
    Array.prototype.includes=function(...args){scans++;return original.apply(this,args);};
    for(let i=0;i<frames;i++)outputs.push(select());
  }finally{Array.prototype.includes=original;}
  const expected={kind:'neutral',focusY:0,eyeY:0,dolly:0,trackX:0,trackZ:0,stable:false};
  assert.ok(outputs.every(cue=>JSON.stringify(cue)===JSON.stringify(expected)));
  assert.equal(scans,0,`membership scans across ${frames} neutral frames: ${scans}`);
});

test('all action dispatch predicates preserve cue identity, contact priority and device scale',()=>{
  const scenarios=[
    [[],[a,b],'neutral'],
    [[{type:'reversal',t:100}],[a,b],'reversal'],
    [[{type:'switch',t:100}],[a,b],'reversal'],
    [[{type:'escape',t:100}],[a,b],'reversal'],
    [[strike('miss')],[a,b],'miss'],
    [[strike('short')],[a,b],'miss'],
    [[strike('evade')],[a,b],'miss'],
    [[strike('hit','uppercut')],[a,b],'uppercut'],
    [[strike('hit','leg_sweep')],[a,b],'sweep'],
    [[strike('hit')],[{...a,hp:12},b],'near-ko'],
    [[{type:'throw',t:100}],[a,b],'slam'],
    [[{type:'splash',t:100,contact:{kind:'splash',outcome:'hit'}}],[a,b],'slam'],
    [[{type:'splash',t:100,contact:{kind:'splash',outcome:'slip'}}],[a,b],'miss'],
    [[],[{...a,mode:'grip'},b],'grapple'],
    [[],[{...a,mode:'perched'},b],'perch'],
    [[],[{...a,mode:'attack',flight:true,age:10,duration:20,angle:Math.PI/2},b],'running'],
    [[],[{...a,mode:'attack',combo:{until:106}},b],'combination']
  ];
  const keys=['focusY','eyeY','dolly','trackX','trackZ'];
  for(const [events,pair,kind] of scenarios)for(const venue of [null,{ring:false}]){
    const desktop=select(events,pair,false,venue),phone=select(events,pair,true,venue);
    assert.equal(desktop.kind,kind);assert.equal(phone.kind,kind);
    assert.equal(phone.stable,desktop.stable);
    for(const key of keys)assert.equal(phone[key],desktop[key]*.55);
  }
});
