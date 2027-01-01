// tests/replay-terminal-retention-publication.test.js — Gate terminal publication after authority verification.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayPlayback} from '../src/local-replays.js';
import {captureReplayOrigin,makeReplayTape,rebuildReplayClip} from '../src/replay-tape.js';
const time=1000000,options={ids:['chad','dale'],seed:42,rules:39};
const create=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'chad',slot:0,hp:100},{id:'dale',slot:1,hp:100}],events:[],result:null});
function step(m,{0:command}){
  m.tick++;if(command.act==='kick'){m.players[1].hp-=3;m.events.push({n:++m.serial,t:m.tick,type:'kick',label:'Kick'});}
  if(m.tick===2){m.phase='result';m.result={winner:0,method:'Time',tick:2};}
}
function fixture(){
  const terminal=create(),origin=captureReplayOrigin(options,terminal);
  step(terminal,{0:{act:'kick'}});step(terminal,{0:{}});
  const tape=makeReplayTape({id:'terminal-retention',origin,changes:[[0,{act:'kick'}],[1,{}]],match:terminal,marks:[{start:0,tick:1,end:1,serial:1,kind:'Strike',label:'Kick'}],now:time});
  const match=create();let clock=tape.expiresAt-1,unavailable=false;
  // Model the deadline or a clock fault occurring during the final state comparison.
  const arm=mode=>Object.defineProperty(match,'score',{configurable:true,get(){if(mode==='clock fault')unavailable=true;else if(mode==='deadline')clock=tape.expiresAt;return undefined;}});
  return {tape,match,arm,now:()=>{if(unavailable)throw Error('Clock unavailable');return clock;},restore:()=>{unavailable=false;clock=tape.expiresAt-1;}};
}
for(const mode of ['deadline','clock fault']){
  test(`private local terminal result is not published after ${mode}`,()=>{
    const f=fixture(),p=createLocalReplayPlayback(f.tape,f.match,{now:f.now});
    step(f.match,{0:p.command(0)});assert.equal(p.advanced(f.match,0),false);
    step(f.match,{0:p.command(1)});f.arm(mode);
    assert.throws(()=>p.advanced(f.match,1),/retention has expired/);
    f.restore();assert.equal(p.expired(),true);
  });
  test(`reconstructed highlight is not published after ${mode}`,async()=>{
    const f=fixture();await assert.rejects(rebuildReplayClip({...f,mark:f.tape.highlights[0],step,snapshot:structuredClone,sliceTicks:1,yieldWork:async()=>{if(f.match.tick===2)f.arm(mode);}}),/retention has expired|Clock unavailable/);
  });
}
test('valid terminal playback retains the exact result before the deadline',()=>{
  const f=fixture(),p=createLocalReplayPlayback(f.tape,f.match,{now:f.now});
  step(f.match,{0:p.command(0)});assert.equal(p.advanced(f.match,0),false);
  step(f.match,{0:p.command(1)});f.arm('valid');assert.equal(p.advanced(f.match,1),true);
});
test('valid reconstruction publishes only the selected frames before the deadline',async()=>{
  const f=fixture(),clip=await rebuildReplayClip({...f,mark:f.tape.highlights[0],step,snapshot:structuredClone,sliceTicks:1,yieldWork:async()=>{if(f.match.tick===2)f.arm('valid');}});
  assert.deepEqual(clip.frames.map(m=>m.tick),[0,1]);assert.equal(clip.event.label,'Kick');assert.equal(f.match.result.winner,0);
});
