// tests/live-frame-projection.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {packFrame,readFrame,sampleFrame,Highlight} from "../src/broadcast.js";

const quiet=[{},{}];
const wire=m=>readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));

test("a real landing and crawl cross room snapshots without an early crawl or lost damage",()=>{
  const m=createMatch({rules:currentRules,ids:["dale","chad"],closeStart:true,format:"brawl",seed:739});
  step(m,[{act:"slam",pressId:1},{}]);
  while(m.tick<200 && m.players[1].mode!=="down")step(m,quiet);
  assert.equal(m.players[1].mode,"down","the actual throw must reach its fall");
  while(m.tick<250 && (!m.players[1].landed || m.players[1].age<32))step(m,quiet);
  assert.ok(m.players[1].landed);
  const before=wire(m),began=m.tick+1,oldHp=m.players[1].hp;
  for(let i=0;i<5;i++)step(m,[{},{z:1}]);
  const after=wire(m);
  assert.equal(packFrame(m).p[1].length,91);
  assert.ok(after.players[1].crawl?.weight>0,"ordinary movement must produce a visible crawl");
  assert.deepEqual(after.players[1].damageMap,m.players[1].damageMap);
  assert.ok(!sampleFrame(before,after,began-.01).players[1].crawl);
  const start=sampleFrame(before,after,began),middle=sampleFrame(before,after,began+2);
  assert.ok(start.players[1].crawl.weight>0);
  assert.ok(middle.players[1].crawl.phase>start.players[1].crawl.phase);
  assert.equal(middle.players[1].hp,oldHp);
  assert.deepEqual(middle.players[1].damageMap,before.players[1].damageMap);
  assert.deepEqual(sampleFrame(before,after,after.tick),after);
});

test("later real strikes and receipts cannot change an already recorded replay frame",()=>{
  const m=createMatch({rules:currentRules,closeStart:true,seed:424,format:"brawl"}),film=new Highlight();
  step(m,[{act:"punch",pressId:1},{}]);
  film.record(m);
  const saved=structuredClone(film.history[0]);
  for(let t=0;t<100;t++) {
    const act=({0:"punch",1:"kick",2:"punch",3:"punch",60:"grapple",70:"headbutt"})[t];
    step(m,[act?{act,pressId:t+2}:{},{}]);
    film.record(m);
  }
  assert.ok(m.events.some(e=>e.outcome==="hit"));
  assert.ok(m.players[0].inputReceipts.length>saved.players[0].inputReceipts.length);
  assert.deepEqual(film.history[0],saved);
  assert.equal(film.history.length,101,"the current replay retains every simulation tick");
});
