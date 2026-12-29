// tests/motion-lab-replay.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotionLabReplay,loadMotionLabReplay,MOTION_REPLAY_WINDOW_TICKS,
  MOTION_REPLAY_PREROLL_TICKS,MOTION_REPLAY_WINDOW_BYTES} from '../src/motion-lab-replay.js';
import {createReplayLibrary} from '../src/replay-library.js';
import {replayState,replayAvailable} from '../src/replay-tape.js';
import {recordMotionLabBout} from './helpers/motion-lab-bout.js';

const time=1000000,fixture=recordMotionLabBout({now:time});
const fresh=()=>structuredClone(fixture.tape);
const fast={yieldWork:async()=>{}};

test('a real completed bout reproduces exact bounded frames and actual events',async()=>{
  const review=createMotionLabReplay(fresh(),{now:()=>time});
  const start=75,clip=await review.prepare(start,fast);
  assert.ok(fixture.tape.through>start+MOTION_REPLAY_WINDOW_TICKS);
  assert.equal(clip.start,start);
  assert.equal(clip.end,start+MOTION_REPLAY_WINDOW_TICKS);
  assert.equal(clip.preRollStart,start-MOTION_REPLAY_PREROLL_TICKS);
  assert.equal(clip.end-clip.preRollStart+1,421);
  assert.ok(clip.bytes>0&&clip.bytes<=MOTION_REPLAY_WINDOW_BYTES);
  for(let tick=clip.preRollStart;tick<=clip.end;tick++)
    assert.deepEqual(clip.frame(tick),fixture.frames[tick]);
  assert.deepEqual(clip.events(),fixture.events.filter(event=>event.t>=clip.start&&event.t<=clip.end));
  assert.deepEqual(clip.highlights(),fixture.tape.highlights);
  assert.throws(()=>clip.frame(clip.preRollStart-1),/outside/);
  assert.throws(()=>clip.frame(clip.end+1),/outside/);
  assert.throws(()=>clip.frame(clip.start+.5),/outside/);
  review.close();
});

test('a short final window exposes the verified terminal authority and outcome',async()=>{
  const review=createMotionLabReplay(fresh(),{now:()=>time});
  const clip=await review.prepare(fixture.tape.through-2,fast);
  assert.equal(clip.end,fixture.tape.through);
  const last=clip.frame(clip.end);
  assert.equal(last.phase,'result');
  assert.equal(replayState(last),fixture.tape.terminal);
  assert.equal(last.result.method,review.details().result.method);
  assert.ok(clip.events().some(event=>event.label==='3'));
  review.close();
});

test('even the first six seconds must verify the full finish outside their window',async()=>{
  const tape=fresh(),terminal=JSON.parse(tape.terminal);
  terminal.players[0].hp-=1;tape.terminal=JSON.stringify(terminal);
  const review=createMotionLabReplay(tape,{now:()=>time});
  assert.ok(tape.through>MOTION_REPLAY_WINDOW_TICKS);
  let progress=0;
  await assert.rejects(review.prepare(0,{...fast,onProgress:row=>{progress=row.tick;}}),/terminal state differs/);
  assert.ok(progress>=MOTION_REPLAY_WINDOW_TICKS);
  review.close();
});

test('the original opening and commands cannot be replaced by an approximate exhibition',async()=>{
  const origin=fresh(),parsed=JSON.parse(origin.initial);
  parsed.rng+=1;origin.initial=JSON.stringify(parsed);
  const first=createMotionLabReplay(origin,{now:()=>time});
  await assert.rejects(first.prepare(0,fast),/opening state differs/);first.close();
  const changed=fresh();changed.changes[0][1]={x:1,z:0};changed.highlights=[];
  const second=createMotionLabReplay(changed,{now:()=>time});
  await assert.rejects(second.prepare(0,fast),/differs from the recording/);second.close();
});

test('highlight labels and serials must reproduce actual match events',async()=>{
  for(const patch of [{label:'Unobserved move'},{serial:9999},{tick:fixture.tape.highlights[0].tick+1}]){
    const tape=fresh();Object.assign(tape.highlights[0],patch);
    const review=createMotionLabReplay(tape,{now:()=>time});
    await assert.rejects(review.prepare(0,fast),/highlight did not reproduce/);
    review.close();
  }
});

test('valid recordings with no optional highlights still support full bout review',async()=>{
  const tape=fresh();tape.highlights=[];
  const review=createMotionLabReplay(tape,{now:()=>time}),clip=await review.prepare(0,fast);
  assert.deepEqual(clip.highlights(),[]);assert.ok(clip.events().length);
  assert.deepEqual(clip.frame(0),fixture.frames[0]);review.close();
});

test('recorded roster, venue, custom design and initializer-only options survive unchanged',async()=>{
  const creation={name:'Motion Test',base:'mondo',motion:'sonny',build:'technician',color:'#123456',trim:'#abcdef'};
  const actual=recordMotionLabBout({now:time,options:{ids:['mondo','sonny'],venue:'yard',
    designs:[creation,null],intent:'classic',spacing:'footwork-v3'}});
  const review=createMotionLabReplay(actual.tape,{now:()=>time}),details=review.details();
  assert.deepEqual(details.options,actual.tape.options);
  assert.equal(details.options.intent,'classic');assert.equal(details.options.venue,'yard');
  assert.deepEqual(details.options.designs[0],creation);
  const clip=await review.prepare(0,fast);
  assert.deepEqual(clip.frame(0),actual.frames[0]);
  assert.deepEqual(clip.frame(clip.end),actual.frames[clip.end]);review.close();
});

