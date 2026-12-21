// tests/grip-control-labels.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {gripControlLabels} from '../src/grip-control-labels.js';
const keys={KeyG:'grapple',KeyY:'throw',KeyF:'prop',KeyN:'slam'};
function fixture(policy='entry-only-v2',seat=0){
 const f={slot:seat,target:1-seat,mode:'grip',outside:false,stamina:0};
 const p={slot:1-seat,target:seat,mode:'held',outside:false};
 const players=seat?[p,f]:[f,p];
 return [{version:39,options:{gripPolicy:policy},players},f,p];
}
for(const seat of [0,1])test('engaged low-stamina lift and explicit release remain visible on seat '+seat,()=>{
 const [m,f]=fixture('entry-only-v2',seat);
 assert.equal(gripControlLabels(m,f,keys).lift,'Lift F / R3');
 assert.equal(gripControlLabels(m,f,keys,true).lift,'More → Gear (Lift)');
 assert.match(gripControlLabels(m,f,keys).release,/Throw Y \/ RB\+View · Slam N \/ RB\+↓/);
});
test('local assisted grab and native grab advertise opposite meanings',()=>{
 const [m,f]=fixture();
 assert.match(gripControlLabels(m,f,keys,false,true).release,/Grab to throw G \/ X/);
 assert.match(gripControlLabels(m,f,keys,false,false).release,/Grab releases G \/ X/);
 assert.match(gripControlLabels(m,f,keys,true,true).release,/Grab to throw/);
 assert.match(gripControlLabels(m,f,keys,true,false).release,/Grab releases/);
});
test('older cost policy and invalid ownership cannot promise a free lift',()=>{
 const [m,f,p]=fixture('legacy');
 assert.equal(gripControlLabels(m,f,keys).lift,'');
 f.stamina=12;assert.equal(gripControlLabels(m,f,keys).lift,'Lift F / R3');
 p.target=null;assert.equal(gripControlLabels(m,f,keys),null);
 p.target=f.slot;p.eliminated=true;assert.equal(gripControlLabels(m,f,keys),null);
 p.eliminated=false;assert.equal(gripControlLabels({...m,version:38},f,keys),null);
});
