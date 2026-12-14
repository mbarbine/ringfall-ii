// tests/exhibition.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { createMatch, step } from "../src/simulation.js";
import { Recorder } from "../src/recorder.js";
import { packFrame, readFrame } from "../src/broadcast.js";
import { planPress } from "../src/pin.js";
import {gripTicks} from "../src/chain.js";

const card = {ids:["beer_bandit_bill","atlas"],difficulty:"hard",seed:87};

test("seek in both directions across rope contact, pins and the finish without rewriting history", () => {
  const recorded = {...card,rules:7};
  const tape = new Recorder(recorded), live = createMatch(recorded);
  const snapshots = new Map();
  const frames = [0,119,120,508,1338,1823,2460,2882,3311];
  while (!live.result && live.tick<14000) {
    if (frames.includes(live.tick)) snapshots.set(live.tick,structuredClone(live));
    step(live);
    tape.advance();
  }
  assert.deepEqual(tape.match,live);
  assert.equal(live.result.method,"Knockout");
  const count = tape.moments.length;
  assert.ok(count>=10 && tape.moments.some(m=>m.label==="Off the ropes"));
  assert.deepEqual(tape.seek(Infinity),live);
  for (const t of [119,1823,0,120,1338,508,2882,2460]) {
    assert.deepEqual(tape.seek(t),snapshots.get(t));
  }
  assert.deepEqual(tape.seek(1e6),live);
  assert.equal(tape.moments.length,count);
  assert.equal(tape.length,live.tick);
});

test("nearly symmetric covers choose the same side across engines", () => {
  const [a,b] = createMatch(card).players;
  for (const sign of [-1,1]) {
    Object.assign(a,{x:sign*1.25,z:1,angle:0});
    Object.assign(b,{x:a.x,z:2,angle:Math.PI});
    for (const dx of [0,Number.EPSILON,-Number.EPSILON,1e-13,-1e-13]) {
      const path = planPress(a,{...b,x:b.x+dx},"dome");
      assert.equal(path.side,-sign);
    }
  }
});

test("the same pair produces varied openings, follow-ups and finishes in 96 complete matches", () => {
  const openings = new Set(), ends = {}, moves = new Set(), winners = new Set();
  let shortest=Infinity,longest=0;
  const lengths=[];
  for(let seed=1; seed<=96; seed++) {
    const m=createMatch({...card,seed});
    const opening=[];
    while(!m.result && m.tick<18000) {
      const n=m.serial;
      step(m);
      if(n===m.serial)continue;
      for(const event of m.events) {
        if (event.n<=n) continue;
        moves.add(event.label);
        if (opening.length<5 && ["grip","lift","punch","kick","block","reversal","feint","switch","whip"].includes(event.type))
          opening.push(event.label);
      }
    }
    assert.ok(m.result, "stalled seed "+seed);
    winners.add(m.result.winner);
    openings.add(opening.join("|"));
    ends[m.result.method]=(ends[m.result.method]??0)+1;
    lengths.push(m.tick);
    shortest=Math.min(shortest,m.tick);
    longest=Math.max(longest,m.tick);
  }
  console.log("96 rematches",openings.size,"distinct five-event openings",ends,"duration in ticks",shortest,longest);
  lengths.sort((a,b)=>a-b);
  assert.ok(lengths[4]>=1800 && lengths[47]>=2700 && lengths[47]<10800 && longest<=18000);
  assert.ok(openings.size>68);
  assert.ok(ends.Knockout>6 && ends.Pinfall>6);
  assert.ok(winners.has(0)&&winners.has(1));
  for (const move of ["Circuit Trip","Prism Arm Drag","Irish whip","Off the ropes","Top rope","Kick-out"])
    assert.ok(moves.has(move),move);
});

test("front grip reserves the signature, streams the direction and leaves a reversal window",()=>{
  for (const x of [-1,0,1]) {
    const m=createMatch({...card,rules:25});
    const [a,b]=m.players;
    a.x=-.55;
    b.x=.55;
    a.hype=98;
    step(m,[{act:"grapple"},{}]);
    step(m,[{act:"action",guard:true,x},{}]);
    assert.equal(a.commit.act,"action");
    assert.equal(a.hype,98);
    for(let t=1;t<gripTicks(m);t++)step(m,[{},{}]);
    assert.equal(a.action,x?"arm_drag":"takedown");
    assert.equal(a.hype,98);
    const packet=JSON.parse(JSON.stringify(packFrame(m)));
    const frame=readFrame(createMatch({...card,rules:25}),packet);
    assert.equal(frame.players[1].dragSide,x||-1);
    for(let i=0;i<6;i++)step(m,[{},{}]);
    step(m,[{},{act:"grapple"}]);
    assert.equal(m.events.at(-1).type,"reversal");
    assert.equal(b.hp,100);
    assert.equal(b.dragSide,null);
  }
});
