// tests/free-mount-elbow.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {advanceFreeMount} from "../src/free-mount.js";
import {groundContactResponse} from "../src/ground-contact-response.js";
function fixture(){
 const m={},f={age:31,slot:0,mode:"mat",stamina:90,hype:0,hits:0,duration:104,actionInstance:2};
 const p={slot:1,mode:"grounded",stamina:90,hp:100,poise:90,blocks:0,duration:104};
 const g={id:"mount",side:1,landed:true,impact:25},events=[],receipts=[],releases=[];
 const life={release:(v)=>releases.push(v),terminal:()=>{},damage:(_m,_f,_p,d)=>d.damage,
   emit:(_m,type,_f,_p,name)=>{const e={type,name};events.push(e);return e;},
   receipt:(_a,c,status,reason,details)=>receipts.push({id:c.pressId,status,reason,...details})};
 const tick=(cmd={},defense={})=>{advanceFreeMount(m,f,p,g,cmd,defense,life);f.age++};
 return {m,f,p,g,events,receipts,releases,tick};
}
test("elbow has a distinct cost, wind-up, cadence and confirmed contact",()=>{
 for(const guard of [false,true]){
  const {f,p,g,events,receipts,tick}=fixture();
  tick({act:"slam",pressId:1});
  assert.equal(f.stamina,82);assert.equal(g.freeStrike.move,"mat_elbow");
  assert.equal(g.freeStrike.at,41);assert.equal(g.freeReady,52);
  for(let i=0;i<10;i++)tick({},{guard});
  assert.equal(events[0].move,"mat_elbow");assert.equal(events[0].outcome,guard?"block":"hit");
  assert.equal(p.hp,guard?100:90);assert.equal(p.blocks,guard?1:0);
  assert.equal(receipts.filter(r=>r.id===1&&r.status==="started").length,1);
  assert.equal(g.impacts.at(-1).elbow,true);
  assert.ok(groundContactResponse(g,44,25).shock>0);
 }
});
test("an early escape cancels the committed elbow; insufficient reserve rejects it",()=>{
 const a=fixture();a.tick({act:"slam",pressId:1});a.tick({},{act:"dodge"});
 assert.equal(a.releases[0],true);assert.ok(a.receipts.some(r=>r.id===1&&r.status==="canceled"));
 assert.ok(!a.events.some(e=>e.move==="mat_elbow"));
 const b=fixture();b.f.stamina=7;b.tick({act:"slam",pressId:1});
 assert.equal(b.g.freeStrike,undefined);assert.equal(b.receipts[0].reason,"stamina");
});
