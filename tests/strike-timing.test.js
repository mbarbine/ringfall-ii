// tests/strike-timing.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { Input, readPress } from "../src/input.js";
import { StrikeTiming } from "../src/strike-timing.js";
import { packFrame, readFrame, sampleFrame } from "../src/broadcast.js";
import { createMatch, step, currentRules } from "../src/simulation.js";

const punch = { act: "punch", x: 1 };
function drill(range, guard = false, rules) {
  const match = createMatch({ mode: "training", drill: "timing", rules });
  match.players[0].x = -range / 2;
  match.players[1].x = range / 2;
  const timing = new StrikeTiming();
  function advance(ticks, command = {}) {
    for (let i = 0; i < ticks; i++) {
      const cmd = i === 0 ? command : {};
      step(match, [cmd, { guard }]);
      timing.observe(match, cmd);
    }
  }
  return { match, timing, advance };
}

test("a blocked or missed hook cannot pad the contact stats", () => {
  const miss = drill(3);
  miss.advance(28, punch);
  assert.equal(miss.timing.misses, 1);
  assert.match(miss.timing.cue, /missed/);
  const guard = drill(1.1, true);
  guard.advance(14, punch);
  assert.match(guard.timing.cue, /blocked in 9 ticks/);
  assert.equal(guard.timing.summary(), "");
  assert.equal(guard.timing.misses, 0);
});

for (const rules of [7,8]) test("buffered punch timing includes recovery under rules "+rules, () => {
  const { match, timing, advance } = drill(2,false,rules);
  advance(33, punch);
  match.players[1].x = match.players[0].x + 1.1;
  advance(1, punch);
  assert.equal(match.players[0].buffer.act, "punch");
  advance(20);
  assert.deepEqual(timing.landed, [rules===7 ? 19 : 18]);
  assert.match(timing.summary(), rules===8 ? /18 ticks \(300 ms in game\)/ : /19 ticks \(317 ms in game\)/);
});

test("queued touches and simultaneous pad presses retain independent control snapshots", () => {
  const input = Object.create(Input.prototype);
  Object.assign(input, {
    held: new Set(), touches: new Map([[1, {control:"left"}], [2, {control:"guard"}]]),
    edges: [], padButtons: [],
  });
  const pad = { buttons: Array.from({ length: 12 }, () => ({ pressed: false })), axes: [0, 0] };
  const original = Object.getOwnPropertyDescriptor(navigator, "getGamepads");
  Object.defineProperty(navigator, "getGamepads", { value: () => [pad], configurable: true });
  try {
    input.push("punch", performance.now());
    input.touches.clear();
    pad.axes[0] = 1;
    for (const i of [0, 1, 10]) pad.buttons[i].pressed = true;
    assert.deepEqual(input.sample(), { act: "punch", pressId:1, x: -1, z: 0, guard: true, run: false });
    pad.axes[0] = -1;
    pad.buttons[10].pressed = false;
    for (const [i,act] of ["punch", "kick"].entries())
      assert.deepEqual(input.sample(), { act, pressId:i+2, x: 1, z: 0, guard: false, run: true });
    assert.deepEqual(input.sample(), { act: null, x: -1, z: 0, guard: false, run: false });
    assert.ok(Number.isFinite(input.queueMs));
  } finally {
    if (original) Object.defineProperty(navigator, "getGamepads", original);
    else delete navigator.getGamepads;
  }
});

test("a three-button burst between paints preserves each link and replays exactly", () => {
  const m = createMatch();
  m.players[0].x = -.55;
  m.players[1].x = .55;
  const copy = structuredClone(m);
  const edges = ["punch","punch","kick"].map(act => ({command:{act}}));
  const tape = [];
  for (let i=0;i<110;i++) {
    const command = readPress(edges,m.players[0],{})?.command ?? {};
    tape.push(command);
    step(m,[command,{}]);
  }
  for (const command of tape) step(copy,[command,{}]);
  assert.deepEqual(copy,m);
  assert.deepEqual(tape.filter(c=>c.act).map(c=>c.act),["punch","punch","kick"]);
  assert.deepEqual(m.events.filter(e=>e.outcome==="hit").map(e=>e.move),["jab","rail_cross","front_kick"]);
  const f={mode:"attack",action:"jab",strikeKey:"P",age:1};
  const queue=[{command:{act:"kick"}}];
  assert.equal(readPress(queue,f,{}),undefined);
  queue.push({command:{act:"dodge"}});
  assert.equal(readPress(queue,f,{}).command.act,"dodge");
  assert.equal(queue.length,0);
});

