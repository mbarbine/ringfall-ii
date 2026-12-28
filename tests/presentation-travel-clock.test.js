// tests/presentation-travel-clock.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';

const match={version:39,tick:105,events:[]};
const runner={x:-.6,z:0,mode:'attack',flight:true,hp:100,outside:false,age:10,duration:20,angle:Math.PI/2};
const other={...runner,x:.6,mode:'ready',flight:false};
const select=(actor,phone=false,venue=null)=>exchangeCinema(match,[actor,other],phone,venue);
const invalid=[NaN,Infinity,-Infinity,'10',true,[10],{}];
const numeric=['focusY','eyeY','dolly','trackX','trackZ'];
const finite=cue=>{for(const key of numeric)assert.ok(Number.isFinite(cue[key]),key);};

test('invalid running pose age cannot generate a camera excursion or NaN',()=>{
  for(const age of [...invalid,undefined,null])for(const phone of [false,true])for(const venue of [null,{ring:false}]){
    const actual=select({...runner,age},phone,venue);
    finite(actual);
    assert.deepEqual(actual,select({...runner,age:0},phone,venue));
  }
});
test('invalid running pose duration cannot generate a camera excursion or NaN',()=>{
  for(const duration of [...invalid,undefined,null])for(const phone of [false,true]){
    const actual=select({...runner,duration},phone);
    finite(actual);
    const expected=select({...runner,age:0,duration:20},phone);
    // Absent travel duration retains the authored 36-tick wide-frame default.
    if(duration==null)expected.dolly=select({...runner,duration:36},phone).dolly;
    assert.deepEqual(actual,expected);
  }
});
test('jump dolly ignores invalid explicit pose clocks but retains absent defaults',()=>{
  const jump={...runner,mode:'jump',flight:false};
  for(const phone of [false,true]){
    const neutral=select({...jump,age:0},phone);
    for(const value of invalid){
      for(const bad of [{age:value},{duration:value}]){
        const actual=select({...jump,...bad},phone);finite(actual);assert.deepEqual(actual,neutral);
      }
    }
    for(const duration of [undefined,null,0])assert.deepEqual(select({...jump,duration},phone),select({...jump,duration:36},phone));
    for(const age of [undefined,null])assert.deepEqual(select({...jump,age},phone),neutral);
  }
});
test('finite running and jumping retain exact authored camera envelopes',()=>{
  for(const age of [-2,0,3,10,20,24])for(const duration of [0,1,20,36])for(const phone of [false,true]){
    const scale=phone?.55:1,arc=Math.sin(Math.PI*Math.max(0,Math.min(1,age/Math.max(1,duration))));
    const actual=select({...runner,age,duration},phone);
    assert.equal(actual.kind,'running');
    assert.equal(actual.trackX,Math.sin(runner.angle)*.22*arc*scale);
    assert.equal(actual.trackZ,Math.cos(runner.angle)*.22*arc*scale);
    const travelArc=Math.sin(Math.PI*Math.max(0,Math.min(1,age/Math.max(1,duration||36))));
    assert.equal(actual.dolly,-.135*travelArc*scale);
    const jump=select({...runner,mode:'jump',age,duration},phone);
    assert.equal(jump.dolly,-.135*travelArc*scale);
  }
});
