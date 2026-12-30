// tests/sound.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { impactAt, muteEffects, soundEvents, setImpactVolume, arenaCue } from "../src/sound.js";
import { ArenaCues, spatialCue } from "../src/gpu-arena-cues.js";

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

test("fitted gait, exertion and finish cues respect cuts, stereo, distance and immediate mute",()=>{
  const ctx=audioContext(),camera={matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,2,5,1]}};
  const p={x:-1,y:0,z:0};
  const left=spatialCue(camera,p);
  assert.ok(left.pan<0&&spatialCue(camera,{...p,z:-9}).level<left.level);
  camera.matrixWorld.elements[0]=-1;
  assert.equal(spatialCue(camera,p).pan,-left.pan);
  const f={id:"chad",x:-1,z:0,mode:"ready",gaitPhase:.9,speed:3,slot:0,stamina:80};
  const foot={side:-1,leg:{},phase:.91,placed:p},actor={contacts:[foot]};
  const cursor=new ArenaCues(),m={players:[f],tick:1};
  const play=()=>cursor.sample(m,[actor],camera,cue=>arenaCue(ctx,cue,"dome"));
  play();m.tick++;foot.phase=.01;play();play();
  assert.equal(cursor.counts.step,1);
  assert.equal(ctx.sources.length,2);
  assert.ok(ctx.pans[0].value>0);
  m.tick++;foot.phase=.96;play();m.tick+=10;foot.phase=.03;play();
  assert.equal(cursor.counts.step,1);
  Object.assign(f,{mode:"throw",age:1,duration:12});m.tick++;play();
  f.age=5;m.tick+=4;play();
  assert.equal(cursor.counts.exhale,1);
  m.result={winner:0};m.tick++;play();play();
  assert.equal(cursor.counts.finish,1);
  assert.ok(ctx.sources.some(s=>s.time>ctx.currentTime+.35));
  muteEffects(ctx);
  assert.ok(ctx.sources.every(s=>s.end===ctx.currentTime));
});

test("an event observer reports only cues that scheduled voices, with their own audio-clock times",()=>{
  const ctx=audioContext(),observed=[];
  const events=[
    {type:"release",pairRecovery:true,t:1,n:1},
    {type:"punch",outcome:"hit",t:3,n:2},
    {type:"kick",outcome:"miss",t:4,n:3},
    {type:"unvoiced",t:5,n:4},
    {type:"block",outcome:"block",t:10,n:5},
  ];
  soundEvents(ctx,events,5,"dome",(...args)=>observed.push(args));
  assert.deepEqual(observed.map(([n,at])=>[n,at]),[[2,5.016],[3,5.024],[5,5.034]]);
  for(const [,at,count] of observed){
    assert.ok(count>0);
    assert.ok(ctx.sources.some(voice=>Math.abs(voice.time-at)<1e-6));
  }
  muteEffects(ctx);
  assert.ok(ctx.sources.every(voice=>voice.end===ctx.currentTime));
});

test("one interrupted output and a failed source stop cannot leave other scheduled cues alive",()=>{
  const ctx=audioContext();
  soundEvents(ctx,[{type:"punch",outcome:"hit",t:1,n:1},{type:"kick",outcome:"block",t:5,n:2}],15,"dome");
  const old=ctx.sources.slice();
  assert.ok(old.length>2);
  ctx.outputs[0].disconnect=()=>{throw Error("lost output");};
  old[0].stop=()=>{throw Error("source ended");};
  old[0].disconnect=()=>{old[0].detached=true;};
  muteEffects(ctx);muteEffects(ctx);
  assert.equal(old[0].detached,true);
  assert.ok(old.slice(1).every(voice=>voice.end===ctx.currentTime));
  soundEvents(ctx,[{type:"block",t:6,n:3}],17);
  assert.equal(ctx.outputs.length,2,"fresh playback cannot reconnect the discarded graph");
  assert.ok(ctx.sources.slice(old.length).every(voice=>voice.end>17));
});

test("a voice that started but refused to schedule its stop is disconnected and canceled",()=>{
  const ctx=audioContext(),source=ctx.createBufferSource;
  ctx.createBufferSource=()=>{
    const voice=source(),stop=voice.stop;
    voice.disconnect=()=>{voice.detached=true;};
    voice.stop=at=>{if(at!==ctx.currentTime)throw Error("scheduled stop failed");stop(at);};
    return voice;
  };
  assert.throws(()=>soundEvents(ctx,[{type:"miss",t:1,n:1}],15),/scheduled stop failed/);
  assert.equal(ctx.sources[0].detached,true);
  assert.equal(ctx.sources[0].end,ctx.currentTime);
});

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

