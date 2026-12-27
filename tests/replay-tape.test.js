// tests/replay-tape.test.js — Verify command identity, retention and highlight reconstruction.
import test from 'node:test';
import assert from 'node:assert/strict';
import {REPLAY_RETENTION_MS,createReplayRecorder,captureReplayOrigin,appendReplayChange,makeReplayTape,validateReplayTape,replayAvailable,migrateLegacyReplay,replayDescriptor,createReplayCursor,verifyReplayStart,verifyReplayStep,rebuildReplayClip} from '../src/replay-tape.js';
import {createReplayLibrary} from '../src/replay-library.js';
const time=1000000;
function createMatch(options){return {version:39,tick:0,serial:0,rng:options.seed,phase:'live',options:{ids:options.ids,seed:options.seed,rules:39},score:[0,0],players:options.ids.map((id,slot)=>({id,slot,x:slot,hp:100,stamina:50,mode:options.intent==='classic'?'classic':'ready'})),events:[],result:null};}
function step(m,commands){m.tick++;const cmd=commands[0];if(cmd.act==='kick'){m.players[1].hp-=3;m.serial++;m.events.push({n:m.serial,t:m.tick,type:'kick',label:'Kick'});}if(m.tick===5){m.phase='result';m.result={winner:0,method:'Time',tick:5};}}
function fixture(now=time,id='match-1'){
  const options={ids:['chad','dale'],seed:42,intent:'classic'},m=createMatch(options),origin=captureReplayOrigin(options,m),changes=[];
  let previous='';for(let t=0;t<5;t++){const command={act:t===1?'kick':null};previous=appendReplayChange(changes,t,command,previous);step(m,{0:command});command.act='punch';}
  const marks=[{start:0,tick:2,end:5,serial:1,kind:'Strike',label:'Kick'}];
  return makeReplayTape({id,origin,changes,match:m,marks,now});
}
test('retains initializer-only options, detaches commands, and reproduces the exact terminal checkpoint',()=>{
  const tape=fixture();assert.equal(tape.options.intent,'classic');assert.deepEqual(tape.changes,[[0,{act:null}],[1,{act:'kick'}],[2,{act:null}]]);
  const m=createMatch(tape.options),cursor=createReplayCursor(tape);verifyReplayStart(tape,m);
  for(let i=0;i<5;i++){const c=cursor(i);step(m,{0:c});c.act='punch';assert.equal(verifyReplayStep(tape,m,i),i===4);}
  assert.equal(m.players[1].hp,97);assert.equal(tape.changes[1][1].act,'kick');
});
test('detects a different opening, premature or altered terminal result, and skipped ticks',()=>{
  const tape=fixture();assert.throws(()=>verifyReplayStart(tape,createMatch({...tape.options,intent:'changed'})),/opening state/);
  const m=createMatch(tape.options),cursor=createReplayCursor(tape);assert.throws(()=>cursor(1),/consecutive/);
  step(m,{0:cursor(0)});m.phase='result';assert.throws(()=>verifyReplayStep(tape,m,0),/finish differs/);
  const n=createMatch(tape.options),next=createReplayCursor(tape);for(let i=0;i<5;i++)step(n,{0:next(i)});n.players[0].hp=99;
  assert.throws(()=>verifyReplayStep(tape,n,4),/terminal state/);
  assert.throws(()=>verifyReplayStep(tape,n,5),/stopped advancing/);
});
test('rejects malformed timing, unknown rules, corrupt expiration and out-of-bounds marks; preserves old demos',()=>{
  for(const mutate of [x=>x.changes.push([1,{}]),x=>x.changes[0][0]=x.through,x=>x.changes[0][1]={x:Infinity},x=>x.expiresAt++,x=>x.highlights[0].end=6,x=>x.v=40]){
    const tape=fixture();mutate(tape);assert.throws(()=>validateReplayTape(tape,39));
  }
  const old={v:39,options:{ids:['chad','dale']},demo:true,changes:[[0,{}],[0,{act:'kick'}]]};
  assert.equal(createReplayCursor(validateReplayTape(old))(0).act,'kick');assert.throws(()=>migrateLegacyReplay(old,time),/Demonstrations/);
});
test('regenerates a bounded highlight and refuses false marks or cancelled work',async()=>{
  const tape=fixture(),mark=tape.highlights[0],make=()=>createMatch(tape.options);
  let yields=0;const options={tape,match:make(),mark,step,snapshot:m=>structuredClone(m),now:()=>time,sliceTicks:2,yieldWork:async()=>{yields++;}};
  const clip=await rebuildReplayClip(options);assert.equal(clip.event.label,'Kick');assert.deepEqual(clip.frames.map(f=>f.tick),[0,1,2,3,4,5]);assert.equal(clip.frames[0].players[1].hp,100);assert.equal(yields,2);
  await assert.rejects(rebuildReplayClip({...options,match:make(),mark:{...mark,label:'Fake'}}),/Unknown replay highlight/);
  assert.equal(await rebuildReplayClip({...options,match:make(),active:()=>false}),null);
  const changed=fixture();changed.highlights[0].serial=2;
  await assert.rejects(rebuildReplayClip({...options,tape:changed,mark:changed.highlights[0],match:make()}),/did not reproduce/);
});
const memoryStore=()=>{const rows=new Map();return {rows,async put(t){if(rows.has(t.id))return JSON.stringify(rows.get(t.id))===JSON.stringify(t);rows.set(t.id,structuredClone(t));return true;},async get(id,n){const t=rows.get(id);if(t&&!replayAvailable(t,n)){rows.delete(id);return null;}return t??null;},async list(n){for(const [id,t] of rows)if(!replayAvailable(t,n))rows.delete(id);return [...rows.values()].map(replayDescriptor);}};};
test('multiple recent replays survive reopen and expire at exactly twelve hours, not twelve hours after reading',async()=>{
  let now=time;const store=memoryStore(),options={store,now:()=>now,maxRules:39};let lib=createReplayLibrary(options);
  assert.deepEqual(await lib.save(fixture(now,'old')),{durable:true});now+=1000;await lib.save(fixture(now,'new'));
  lib=createReplayLibrary(options);assert.equal((await lib.latest()).id,'new');assert.deepEqual((await lib.list()).map(r=>r.id),['new','old']);
  now=time+REPLAY_RETENTION_MS;assert.equal(await lib.get('old'),null);assert.deepEqual((await lib.list()).map(r=>r.id),['new']);
  now+=1000;assert.deepEqual(await lib.list(),[]);assert.equal(store.rows.size,0);
});
test('quota denial preserves a volatile latest replay without representing it as durable',async()=>{
  let now=time;const fail=async()=>{throw Error('quota');},lib=createReplayLibrary({store:{put:fail,list:fail,get:fail},now:()=>now});
  assert.deepEqual(await lib.save(fixture()),{durable:false});assert.equal((await lib.latest()).id,'match-1');
  now+=REPLAY_RETENTION_MS;assert.equal(await lib.latest(),null);
});
test('legacy migration retains its first-seen deadline and removes only the successfully stored legacy source',async()=>{
  let now=time;const tape=fixture();let legacy=JSON.stringify({v:tape.v,options:tape.options,changes:tape.changes});
  const storage={getItem:()=>legacy,setItem:(k,v)=>{legacy=v;},removeItem:()=>{legacy=null;}};
  const store=memoryStore(),lib=createReplayLibrary({store,legacyStorage:storage,now:()=>now});
  const migrated=await lib.latest();assert.equal(migrated.kind,'legacy-replay');assert.equal(migrated.expiresAt,time+REPLAY_RETENTION_MS);assert.equal(legacy,null);
  now+=1000;assert.equal((await createReplayLibrary({store,legacyStorage:storage,now:()=>now}).latest()).expiresAt,migrated.expiresAt);
  legacy='{invalid';assert.equal((await createReplayLibrary({store,legacyStorage:storage,now:()=>now}).latest()).kind,'legacy-replay');assert.equal(legacy,'{invalid');
});

