// tests/open-rules-stomp.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,enableOpenRulesExhibition,step,stepOpenRulesExhibition} from "../src/simulation.js";
function fixture(seat,open){
 const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],venue:"dome",closeStart:true});
 if(open)enableOpenRulesExhibition(m);
 const a=m.players[seat],p=m.players[1-seat];
 Object.assign(a,{x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(p,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
 const tick=(attack={},defend={})=>(open?stepOpenRulesExhibition:step)(m,{[seat]:attack,[1-seat]:defend});
 return {m,a,p,tick};
}
test("local stomp produces real paired contact in both seats; ordinary mode does not opt in",()=>{
 for(const seat of [0,1])for(const guard of [false,true]){
  const {m,a,p,tick}=fixture(seat,true),hp=p.hp;
  tick({act:"slam",pressId:1},{guard});
  assert.equal(a.action,"standing_stomp");
  for(let i=0;i<25;i++)tick({},{guard});
  const event=m.events.findLast(e=>e.move==="standing_stomp"&&e.outcome);
  assert.equal(event?.outcome,guard?"block":"hit");assert.equal(p.hp<hp,!guard);
  const normal=fixture(seat,false);normal.tick({act:"slam",pressId:1});
  assert.notEqual(normal.a.action,"standing_stomp");
 }
});
