// tests/presentation-arena-audio.test.js
// Exercise the actual sound dispatcher with bounded, observable Web Audio nodes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {soundEvents,muteEffects} from '../src/sound.js';
function context(sample){
  const voices=[],pans=[],outputs=[];
  const node=()=>({connect(target){this.next=target;return target;}});
  const param=()=>({setValueAtTime(v,t){assert.ok(v>0&&Number.isFinite(t));},exponentialRampToValueAtTime(v,t){this.setValueAtTime(v,t);}});
  const source=()=>{const v={...node(),frequency:param(),playbackRate:{},start(time,offset){Object.assign(this,{time,offset});},stop(end){this.end=end;}};voices.push(v);return v;};
  const ctx={voices,pans,outputs,currentTime:10,sampleRate:48000,
    decodeAudioData:async()=>sample,createWaveShaper(){const o={...node(),disconnect(){this.muted=true;}};outputs.push(o);return o;},
    createStereoPanner(){const o={...node(),pan:{}};pans.push(o);return o;},createGain:()=>({...node(),gain:param()}),
    createBufferSource:source,createOscillator:source,createBiquadFilter:()=>({...node(),frequency:param()}),
    createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)})};
  return ctx;
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const cue=(n,x)=>({type:'near-fall',n,t:10,x,slot:0,target:1});
async function ready(t){
  const sample={duration:3},fetch=t.mock.method(globalThis,'fetch',async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})),ctx=context(sample);
  soundEvents(ctx,[cue(1,-4)],1);await tick();assert.equal(ctx.voices.length,0);
  return {sample,fetch,ctx};
}
const crowd=({ctx,sample})=>ctx.voices.filter(v=>v.buffer===sample);
const pan=v=>v.next?.next?.next?.pan?.value;

test('the actual sound dispatcher answers two separate sections in one update and cancels both on mute',async t=>{
  const f=await ready(t),{ctx}=f;const events=[cue(4,-4),cue(5,4),cue(6,-3)];
  const before=structuredClone(events);soundEvents(ctx,events,10,'dome');const voices=crowd(f);
  assert.equal(voices.length,2);assert.ok(voices.some(v=>pan(v)<0)&&voices.some(v=>pan(v)>0));assert.deepEqual(events,before);
  muteEffects(ctx);assert.ok(voices.every(v=>v.end===ctx.currentTime));assert.equal(ctx.outputs[0].muted,true);assert.equal(f.fetch.mock.callCount(),1);
});
test('serial parity never flips a spatial crowd reaction, and unknown positions are centered',async t=>{
  const f=await ready(t);soundEvents(f.ctx,[cue(2,-4)],10);soundEvents(f.ctx,[cue(3,-4)],12);soundEvents(f.ctx,[{type:'near-fall',n:8,t:20}],14);
  assert.deepEqual(crowd(f).map(pan),[-.7,-.7,0]);
});
test('per-section cooldown allows the other side while limiting total overlapping clips',async t=>{
  const f=await ready(t);soundEvents(f.ctx,[cue(2,-4)],10);soundEvents(f.ctx,[cue(3,-3)],10.1);soundEvents(f.ctx,[cue(4,4)],10.1);
  soundEvents(f.ctx,[cue(5,0)],10.2);soundEvents(f.ctx,[cue(6,-4)],10.4);assert.equal(crowd(f).length,3);
  soundEvents(f.ctx,[cue(7,-4)],12);assert.equal(crowd(f).length,4);
});
test('nested blocked contact, misses and administrative repairs never launch crowd-section audio',async t=>{
  const f=await ready(t);soundEvents(f.ctx,[{type:'dive-hit',n:2,t:10,contact:{outcome:'block',x:-3}},{...cue(3,3),pairRecovery:true},{type:'kick',outcome:'miss',n:4,t:10,x:4}],10);
  assert.equal(crowd(f).length,0);
});
