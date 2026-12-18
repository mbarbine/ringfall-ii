// tests/sound.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { impactAt, muteEffects, soundEvents, setImpactVolume } from "../src/sound.js";

function audioContext() {
  const sources = [], pans = [], outputs = [], levels = [], gains=[];
  const param = () => ({
    setValueAtTime(value, time) { assert.ok(value > 0 && Number.isFinite(time)); },
    exponentialRampToValueAtTime(value, time) { this.setValueAtTime(value, time); },
  });
  const node = () => ({connect: target => target});
  function source() {
    const item = {...node(), frequency:param(), playbackRate:{},
      start(time, offset) { Object.assign(item, {time, offset}); },
      stop(end) { item.end = end; }};
    sources.push(item);
    return item;
  }
  return {
    sources, pans, outputs, levels, gains, currentTime:10, sampleRate:48000,
    createWaveShaper() {
      const output = {...node(), disconnect() { this.muted = true; }};
      outputs.push(output);
      return output;
    },
    createGain() {
      const gain = param();
      gains.push(gain);
      gain.exponentialRampToValueAtTime = (v, t) => {
        gain.setValueAtTime(v, t);
        levels.push(v);
      };
      return {...node(), gain};
    },
    createStereoPanner() {
      const pan = {};
      pans.push(pan);
      return {...node(), pan};
    },
    createOscillator:source,
    createBufferSource:source,
    createBiquadFilter:() => ({...node(), frequency:param()}),
    createBuffer:(_, n) => ({getChannelData:() => new Float32Array(n)}),
  };
}

test("impact volume controls dry and reflected audio independently per context",()=>{
  for(const [setting,expected] of [[0,0],[1.25,1.25],[7,1.6]]){
    const ctx=audioContext(),other=audioContext();
    setImpactVolume(ctx,setting);
    impactAt(ctx,false);
    impactAt(other,false);
    const values=c=>c.gains.map(g=>g.value).filter(Number.isFinite);
    assert.deepEqual(values(ctx),[expected,expected]);
    assert.deepEqual(values(other),[]);
  }
});
test("a heavier slam has a longer, stronger response at its deck position", () => {
  function landing(slamPower, x) {
    const ctx = audioContext();
    impactAt(ctx, false, null, {type:"throw", n:14, deck:[x, 0, 1], slamPower}, 42);
    assert.equal(ctx.sources[0].time, 42);
    assert.ok(ctx.sources.every(s => s.time >= 42 && s.end > s.time && s.end < 43));
    assert.ok(ctx.pans[0].value * x > 0);
    assert.ok(ctx.pans[1].value * x < 0);
    return {end:Math.max(...ctx.sources.map(s => s.end)), peak:Math.max(...ctx.levels)};
  }
  const heavy = landing(1.75, -3), light = landing(1.2, 3);
  assert.ok(heavy.end > light.end && heavy.peak > light.peak);
});

test("a dive owns its landing and leaves simultaneous unrelated hits audible", () => {
  const a = audioContext(), b = audioContext(), c = audioContext();
  const dive = {type:"dive-hit", slot:0, target:1, t:8};
  const hit = {...dive, type:"kick", move:"frog_splash", outcome:"hit"};
  soundEvents(a, [dive]);
  soundEvents(b, [hit, dive]);
  soundEvents(c, [hit, dive, {...hit, slot:2, target:3, move:"side_kick"}]);
  assert.equal(a.sources.length, b.sources.length);
  assert.ok(c.sources.length > b.sources.length);
});

test("crowd triggers are spaced and mute disconnects all tails before re-enabling", () => {
  const ctx = audioContext(), events = [{type:"signature", n:3, slamPower:1.54}];
  assert.equal(soundEvents(ctx, events, 4), true);
  assert.equal(soundEvents(ctx, events, 4.15), false);
  assert.equal(soundEvents(ctx, events, 4.8), true);
  assert.equal(ctx.outputs.length, 1);
  assert.ok(ctx.outputs[0].curve.every(v => Math.abs(v) < .72));
  muteEffects(ctx);
  muteEffects(undefined);
  assert.ok(ctx.outputs[0].muted);
  assert.equal(soundEvents(ctx, events, 4.9), true);
  assert.equal(ctx.outputs.length, 2);
});

test("sections answer on the audio clock without playing a late cue after decode", async t => {
  const ctx = audioContext(), sample = {duration:2.6};
  const fetch = t.mock.method(globalThis, "fetch", async () => ({
    ok:true, arrayBuffer:async () => new ArrayBuffer(8),
  }));
  ctx.decodeAudioData = async () => sample;
  soundEvents(ctx, [{type:"near-fall", n:3}], 2);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ctx.sources.length, 0);
  soundEvents(ctx, [{type:"near-fall", n:4}], 3);
  soundEvents(ctx, [{type:"near-fall", n:5}], 3.02);
  soundEvents(ctx, [{type:"near-fall", n:7}], 4);
  assert.equal(fetch.mock.callCount(), 1);
  const [a, b] = ctx.sources;
  assert.equal(ctx.sources.length, 2);
  assert.ok(a.time > 3 && b.time > 4);
  assert.notEqual(a.offset, b.offset);
  for (const clip of ctx.sources) {
    assert.equal(clip.buffer, sample);
    assert.ok(clip.offset + (clip.end - clip.time) * clip.playbackRate.value < sample.duration);
  }
});

test("a missed dive has a smaller solo canvas cue and no completion cheer", () => {
  const miss = audioContext(), connect = audioContext();
  const event = {slot:0, target:1, t:8, n:17};
  assert.equal(soundEvents(miss, [{...event, type:"dive-miss", outcome:"miss"}], 20), false);
  assert.equal(soundEvents(connect, [{...event, type:"dive-hit", deck:[3, 0, 1.2]}], 20), true);
  assert.ok(miss.sources.length >= 2 && miss.sources.length < connect.sources.length);
  assert.ok(Math.max(...miss.levels) < Math.max(...connect.levels));
  assert.ok(miss.sources.every(s => s.time >= 20 && s.end < 20.3));
});