test("ground landings use each venue's acoustics while explicit misses stay airy", () => {
  const cue = {type:"dive-hit", n:17, deck:[2, 0, 1.4]};
  const captures = ["dome","turkey_dome","yard","backstage","underground"].map(venue=>{
    const ctx=audioContext();
    assert.equal(soundEvents(ctx,[cue],20,venue),true);
    const landing = ctx.sources.map(x=>[x.time,x.end]);
    const miss = audioContext();
    assert.equal(soundEvents(miss,[{...cue,type:"kick",outcome:"miss"}],20,venue),false);
    assert.equal(miss.sources.length,1);
    assert.ok(miss.sources[0].end < 20.2);
    return landing;
  });
  assert.equal(new Set(captures.map(JSON.stringify)).size,5);
  assert.ok(captures[2].length < captures[0].length,"outdoors has no opposite-side reflection or ring frame");
  const stale = audioContext(), current = audioContext();
  soundEvents(stale,[cue],20,"toString");
  soundEvents(current,[cue],20,"dome");
  assert.deepEqual(stale.sources.map(x=>[x.time,x.end]),current.sources.map(x=>[x.time,x.end]));
});

test("a venue crowd cue is bounded and mute cancels its pending source", async t => {
  const sample = {duration:2.6};
  const fetch = t.mock.method(globalThis,"fetch",async()=>({
    ok:true,arrayBuffer:async()=>new ArrayBuffer(1),
  }));
  const hall = audioContext(), yard = audioContext();
  for (const ctx of [hall,yard]) {
    ctx.decodeAudioData=async()=>sample;
    soundEvents(ctx,[{type:"near-fall",n:2}],9);
  }
  await new Promise(resolve=>setImmediate(resolve));
  soundEvents(hall,[{type:"near-fall",n:2}],10,"backstage");
  soundEvents(yard,[{type:"near-fall",n:2}],10,"yard");
  assert.ok(yard.sources[0].time<hall.sources[0].time);
  assert.ok(hall.levels[0]<yard.levels[0]);
  muteEffects(hall);
  assert.equal(hall.sources[0].end,10,"future crowd starts have stop scheduled before onset");
  assert.ok(hall.outputs[0].muted);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(hall.sources.length,1,"decode never enqueues a reaction after mute");
  soundEvents(hall,[{type:"near-fall",n:3}],11,"backstage");
  await new Promise(resolve=>setImmediate(resolve));
  soundEvents(hall,[{type:"near-fall",n:4}],12,"backstage");
  assert.equal(hall.sources.length,2);
  assert.equal(fetch.mock.callCount(),2,"one decode per context even across mute");
});

test("blocked swings stay on the guard mix, not the clean hit or flurry accent",()=>{
  const event={type:"kick",t:8,n:17,zone:"body",flurry:true,impulse:1};
  const blocked=audioContext(),guard=audioContext(),clean=audioContext();
  assert.equal(soundEvents(blocked,[{...event,outcome:"block"}],20,"dome"),false);
  assert.equal(soundEvents(guard,[{...event,type:"block",outcome:"block",flurry:false}],20,"dome"),false);
  assert.equal(soundEvents(clean,[{...event,outcome:"hit"}],20,"dome"),true);
  assert.deepEqual(blocked.sources.map(x=>[x.time,x.end]),guard.sources.map(x=>[x.time,x.end]));
  assert.ok(clean.sources.length>blocked.sources.length);
  assert.ok(Math.max(...clean.levels)>Math.max(...blocked.levels));
});

test("buffered fracture and landing keep a bounded gap; mute still cancels pending tails",()=>{
  const fracture={type:"break",t:100,n:9,prop:"pallet"},fall={type:"throw",t:104,n:10,branch:"drive",slamPower:1.5},
    sameTick={...fall,t:100},late={...fall,t:108};
  const first=audioContext();
  soundEvents(first,[fracture],10,"dome");
  const firstLandingOnset=twin=>{
    const second=audioContext();
    soundEvents(second,[fracture,twin],10,"dome");
    const sample=second.sources[first.sources.length].time;
    muteEffects(second);
    assert.ok(second.sources.every(src=>src.end===10));
    return sample;
  };
  assert.equal(firstLandingOnset(sameTick),10);
  assert.equal(firstLandingOnset(fall),10.032);
  assert.equal(firstLandingOnset(late),10.034);
});

