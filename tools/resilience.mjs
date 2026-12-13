// tools/resilience.mjs
// Virtual-time delivery and scheduling probes, separate from the Worker
// integration and physical latency/soak measurements.
import assert from "node:assert/strict";
import {createMatch,cleanInput,step,currentRules} from "../src/simulation.js";
import {packFrame,readFrame} from "../src/broadcast.js";
import {enqueuePress,captureLimit} from "../src/command-queue.js";
import {air,rotateShow} from "../edge/channel.js";
import {shortlist} from "../src/show.js";
import {measureBout} from "../src/card-lab.js";

const clock=60/1000;
for(const ms of [0,60,120,200])for(const seat of [0,1]){
  const m=createMatch({ids:["dale","vex"],seed:1107,mode:"online",venue:"dome",format:"sprint"});
  const frames=[],commands=[],delivery=[],queues=[[],[]],held=[{},{}],latest=[-1,-1];
  let viewer=createMatch(m.options),prior=0,peak=0,bytes=0,skips=0;
  for(let s=0;s<2;s++){
    let at=0;
    for(let t=0;t<3500;t++){
      const phase=t%264;
      const edge=phase<5?"punch":({38:"kick",57:"grapple",81:"kick",121:"jump",130:"kick",208:"grapple",229:"action"})[phase];
      if(!edge && t%5)continue;
      const packet={s:s===0?seat:1-seat,seq:t,x:(seat===s?1:-1)*(phase>90?.8:.31),
        z:phase>204?-.21:0,run:phase>95&&phase<122,guard:s===1 && phase>14 && phase<43,act:edge};
      // Ordered, reliable command channel with jitter and a brief retransmit.
      at=Math.max(at,t+Math.round(ms*.5*clock)+(ms?(t*19+s)%3:0)+(t%179===0?4:0));
      delivery.push({...packet,at});
      if(t%179===0)delivery.push({...packet,at});
    }
  }
  delivery.sort((a,b)=>a.at-b.at);
  for(let tick=0;tick<3600 && !m.result;tick++){
    while(delivery.length && delivery[0].at<=tick) {
      const p=delivery.shift();
      if(p.seq<=latest[p.s])continue;
      latest[p.s]=p.seq;
      const cmd=cleanInput(p);
      held[p.s]={...cmd,act:null};
      if(cmd.act)assert.ok(enqueuePress(queues[p.s],cmd,p.seq,captureLimit));
    }
    const pair=held.map((x,s)=>queues[s].shift()?.command??x);
    commands.push(structuredClone(pair));
    step(m,pair);
    if(!m.result && m.tick%4)continue;
    if(!m.result && (m.tick%76===0 || m.tick>860 && m.tick<897)){skips++;continue;}
    const wire=JSON.stringify(packFrame(m,prior)),packet=JSON.parse(wire);
    bytes+=Buffer.byteLength(wire);peak=Math.max(peak,Buffer.byteLength(wire));
    viewer=readFrame(viewer,packet);prior=m.serial;
    assert.equal(viewer.tick,m.tick);
    for(const [i,f] of viewer.players.entries())for(const key of ["x","z","mode","hp","hits","blocks","falls"])
      assert.deepEqual(f[key],m.players[i][key]);
    assert.deepEqual(viewer.events.map(e=>e.n),m.events.map(e=>e.n));
    frames.push(viewer.tick);
  }
  assert.ok(m.result);
  const replay=createMatch(m.options);
  for(const pair of commands)step(replay,pair);
  assert.deepEqual(replay,m);
  console.log(JSON.stringify({ms,seat,frames:frames.length,skips,peak,mean:Math.round(bytes/frames.length),finish:m.result.method}));
}

// Exercise the real rotation and public projection over a virtual day.
// Replay one real result per slot from a bounded pool of fixtures. A broken
// alarm can trigger a retry but must not invent a result or expose a finish.
const fixtures=shortlist([],40891,8).map(c=>measureBout({...c,rules:currentRules}));
const storage={async put(k,v){this.value=v;},async get(){return this.value;},
  async setAlarm(t){this.alarm=t;},async getAlarm(){return this.alarm;}};
let now=0,turn=0,requests=0,failures=0,late=0,skipped=0;
const broadcastKeys=new Set();
const day=86400000;
let state={kind:"show",rules:currentRules,nonce:8446,sequence:0};
const book=()=>{
  requests++;
  if(requests%41===0){failures++;return null;}
  return fixtures[requests%fixtures.length];
};
while(now<day){
  state=await rotateShow(storage,now,state,book);
  const prior=state.sequence;
  if(state.current && state.next){
    state=await rotateShow(storage,now,state,book);
    assert.equal(state.sequence,prior);
    assert.equal(state.current.end,state.next.start);
  }
  if(turn%31===0)storage.alarm=null;
  const publicView=await (await air(storage,now)).json();
  assert.ok(storage.alarm!=null);
  for(const b of [publicView.current,publicView.next])if(b){
    for(const prop of ["ticks","winner","finish","pattern","lastMove","opening"])assert.ok(!(prop in b));
  }
  if(publicView.current)broadcastKeys.add(publicView.current.start);
  if(!publicView.current)skipped++;
  const next=storage.alarm;
  assert.ok(next>now);
  now=next;
  if(++turn%43===0){now+=8300;late++;}
  if(turn%67===0)state.strategy="classic";
  assert.ok(turn<4000);
}
console.log(JSON.stringify({virtualHours:24,fixtures:fixtures.length,cards:broadcastKeys.size,turn,requests,failures,late,skipped}));