test('optional recorder rejects skipped admitted ticks without interrupting authority and rejects unfinished capture',()=>{
  const options={ids:['chad','dale'],seed:42,intent:'classic'},m=createMatch(options),r=createReplayRecorder(options,m);
  assert(r.record(0,{}));step(m,{0:{}});assert(!r.record(2,{}));
  while(m.tick<5)step(m,{0:{}});assert.equal(r.finish(m,{id:'bad',now:time}),null);
  const n=createMatch(options),good=createReplayRecorder(options,n);
  while(n.tick<5){const c={act:n.tick===1?'kick':null};assert(good.record(n.tick,c));step(n,{0:c});}
  assert.equal(good.finish(n,{id:'good',now:time}).through,5);
});


test('undated legacy data cannot repeatedly acquire a fresh volatile retention window',async()=>{
  let now=time;const tape=fixture();let raw=JSON.stringify({v:tape.v,options:tape.options,changes:tape.changes});
  const fail=async()=>{throw Error('denied');};
  const storage={getItem:()=>raw,setItem:()=>{throw Error('denied');},removeItem:()=>{raw=null;}};
  const options={store:{put:fail,list:fail,get:fail},legacyStorage:storage,now:()=>now};
  assert.equal(await createReplayLibrary(options).latest(),null);
  now+=REPLAY_RETENTION_MS;assert.equal(await createReplayLibrary(options).latest(),null);assert(raw);
  const store=memoryStore();const migrated=await createReplayLibrary({...options,store}).latest();
  assert.equal(migrated.kind,'legacy-replay');assert.equal(raw,null);
});

