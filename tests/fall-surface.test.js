import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {Highlight} from "../src/broadcast.js";
import {localCombatCommand} from "../src/local-combat-context.js";
import {venues} from "../src/league.js";
import {clearStrikeFall,strikeFallContactAge} from "../src/fall-surface.js";

function bout(venue,outside,slot,policy="situational-v2",poise=15){
 const v=venues[venue],m=createMatch({rules:39,venue,ids:["chad","dale"],seed:17,
   closeStart:true,strikeFalls:true,strikeContact:policy,impactPolicy:"floor-cues-v1"});
 const a=m.players[slot],d=m.players[1-slot],x=outside?v.x+2.12:0;
 Object.assign(a,{x,z:outside?4.23:-.39,angle:outside?Math.PI:0,outside});
 Object.assign(d,{x,z:outside?3.45:.39,mode:"stun",duration:140,
   angle:outside?0:Math.PI,poise,outside});
 const raw={act:"kick",x:0,z:-1,pressId:1};
 const cmd=localCombatCommand(m,a,d,raw,v,()=>false);
 const start=structuredClone(m);
 const advance=(state,input)=>step(state,{[slot]:input,[1-slot]:{}});
 const highlight=new Highlight();
 for(let i=0;i<66;i++){advance(m,i?{}:cmd);highlight.record(m);}
 return {m,d,start,cmd,advance,highlight,hit:m.events.find(e=>e.outcome==="hit")};
}

for(const [venue,outside,surface] of [["dome",false,"canvas"],["turkey_dome",false,"canvas"],["dome",true,"concrete"],
  ["yard",false,"yardTurf"],["backstage",false,"concrete"],["underground",false,"rubber"]])
 test("an authored fall keeps consistent damage, contact and replay on "+venue+(outside?" ringside":""),()=>{
  for(const slot of [0,1]){
   const {m,d,start,cmd,advance,highlight,hit}=bout(venue,outside,slot);
   assert.ok(hit);
   assert.equal(d.falls,1);
   assert.equal(d.downStrikeFall.surface,surface);
   const landings=m.events.filter(e=>e.type==="fall-land");
   assert.equal(landings.length,1);
   const [landing]=landings;
   assert.deepEqual(hit.landing,{surface,direction:landing.fallDirection,at:hit.t+strikeFallContactAge});
   assert.equal(landing.t,hit.landing.at);
   assert.equal(landing.surface,surface);
   assert.equal(landing.surfaceImpact.kind,"fall");
   assert.equal(landing.surfaceImpact.material,surface);
   const beforeCue=highlight.at(landing.t-1),onCue=highlight.at(landing.t);
   assert.ok(!beforeCue.events.some(e=>e.n===landing.n));
   assert.deepEqual(onCue.events.find(e=>e.n===landing.n).surfaceImpact,landing.surfaceImpact);
   assert.equal(Boolean(landing.deck),surface==="canvas");
   assert.equal(Number((100-d.hp).toFixed(2)),hit.loss);
   const replay=JSON.parse(JSON.stringify(start));
   for(let i=0;i<66;i++)advance(replay,i?{}:JSON.parse(JSON.stringify(cmd)));
   assert.deepEqual(JSON.parse(JSON.stringify(replay)),JSON.parse(JSON.stringify(m)));
  }
 });
test("fresh opponents stay up on the floor and old floor tapes keep their outcomes",()=>{
 const fresh=bout("backstage",false,0,"situational-v2",100);
 assert.equal(fresh.d.falls,0);
 assert.ok(fresh.hit.contactQuality);
 const old=bout("backstage",false,0,"situational-v1");
 assert.equal(old.hit.contactQuality,undefined);
 assert.equal(old.hit.landing,undefined);
 assert.equal(old.d.downStrikeFall,undefined);
 const online=createMatch({mode:"online",strikeFalls:true,strikeContact:"situational-v2"});
 assert.equal(online.options.strikeContact,undefined);
});
test("directional floor plan does not cross a fixture, tabletop, or ring boundary",()=>{
 const yard=createMatch({venue:"yard"}),v=venues.yard;
 const p={x:0,z:-1.93,outside:false};
 assert.equal(clearStrikeFall(yard,v,p,0,2),true);
 yard.objects.push({kind:"steps",x:0,z:-.95,outside:false});
 assert.equal(clearStrikeFall(yard,v,p,0,2),false);
 yard.objects.pop();
 yard.table.z=-.95;
 assert.equal(clearStrikeFall(yard,v,p,0,2),false);
 assert.equal(clearStrikeFall(yard,v,{x:0,z:v.z-1,outside:false},0,2),false);
 const m=createMatch({venue:"dome"}), ring=venues.dome;
 assert.equal(clearStrikeFall(m,ring,{x:ring.x+.7,z:ring.z-.9,outside:true},-Math.PI/2,2),false);
});