test('source tapes, metadata, frames and event rows remain isolated from caller mutation',async()=>{
  const tape=fresh(),review=createMotionLabReplay(tape,{now:()=>time});
  tape.options.ids.reverse();tape.changes[0][1]={act:'kick'};tape.terminal='changed';tape.expiresAt+=1000;
  const details=review.details();details.options.ids.reverse();details.result.method='Changed';
  const clip=await review.prepare(0,fast),frame=clip.frame(0),rows=clip.events(),marks=clip.highlights();
  frame.players[0].hp=0;rows[0].label='Changed';marks[0].label='Changed';
  assert.deepEqual(clip.frame(0),fixture.frames[0]);
  assert.deepEqual(clip.events(),fixture.events.filter(event=>event.t<=clip.end));
  assert.deepEqual(clip.highlights(),fixture.tape.highlights);
  assert.deepEqual(review.details().options,fixture.tape.options);
  assert.equal(review.details().expiresAt,fixture.tape.expiresAt);review.close();
});

test('a replacement window invalidates the old frames, including already returned handles',async()=>{
  const review=createMotionLabReplay(fresh(),{now:()=>time});
  const first=await review.prepare(0,fast),second=await review.prepare(80,fast);
  assert.throws(()=>first.frame(0),/window has changed/);
  assert.throws(()=>first.events(),/window has changed/);
  assert.throws(()=>first.highlights(),/window has changed/);
  assert.deepEqual(second.frame(80),fixture.frames[80]);
  review.close();assert.throws(()=>second.frame(80),/closed or expired/);
});

test('cancelled and superseded verification never returns partial frames',async()=>{
  const review=createMotionLabReplay(fresh(),{now:()=>time});
  assert.equal(await review.prepare(0,{...fast,active:()=>false}),null);
  let resolve;
  const paused=new Promise(done=>{resolve=done;});
  const old=review.prepare(0,{yieldWork:()=>paused});
  const next=await review.prepare(100,fast);resolve();
  assert.equal(await old,null);assert.deepEqual(next.frame(100),fixture.frames[100]);review.close();
});

test('expired recordings fail admission and cannot restart after a clock rollback',()=>{
  const tape=fresh();assert.throws(()=>createMotionLabReplay(tape,{now:()=>tape.expiresAt}),/retention has expired/);
  let at=time;const review=createMotionLabReplay(tape,{now:()=>at});
  at=tape.expiresAt;assert.throws(review.check,/retention has expired/);
  at=time;assert.throws(review.details,/closed or expired/);
});

test('expiry during cooperative verification releases the attempt without exposing a window',async()=>{
  const tape=fresh();let at=time,progress=0;
  const review=createMotionLabReplay(tape,{now:()=>at});
  await assert.rejects(review.prepare(0,{yieldWork:async()=>{at=tape.expiresAt;},
    onProgress:row=>{progress=row.tick;}}),/retention has expired/);
  assert.equal(progress,120);at=time;
  await assert.rejects(review.prepare(0,fast),/closed or expired/);
});

test('a prepared review loses access to cached frames at its original deadline',async()=>{
  const tape=fresh();let at=time;const review=createMotionLabReplay(tape,{now:()=>at});
  const clip=await review.prepare(0,fast);at=tape.expiresAt-1;assert.ok(clip.frame(0));
  at++;assert.throws(()=>clip.frame(0),/retention has expired/);
  at=time;assert.throws(()=>clip.events(),/closed or expired/);
  assert.throws(()=>clip.highlights(),/closed or expired/);
});

test('malformed windows and clocks fail without admitting new replay state',async()=>{
  const review=createMotionLabReplay(fresh(),{now:()=>time});
  for(const start of [-1,.5,NaN,Infinity,fixture.tape.through+1])
    await assert.rejects(review.prepare(start,fast),/Invalid Motion Lab review window/);
  review.close();
  for(const at of [-1,NaN,Infinity,time+.5])
    assert.throws(()=>createMotionLabReplay(fresh(),{now:()=>at}),/Invalid replay clock/);
});

test('library loading rejects missing, expired, mismatched and unsupported recordings',async()=>{
  let reads=0;const missing={get:async()=>{reads++;return null;}};
  for(const id of ['',null,'../recorded','x'.repeat(81)])
    await assert.rejects(loadMotionLabReplay(missing,id),/Invalid recorded bout identifier/);
  assert.equal(reads,0);
  await assert.rejects(loadMotionLabReplay(missing,'absent'),/unavailable or expired/);
  await assert.rejects(loadMotionLabReplay({get:async()=>fresh()},'different'),/identity did not match/);
  const tape=fresh();
  const library=createReplayLibrary({store:{async get(id,at){return id===tape.id&&replayAvailable(tape,at)?tape:null;}},
    now:()=>tape.expiresAt,maxRules:39});
  await assert.rejects(loadMotionLabReplay(library,tape.id,{now:()=>time}),/unavailable or expired/);
  const legacy={v:39,options:tape.options,changes:tape.changes};
  assert.throws(()=>createMotionLabReplay(legacy,{now:()=>time}),/completed, verified command replay/);
  const unsupported=fresh();unsupported.options.mode='training';
  assert.throws(()=>createMotionLabReplay(unsupported,{now:()=>time}),/two-fighter rules-39 singles/);
});

test('loading a retained tape is read-only and keeps its exact identifier and deadline',async()=>{
  const tape=fresh(),calls=[];
  const review=await loadMotionLabReplay({get:async id=>{calls.push(id);return tape;}},tape.id,{now:()=>time});
  assert.deepEqual(calls,[tape.id]);
  assert.equal(review.details().id,tape.id);assert.equal(review.details().expiresAt,tape.expiresAt);
  const clip=await review.prepare(0,fast);assert.ok(clip.frame(0));
  assert.deepEqual(calls,[tape.id]);review.close();
});
