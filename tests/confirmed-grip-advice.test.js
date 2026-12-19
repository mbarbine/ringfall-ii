// tests/confirmed-grip-advice.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {confirmedGripAdvice as advice} from "../src/confirmed-grip-advice.js";
const m={version:39,phase:"live",options:{mode:"singles"},tick:100};
const f={slot:0,mode:"attack",target:1,confirmed:true,x:0,z:0,stamina:30,combo:{target:1,code:"KP",until:130}};
const p={slot:1,mode:"stun",x:1.2,z:0};
test("confirmed mixed and kick-first strings advertise the existing grip link",()=>{
 for(const code of ["KP","KK","PK","KPK","PPK"])assert.equal(advice(m,{...f,combo:{...f.combo,code}},p).remaining,30);
 assert.ok(advice(m,{...f,mode:"ready"},p));
});
test("advice respects guard, floors, queues, range, stamina and expired links",()=>{
 for(const changed of [{guard:true},{stamina:9},{outside:true},{confirmed:false},{target:2},
 {rebound:1},{pendingPresses:[{}]},{combo:{...f.combo,until:99}},{combo:{...f.combo,code:"K"}}])assert.equal(advice(m,{...f,...changed},p),null);
 for(const changed of [{mode:"down"},{mode:"attack"},{x:1.41},{slot:2}])assert.equal(advice(m,f,{...p,...changed}),null);
 assert.equal(advice(m,f,p,true),null);
 assert.equal(advice({...m,version:38},f,p),null);
 assert.equal(advice({...m,lock:{}},f,p),null);
});
