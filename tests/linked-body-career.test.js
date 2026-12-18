// tests/linked-body-career.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {bodyRecoil} from "../src/linked-body-recoil.js";
import {readSeason,bookings,finishSeason,seasonLine} from "../src/season.js";
test("four linked masses respond in bounded, mirrored and seekable fashion",()=>{
 for(const coupling of [.87,1,1.08,1.22])for(let i=0;i<110;i++){
  const a=bodyRecoil(i/120,1.7,{coupling}),b=bodyRecoil(i/120,1.7,{coupling},-1);
  assert.ok(Object.values(a).every(Number.isFinite));
  assert.ok(Math.abs(a.pelvis)<=.045&&Math.abs(a.abdomen)<=.065&&Math.abs(a.torso)<=.12&&Math.abs(a.neck)<=.10);
  assert.ok(a.roll===-b.roll);assert.deepEqual(a,bodyRecoil(i/120,1.7,{coupling}));
 }
 assert.notEqual(bodyRecoil(.1,1,{coupling:1}).neck,0);
 assert.ok(Object.values(bodyRecoil(.85,1,{coupling:1})).every(x=>x===0));
});
test("career storage rejects malformed records and produces valid bookings",()=>{
 const s=readSeason({bouts:Infinity,points:100,champion:"true",rivals:JSON.parse('{"__proto__":{"heat":999},"dale":{"heat":3,"wins":-1,"memory":{"guard":2}}}'),venueHistory:{yard:{wins:2,losses:-1},unknown:{wins:10}}});
 assert.equal(s.bouts,0);assert.equal(s.points,6);assert.equal(s.champion,false);
 assert.deepEqual(Object.keys(s.rivals),["dale"]);assert.equal(s.rivals.dale.memory.guard,1);
 assert.deepEqual(s.venueHistory.yard,{wins:2,losses:0,draws:0});
 assert.equal(bookings("chad",s)[0].ids[1],"dale");
});
test("career venue record is credited only for the booked match and only once",()=>{
 const s=readSeason(null),card=bookings("chad",s)[0];
 const match={players:card.ids.map(id=>({id,hp:50,scout:{guard:.3}})),options:{venue:card.venue,format:card.format},result:{winner:0}};
 const next=finishSeason(s,card,match);
 assert.equal(next.venueHistory[card.venue].wins,1);assert.match(seasonLine(next),/1\/5 venues fought/);
 assert.equal(finishSeason(next,card,match),next);
 assert.equal(finishSeason(s,card,{...match,options:{...match.options,venue:"invalid"}}),s);
});