test("room interpolation starts contact, reaction and damage together inside a four-tick packet", () => {
  for(const [rules,t] of [[31,12],[38,9],[currentRules,9]]) for (const guard of [false,true]) {
    const m=createMatch({rules});
    m.players[0].x = -.55;
    m.players[1].x = .55;
    while (m.tick < t-2) step(m,[m.tick ? {} : punch,{guard}]);
    const before = structuredClone(m);
    while (m.tick < t+2) step(m,[{},{guard}]);
    const after = readFrame(before,JSON.parse(JSON.stringify(packFrame(m,before.serial))));
    const early = sampleFrame(before,after,t-.01);
    const frame = sampleFrame(before,after,t);
    assert.ok(!early.players[0].hit && early.players[1].hp===100);
    assert.ok(frame.players[0].hit);
    assert.equal(frame.events.at(-1).outcome,guard ? "block" : "hit");
    assert.equal(frame.players[1][guard ? "guardContact" : "reaction"].t,t);
    assert.equal(frame.players[1].hp,m.players[1].hp);
    assert.equal(before.players[1].hp,100);
  }
});

test("Hands and feet scores alternating hits from either side and replays without a presentation clock",()=>{
  for (const first of ["punch","kick"]) {
    const options={mode:"training",drill:"alternate",seed:8371};
    const m=createMatch(options),replay=createMatch(options),watch=new StrikeTiming();
    const other=first==="punch"?"kick":"punch";
    const tape=[];
    for(const [act,score] of [[first,1],[first,1],[other,2],[first,3],[other,4]]) {
      const [p,q]=m.players;
      assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<1.12);
      for(let i=0;i<210&&!m.result;i++) {
        const cmd=i===0?{act}:{};
        tape.push(cmd);
        step(m,[cmd]);
        watch.observe(m,cmd);
      }
      assert.equal(m.progress,score);
      assert.equal(m.lastStrike,act);
      assert.match(watch.cue,/landed/);
    }
    assert.equal(watch.landed.length,5);
    assert.equal(m.result.method,"Drill complete");
    for (const cmd of tape)step(replay,[cmd]);
    assert.deepEqual(replay,m);
  }
});

test("a blocked or missed kick leaves the next strike open and cannot advance the drill",()=>{
  for(const guard of [true,false]) {
    const m=createMatch({mode:"training",drill:"alternate"}),watch=new StrikeTiming();
    if (!guard) m.players[1].x=2;
    for(let i=0;i<35;i++) {
      const cmd=i===0?{act:"kick",z:-1}:{};
      step(m,[cmd,{guard}]);
      watch.observe(m,cmd);
    }
    assert.match(watch.cue,guard?/blocked/:/missed/);
    assert.equal(watch.misses,guard?0:1);
    assert.equal(m.progress,0);
    assert.equal(m.lastStrike,undefined);
    assert.deepEqual(watch.landed,[]);
  }
});

test("room interpolation plans the lead foot from the same step as a local attack",()=>{
  const m=createMatch();
  m.players[0].x=-.64;
  m.players[1].x=.64;
  step(m,[{act:"kick",z:-1},{}]);
  const start=structuredClone(m);
  for(let i=0;i<4;i++)step(m,[{},{}]);
  const next=readFrame(start,JSON.parse(JSON.stringify(packFrame(m,start.serial))));
  const stepIn=m.players[0].stepIn;
  assert.ok(stepIn.travel>.3);
  assert.deepEqual(next.players[0].stepIn,stepIn);
  assert.deepEqual(sampleFrame(start,next,start.tick+1).players[0].stepIn,stepIn);
  assert.ok(!start.players[0].stepIn);
});
