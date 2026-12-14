// tests/infighting.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {roster} from "../src/league.js";
import {arcs,counterWindow} from "../src/infighting.js";
import {packFrame,readFrame,sampleFrame} from "../src/broadcast.js";
import {dailyCard,readDaily,finishDaily,stars} from "../src/daily.js";

const silent=[{},{}];
const hook={act:"punch",guard:true},knee={act:"kick",guard:true},grab={act:"grapple"};
function pair(ids,rules=23) {
  const m=createMatch({ids,rules,venue:"dome"});
  m.players[0].x=-.49;m.players[1].x=.49;
  return m;
}
function round(m,n) {for(let t=0;t<n;t++)step(m,silent);}
function seats(slot,a,b={}) {return slot?[b,a]:[a,b];}

test("three deliberate contacts earn one throw, a fourth hit and one fall on either side",()=>{
  for(const slot of [0,1]) {
    const m=pair(["chad","holly_claw"]);
    const f=m.players[slot],p=m.players[1-slot];
    step(m,seats(slot,grab));round(m,6);
    step(m,seats(slot,hook));
    for(const next of [knee,hook,{act:"kick"}]) {
      const beat=f.inside;
      assert.ok(beat);
      round(m,arcs[beat.id].contact);
      assert.equal(beat.chain,f.hits);
      assert.equal(f.inside.outcome,"hit");
      step(m,seats(slot,next));
      round(m,arcs[beat.id].release-arcs[beat.id].contact-1);
    }
    assert.equal(f.mode,"throw");
    assert.equal(p.mode,"thrown");
    round(m,f.duration);
    assert.deepEqual([f.hits,p.falls,p.blocks],[4,1,0]);
    assert.deepEqual(m.events.filter(e=>e.inside).map(e=>e.inside),[1,2,3,4]);
    const copy=readFrame(pair(m.options.ids),JSON.parse(JSON.stringify(packFrame(m))));
    assert.deepEqual(copy.players.map(x=>[x.hits,x.falls,x.blocks]),m.players.map(x=>[x.hits,x.falls,x.blocks]));
  }
});

test("block cancels the buffered link, opens a reversal and cannot credit the attacker",()=>{
  for(const slot of [0,1])for(const guard of [true,false]) {
    const m=pair(),f=m.players[slot],p=m.players[1-slot];
    step(m,seats(slot,grab));round(m,20);step(m,seats(slot,hook));round(m,8);
    step(m,seats(slot,knee));
    const prior=structuredClone(m);
    for(let t=0;t<4;t++)step(m,seats(slot,{},{guard:true}));
    assert.equal(sampleFrame(prior,m,prior.tick+2).players[p.slot].blocks,0);
    assert.equal(sampleFrame(prior,m,prior.tick+3).players[p.slot].blocks,1);
    assert.ok(counterWindow(m,p));
    step(m,seats(slot,{},{...grab,guard}));
    assert.equal(f.mode,guard?"held":"stun");
    assert.equal(p.mode,guard?"grip":"ready");
    assert.equal(f.inside,null);
    assert.deepEqual([f.hits,p.blocks,p.hp],[0,1,100]);
    assert.equal(m.events.at(-1).type,"reversal");
  }
});

test("the entire roster resolves reproducible style and stick combinations with real contact",()=>{
  const all=new Set();
  let contacts=0;
  for(const {id} of roster)for(const slot of [0,1])for(const act of ["punch","kick"])
    for(const [x,z] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]])
      for(const block of [false,true]) {
        const other=id==="atlas"?"chelsea":"atlas";
        const options=seats(slot,id,other);
        const m=pair(options);
        step(m,seats(slot,grab));round(m,12);
        step(m,seats(slot,{act,x,z,guard:true}));
        const f=m.players[slot],p=m.players[1-slot],arc=f.inside.id;
        all.add(arc);
        const copy=structuredClone(m);
        for(let i=0;i<arcs[arc].contact;i++)for(const game of [m,copy])
          step(game,seats(slot,{},{guard:block}));
        assert.deepEqual(m.events,copy.events);
        assert.equal(m.events.at(-1).move,arc);
        assert.deepEqual([f.hits,p.blocks],block?[0,1]:[1,0]);
        contacts++;
      }
  for(const rules of [38,currentRules])for(const act of ["headbutt","kung","smack"])for(const slot of [0,1]){
    const m=pair(undefined,rules);
    step(m,seats(slot,grab));round(m,12);
    step(m,seats(slot,{act}));
    const id=m.players[slot].inside.id;
    round(m,arcs[id].contact);
    assert.equal(m.events.at(-1).move,id);
    assert.equal(m.players[slot].hits,1);
    all.add(id);contacts++;
  }
  console.log("Inside paths",all.size,"resolved exchanges",contacts);
  assert.deepEqual(all,new Set(Object.keys(arcs)));
});

test("steering turns both bodies together, guard resists the drive and archived ties stay fixed",()=>{
  const run=(rules,guard)=>{
    const m=pair(undefined,rules);
    step(m,[grab,{}]);round(m,18);
    const [f,p]=m.players,before=(f.z+p.z)/2;
    for(let i=0;i<20;i++)step(m,[{z:1},{guard}]);
    if(rules>=23) {
      assert.ok(Math.abs(Math.hypot(f.x-p.x,f.z-p.z)-.98)<1e-6);
      assert.ok(Math.cos(f.angle-p.angle)<-.999);
      assert.ok(f.angle<1.1);
    }
    return (f.z+p.z)/2-before;
  };
  assert.ok(run(23,false)>run(23,true)*2);
  assert.equal(run(22,false),0);
});

test("the Inside three drill finishes only on the landing and replays the same counters",()=>{
  const play=()=>{
    const m=createMatch({rules:25,mode:"training",drill:"inside"});
    for(let i=0;i<260 && !m.result;i++) {
      const cmd=({0:grab,9:hook,25:knee,54:hook,80:{act:"punch"}})[i]??{};
      step(m,{0:cmd});
    }
    return m;
  };
  const m=play();
  assert.equal(m.result?.method,"Drill complete");
  assert.equal(m.players[0].hits,4);
  assert.equal(m.players[1].falls,1);
  assert.deepEqual(play(),m);
});

test("daily stars preserve separate best efforts, award one crown per UTC day and reset missed streaks",()=>{
  let data=null;
  for(const day of [20800,20801,20804]) {
    const card=dailyCard("chad",day);
    assert.notEqual(card.rival,"chad");
    const m=createMatch({ids:["chad",card.rival],seed:card.seed,venue:card.venue});
    assert.equal(finishDaily(data,card,m),data);
    Object.assign(m.players[0],{hits:12,blocks:0});m.result={winner:1};
    data=finishDaily(data,card,m);
    assert.deepEqual(stars(card,data),[true,false,false]);
    Object.assign(m.players[0],{hits:0,blocks:4});m.result={winner:0};
    data=finishDaily(data,card,m);
    const again=finishDaily(data,card,m);
    assert.equal(again.crowns,data.crowns);
    assert.equal(again.streak,data.streak);
    assert.deepEqual(stars(card,data),[true,true,true]);
    assert.deepEqual(readDaily(data,day+1).best,[0,0,0]);
  }
  assert.deepEqual([data.streak,data.record,data.crowns],[1,2,3]);
});