test('a dated legacy fallback is physically removed at expiry without reloading the library',async()=>{
  let now=time;const tape=fixture();let raw=JSON.stringify({v:tape.v,options:tape.options,changes:tape.changes});
  const fail=async()=>{throw Error('denied');};
  const storage={getItem:()=>raw,setItem:(k,v)=>{raw=v;},removeItem:()=>{raw=null;}};
  const lib=createReplayLibrary({store:{put:fail,list:fail,get:fail},legacyStorage:storage,now:()=>now,maxRules:39});
  const retained=await lib.latest();assert.equal(retained.expiresAt,time+REPLAY_RETENTION_MS);
  assert.equal(JSON.parse(raw).expiresAt,retained.expiresAt);
  now=retained.expiresAt-1;assert.equal((await lib.latest()).id,retained.id);assert(raw);
  now++;assert.equal(await lib.get(retained.id),null);assert.equal(raw,null);
});

test('a legacy fallback sweep preserves a replacement observed before removal',async()=>{
  let now=time;const tape=fixture();let raw=JSON.stringify(migrateLegacyReplay({v:tape.v,options:tape.options,changes:tape.changes},now));
  const fail=async()=>{throw Error('denied');};
  let replacement=null,reads=0;
  const storage={getItem:()=>{reads++;const value=raw;if(replacement){raw=replacement;replacement=null;}return value;},setItem:(k,v)=>{raw=v;},removeItem:()=>{raw=null;}};
  const lib=createReplayLibrary({store:{put:fail,list:fail,get:fail},legacyStorage:storage,now:()=>now,maxRules:39});
  assert(await lib.latest());now+=REPLAY_RETENTION_MS;
  replacement=JSON.stringify({v:tape.v,options:{...tape.options,seed:43},changes:tape.changes});
  const expected=replacement;assert.deepEqual(await lib.list(),[]);assert.equal(raw,expected);
});

test('a library never makes an expired fallback visible after its clock moves backwards',async()=>{
  let now=time;const tape=fixture(),raw=JSON.stringify(migrateLegacyReplay({v:tape.v,options:tape.options,changes:tape.changes},now));
  const fail=async()=>{throw Error('denied');};
  // Denied deletion leaves a retained raw record, not permission to renew it.
  const storage={getItem:()=>raw,removeItem:()=>{throw Error('denied');}};
  const lib=createReplayLibrary({store:{put:fail,list:fail,get:fail},legacyStorage:storage,now:()=>now,maxRules:39});
  const row=await lib.latest();now=row.expiresAt;assert.equal(await lib.latest(),null);
  now=time+1;assert.equal(await lib.get(row.id),null);assert.deepEqual(await lib.list(),[]);
});


