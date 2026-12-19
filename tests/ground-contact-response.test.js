// tests/ground-contact-response.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {groundContactResponse as sample} from "../src/ground-contact-response.js";
const make=(id,extra={})=>({id,side:1,impact:32,impacts:[{t:32,...extra}]});
test("no contact, stale contact, and pre-contact do not sell a strike",()=>{
 assert.equal(sample({id:"senton",evade:15},32,32),null);
 assert.equal(sample({...make("senton"),impact:33},34,32),null);
 assert.equal(sample(make("senton"),31,32),null);
});
test("each drop has a distinct bounded response and blocks absorb weight",()=>{
 const ids=["senton","elbow_drop","leg_drop","head_plunge","mount","pull_out"];
 const signatures=new Set();
 for(const id of ids){
  const hits=[],blocks=[];
  for(let i=0;i<=240;i++){
   const t=32+i/10,a=sample(make(id),t,32),b=sample(make(id,{block:true}),t,32);
   assert.ok(Object.values(a).every(v=>typeof v==="boolean"||Number.isFinite(v)));
   assert.ok(a.shock>=0&&a.shock<=1.10&&b.shock<=a.shock+.00001);
   assert.equal(b.across,0);assert.equal(b.torso,0);
   hits.push(a.shock);blocks.push(b.screen);
  }
  assert.equal(hits[0],0);assert.equal(hits.at(-1),0);
  assert.equal(blocks[0],1);assert.equal(blocks.at(-1),0);
  signatures.add(JSON.stringify(hits));
 }
 assert.equal(signatures.size,ids.length);
});
test("mounted head, body, smack and alternating sides sell different beats",()=>{
 const a=make("mount");a.impact=66;a.impacts=[{t:32},{t:66}];
 const head=sample(a,69,32);
 const body=sample({...a,impacts:[{t:66,body:true}]},69,32);
 const smack=sample({...a,freeCount:2,impacts:[{t:66,side:1,smack:true}]},69,32);
 assert.equal(head.side,-1);assert.equal(smack.side,1);
 assert.ok(head.across>body.across&&body.torso>head.torso);
 assert.equal(head.body,false);assert.equal(body.body,true);
});