test("power, aerial and signature accents carry distinct time signatures",()=>{
  const profiles=[{type:"throw",branch:"drive"},{type:"dive-hit"},{type:"signature"}];
  const signatures=profiles.map(profile=>{
    const ctx=audioContext();
    soundEvents(ctx,[{...profile,t:1,n:1,slamPower:1.4,deck:[0,0,1.4]}],10,"dome");
    return JSON.stringify(ctx.sources.map(node=>[node.time,node.end]));
  });
  assert.equal(new Set(signatures).size,3);
});

test("an ordinary reversal gives a short grip cue, not a hard strike rumble or long slam tail",()=>{
  const control=audioContext(),land=audioContext(),block=audioContext();
  soundEvents(control,[{type:"reversal",t:8,n:17,slot:0,target:1}],20,"dome");
  soundEvents(land,[{type:"throw",t:8,n:17,slot:0,target:1,slamPower:1.4}],20,"dome");
  soundEvents(block,[{type:"block",outcome:"block",t:8,n:17,slot:0,target:1}],20,"dome");
  assert.equal(control.sources.length,3);
  assert.notDeepEqual(control.sources.map(s=>s.time),block.sources.map(s=>s.time));
  assert.ok(Math.max(...control.sources.map(s=>s.end))<20.14);
  assert.ok(Math.max(...land.sources.map(s=>s.end))>20.25);
});

test("observed fixture crashes use separate bounded silhouettes, never a generic canvas fall",()=>{
  function voice(prop,type="scenery-hit",extra={}) {
    const ctx=audioContext();
    const event=Object.freeze({type,prop,x:-3,t:5,n:11,impulse:1,...extra});
    soundEvents(ctx,[event],20,"dome");
    return ctx;
  }
  const rail=voice("rail"),steps=voice("steps"),lamp=voice("lampLeft","break"),
    cabinet=voice("speakerRight"),unknown=voice("unrecorded-prop");
  assert.equal(rail.sources.length,3);
  assert.equal(steps.sources.length,3);
  assert.equal(cabinet.sources.length,3);
  assert.equal(lamp.sources.length,5);
  assert.equal(rail.pans[0].value<0,true);
  assert.equal(steps.sources[1].end>rail.sources[1].end,true);
  assert.equal(cabinet.sources[1].end<rail.sources[1].end,true);
  assert.ok(unknown.sources.length>steps.sources.length,"unknown historical payloads keep the old cue");
  assert.equal(voice("rail","scenery-hit",{outcome:"miss"}).sources.length,1,"miss stays airy");
  muteEffects(lamp);
  assert.ok(lamp.sources.every(s=>s.end===lamp.currentTime),"mute cancels all pending fixture voices");
});

test("confirmed mounted strikes couple briefly to the floor without becoming a slam",()=>{
  const mat=audioContext(),standing=audioContext(),slam=audioContext();
  const event={type:"punch",move:"mat_right",outcome:"hit",t:8,n:17,zone:"body",impulse:.8};
  soundEvents(mat,[{...event,mat:true}],20,"dome");
  soundEvents(standing,[event],20,"dome");
  soundEvents(slam,[{...event,type:"dive-hit",mat:true,slamPower:1.4}],20,"dome");
  assert.equal(mat.sources.length,standing.sources.length+2);
  assert.ok(Math.max(...mat.sources.map(x=>x.end))<Math.max(...slam.sources.map(x=>x.end)));
  muteEffects(mat);assert.ok(mat.sources.every(x=>x.end===mat.currentTime));
});

test("recorded landing position pans the cue and ringside concrete omits canvas resonance",()=>{
 const base={type:"fall-land",t:12,n:1,x:-2,impulse:.9};
 const mat=audioContext(),floor=audioContext();
 impactAt(mat,false,null,{...base,deck:[-2,0,.9],surfaceImpact:{material:"canvas",x:2,z:0,force:.9}},20,"dome");
 impactAt(floor,false,null,{...base,surfaceImpact:{material:"concrete",x:2,z:0,force:.9}},20,"dome");
 assert.ok(mat.pans[0].value>0 && floor.pans[0].value>0);
 assert.ok(mat.sources.length>floor.sources.length);
});