test('expired retained highlights cannot start reconstruction or return frames',async()=>{
  const tape=fixture(),match=createMatch(tape.options);let snapshots=0;
  await assert.rejects(rebuildReplayClip({tape,match,mark:tape.highlights[0],step,
    snapshot:m=>{snapshots++;return structuredClone(m);},now:()=>tape.expiresAt}),/retention has expired/);
  assert.equal(match.tick,0);assert.equal(snapshots,0);
});

test('highlight reconstruction stops at expiry across asynchronous yields',async()=>{
  const tape=fixture(),match=createMatch(tape.options);let now=tape.expiresAt-1,snapshots=0;
  await assert.rejects(rebuildReplayClip({tape,match,mark:tape.highlights[0],step,
    snapshot:m=>{snapshots++;return structuredClone(m);},now:()=>now,sliceTicks:2,
    yieldWork:async()=>{now=tape.expiresAt;}}),/retention has expired/);
  assert.equal(match.tick,2);assert.equal(snapshots,2);
});

test('a completed highlight must still be available when the final snapshot returns',async()=>{
  const tape=fixture(),match=createMatch(tape.options);let now=tape.expiresAt-1;
  await assert.rejects(rebuildReplayClip({tape,match,mark:tape.highlights[0],step,
    snapshot:m=>{if(m.tick===tape.highlights[0].end)now=tape.expiresAt;return structuredClone(m);},
    now:()=>now}),/retention has expired/);
  assert.equal(match.tick,tape.highlights[0].end);
});

// Result cards must agree with the recorded authority.
{
  const options={ids:['chad','dale'],seed:42,rules:39};
  function fixture(result={winner:0,method:'Pinfall',tick:2}){
    const match={version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'chad',slot:0},{id:'dale',slot:1}],result:null};
    const origin=captureReplayOrigin(options,match);
    Object.assign(match,{tick:2,phase:'result',result});
    return {match,tape:makeReplayTape({id:'match-1',origin,changes:[[0,{}]],match,now:1000})};
  }
  for(const [field,value] of [['winner',1],['team',1],['method','Submission'],['tick',1]]){
    test(`a changed ${field} cannot contradict the terminal checkpoint`,()=>{
      const {tape}=fixture();tape.result[field]=value;
      assert.throws(()=>validateReplayTape(tape),/result summary/);
    });
    test(`a changed ${field} cannot appear on a result card`,()=>{
      const {tape}=fixture();tape.result[field]=value;
      assert.equal(replayDescriptor(tape).result,null);
    });
  }
  test('terminal playback cannot accept a changed result summary after admission',()=>{
    const {match,tape}=fixture();validateReplayTape(tape);tape.result.winner=1;
    assert.throws(()=>verifyReplayStep(tape,match,1),/result summary/);
  });
  test('malformed, wrong-revision or nonterminal checkpoints cannot advertise results',()=>{
    for(const mutate of [()=>'{',s=>JSON.stringify({...JSON.parse(s),version:38}),s=>JSON.stringify({...JSON.parse(s),phase:'live'}),s=>JSON.stringify({...JSON.parse(s),tick:1})]){
      const {tape}=fixture();tape.terminal=mutate(tape.terminal);
      assert.throws(()=>validateReplayTape(tape),/result summary/);
      assert.equal(replayDescriptor(tape).result,null);
    }
  });
  test('legitimate solo, team and drawn results preserve the normalized summary',()=>{
    for(const result of [{winner:0,method:'Pinfall',tick:2},{team:1,method:'Time'},{winner:null,team:null,method:'Draw',tick:2}]){
      const {match,tape}=fixture(result);
      assert.equal(validateReplayTape(tape),tape);
      assert.deepEqual(replayDescriptor(tape).result,{winner:result.winner??null,team:result.team??null,method:result.method,tick:result.tick??2});
      assert.equal(verifyReplayStep(tape,match,1),true);
    }
  });
}
