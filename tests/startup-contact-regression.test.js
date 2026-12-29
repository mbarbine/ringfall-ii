// tests/startup-contact-regression.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createOptionalFeedback} from '../src/optional-feedback.js';
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const contact=readFileSync(new URL('../src/contact.js',import.meta.url),'utf8');

test('match entry initializes feedback before resetting and honors pending app updates',()=>{
  assert.match(main,/import\s*\{createOptionalFeedback\}\s*from\s*"\.\/optional-feedback\.js";/);
  const init=main.match(/^const optionalFeedback=createOptionalFeedback\([^\n]+\);$/m);
  assert.ok(init,'optionalFeedback must be initialized');
  const opening=main.match(/function beginView\(\) \{[\s\S]*?optionalFeedback\.reset\(\);/);
  assert.ok(opening,'shared match reset path');
  assert.match(opening[0],/closeLocalReservations\(\);\s*(?:\$\("game"\)\.classList\.remove\("eliminated-seat"\);\s*)?runtimeBoundary\.clear\(\);\s*optionalFeedback\.reset\(\);/);
  assert.ok(init.index<opening.index);
  let clears=0,reservations=0,learningRetirements=0,canNavigate=false;
  const begin=runInNewContext(init[0]+'\n'+opening[0]+'}\nbeginView;',{
    createOptionalFeedback,console,pwa:{canNavigate:()=>canNavigate},
    retireCombatLearning(){learningRetirements++;},
    closeLocalReservations(){reservations++;},$:()=>({classList:{remove(){}}}),runtimeBoundary:{clear(){clears++;}},
  });
  assert.equal(begin(),null,'a leased document must not reset or start a new match');
  assert.equal(clears,0);assert.equal(reservations,0);assert.equal(learningRetirements,0);
  canNavigate=true;begin();
  assert.equal(clears,1);
  assert.equal(reservations,1);
  assert.equal(learningRetirements,1,'only admitted navigation retires the previous learning session');
});

test('edge-of-reach contact completes the weight transfer without a reference error',()=>{
  const start=contact.indexOf('function shiftWeight(');
  const end=contact.indexOf('\n}',start)+2;
  assert.ok(start>=0&&end>start);
  const vector=()=>({x:0,y:0,z:0,
    subVectors(a,b){this.x=a.x-b.x;this.y=a.y-b.y;this.z=a.z-b.z;return this;},
    length(){return Math.hypot(this.x,this.y,this.z);},
    setLength(n){const k=n/this.length();this.x*=k;this.y*=k;this.z*=k;return this;},
    applyQuaternion(){return this;},
  });
  const hip=vector(),transfer=vector(),moves=[];
  const actor={rules:39,planted:false,transition:{action:'high_punch'},root:{getWorldQuaternion(q){return q;}}};
  const chain={first:.5,second:.5,upper:{getWorldPosition(out){out.x=out.y=out.z=0;return out;}}};
  runInNewContext(contact.slice(start,end)+'\nshiftWeight(actor,contact,chain,target,false,1);',{
    actor,contact:{leg:{}},chain,target:{x:2,y:0,z:0},hip,transfer,rootQ:{},inverse:{copy(){return this;},invert(){return this;}},
    clamp:(n,a,b)=>Math.max(a,Math.min(b,n)),moveBase:(a,v)=>moves.push([v.x,v.y,v.z]),console,
  });
  assert.equal(moves.length,1);
  assert.ok(Math.abs(moves[0][0]-.246)<1e-9);
  assert.ok(moves[0].every(Number.isFinite));
  assert.doesNotMatch(contact,/console\.log\("SP"/);
});
