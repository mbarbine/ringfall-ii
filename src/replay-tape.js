// src/replay-tape.js — Versioned command tapes and exact authority checkpoints.
export const REPLAY_RETENTION_MS=12*60*60*1000;
export const MAX_REPLAY_TICKS=360*60+3600;
export const MAX_REPLAY_BYTES=8*1024*1024;
const byteLength=value=>new TextEncoder().encode(value).byteLength;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const integer=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
const clone=x=>JSON.parse(JSON.stringify(x));
// IndexedDB and structuredClone preserve holes that array predicates skip.
function everyOwnSlot(values,predicate){
  for(let i=0;i<values.length;i++)if(!Object.hasOwn(values,i)||!predicate(values[i]))return false;
  return true;
}
function canonical(x){
  if(Array.isArray(x))return x.map(v=>v===undefined?null:canonical(v));
  if(object(x))return Object.fromEntries(Object.keys(x).sort().filter(k=>x[k]!==undefined).map(k=>[k,canonical(x[k])]));
  if(typeof x==='number'&&!Number.isFinite(x))throw Error('Nonfinite replay state');
  return x;
}
const signature=x=>JSON.stringify(canonical(x));
const fields=['id','slot','x','z','angle','hp','stamina','poise','hype','mode','age','duration','action','target','outside','eliminated','hits','blocks','falls','throws','actionInstance','pressWatermark','cornerStyle','design','runTicks','vx','vz','combo','buffer','pendingPresses','recentStrikes','wear','damageMap','reaction','surge','surgeBook'];
// Compare the observed authority, not a client-provided state to restore.
export function replayState(m){
  return signature({version:m.version,tick:m.tick,serial:m.serial,rng:m.rng,phase:m.phase,options:m.options,
    score:m.score,result:m.result,lock:m.lock,pin:m.pin,standCount:m.standCount,
    objects:m.objects,marks:m.marks,adrenaline:m.adrenaline,race:m.race,intermission:m.intermission,
    players:m.players.map(p=>Object.fromEntries(fields.filter(k=>p[k]!==undefined).map(k=>[k,p[k]])))});
}
export function captureReplayOrigin(requested,m){
  if(m.tick!==0||!object(requested)||!integer(m.version,1)||!integer(m.options?.seed,0,0xffffffff))throw Error('Replay must start at the original bell');
  // Preserve original initializer arguments, including options that the engine
  // does not echo in m.options. Pin its resolved seed and authority version.
  return {options:clone({...requested,rules:m.version,seed:m.options.seed}),initial:replayState(m)};
}
export function appendReplayChange(changes,tick,command,previous){
  const packed=JSON.stringify(command);
  if(packed!==previous){
    if(!integer(tick,0,MAX_REPLAY_TICKS-1)||tick<=(changes.at(-1)?.[0]??-1))throw Error('Nonmonotonic replay capture');
    changes.push([tick,JSON.parse(packed)]);
  }
  return packed;
}
function validMark(mark,through){
  return object(mark)&&integer(mark.start,0,through)&&integer(mark.tick,mark.start,through)&&integer(mark.end,mark.tick,through)&&
    mark.end>mark.start&&mark.tick-mark.start<=120&&mark.end-mark.tick<=54&&integer(mark.serial)&&
    typeof mark.kind==='string'&&mark.kind.length<=32&&typeof mark.label==='string'&&mark.label.length<=240;
}
// The desk result is a projection of the recorded terminal authority, not an
// independent claim about the winner or method.
const resultSummary=(result,through)=>({winner:result.winner??null,team:result.team??null,method:result.method,tick:result.tick??through});
function verifiedResultSummary(tape){
  try{
    if(typeof tape.terminal!=='string'||tape.terminal.length>MAX_REPLAY_BYTES)return null;
    const terminal=JSON.parse(tape.terminal);
    if(!object(terminal)||terminal.version!==tape.v||terminal.tick!==tape.through||terminal.phase!=='result'||!object(terminal.result))return null;
    const summary=resultSummary(terminal.result,tape.through);
    return typeof summary.method==='string'&&integer(summary.tick,0,tape.through)&&signature(summary)===signature(tape.result)?summary:null;
  }catch{return null;}
}
export function makeReplayTape({id,origin,changes,match,marks=[],now=Date.now()}){
  if(!origin||match.phase!=='result'||!match.result||!integer(now,0,Number.MAX_SAFE_INTEGER-REPLAY_RETENTION_MS))throw Error('Completed replay required');
  const through=match.tick;
  const tape={schema:1,kind:'command-replay',id,v:match.version,createdAt:now,expiresAt:now+REPLAY_RETENTION_MS,
    options:clone(origin.options),initial:origin.initial,through,terminal:replayState(match),
    result:clone(resultSummary(match.result,through)),
    changes:clone(changes),highlights:marks.slice(0,18).map(projectReplayHighlight)};
  return validateReplayTape(tape,match.version);
}
// Snapshot only the scalar metadata retained by a command tape.
export function projectReplayHighlight(mark){
  return {start:mark.start,tick:mark.tick,end:mark.end,serial:mark.serial,kind:mark.kind,label:mark.label};
}
// Attach optional metadata only after the command tape has pinned terminal authority.
export function attachReplayHighlights(tape,marks){
  if(!tape)return null;
  const highlights=[];
  try{
    for(const mark of marks.slice(0,18)){
      try{
        const projected=projectReplayHighlight(mark);
        if(validMark(projected,tape.through))highlights.push(projected);
      }catch{/* Ignore malformed optional metadata. */}
    }
  }catch{/* A broken highlight collection is optional as well. */}
  if(!highlights.length)return tape;
  try{return validateReplayTape({...tape,highlights},tape.v);}catch{return tape;}
}
export function migrateLegacyReplay(tape,now=Date.now()){
  if(tape?.schema===1)return validateReplayTape(tape);
  validateReplayTape(tape);
  if(tape.demo)throw Error('Demonstrations are not retained matches');
  return validateReplayTape({schema:1,kind:'legacy-replay',id:'legacy-last',v:tape.v,options:clone(tape.options),
    changes:clone(tape.changes),createdAt:now,expiresAt:now+REPLAY_RETENTION_MS,highlights:[]});
}
function validModernCommand(command){
  return object(command)&&Object.keys(command).length<=32&&Object.entries(command).every(([k,v])=>k.length<=64&&
    !['__proto__','constructor','prototype'].includes(k)&&
    (v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=120||typeof v==='number'&&Number.isFinite(v)));
}
export function validateReplayTape(tape,maxRules=Number.MAX_SAFE_INTEGER){
  if(!object(tape)||!integer(tape.v,1,maxRules)||!object(tape.options)||!Array.isArray(tape.options.ids)||
    tape.options.ids.length<2||tape.options.ids.length>4||!everyOwnSlot(tape.options.ids,id=>typeof id==='string'&&id.length>0&&id.length<=96)||
    !Array.isArray(tape.changes)||tape.changes.length>MAX_REPLAY_TICKS)throw Error('Invalid replay header');
  const modern=tape.schema===1&&tape.kind==='command-replay',retained=tape.schema===1;
  if(tape.schema!==undefined&&(!retained||!['command-replay','legacy-replay'].includes(tape.kind)))throw Error('Unsupported replay format');
  if(retained&&(!validId(tape.id)||!integer(tape.createdAt,0,Number.MAX_SAFE_INTEGER-REPLAY_RETENTION_MS)||
    tape.expiresAt!==tape.createdAt+REPLAY_RETENTION_MS||!Array.isArray(tape.highlights)||tape.highlights.length>18))throw Error('Invalid replay retention');
  if(modern&&(!integer(tape.through,1,MAX_REPLAY_TICKS)||tape.options.rules!==tape.v||!integer(tape.options.seed,0,0xffffffff)||
    typeof tape.initial!=='string'||typeof tape.terminal!=='string'||!object(tape.result)||typeof tape.result.method!=='string'||
    !integer(tape.result.tick,0,tape.through)||!everyOwnSlot(tape.highlights,m=>validMark(m,tape.through))))throw Error('Invalid replay checkpoint');
  if(retained&&!modern&&tape.highlights.length)throw Error('Legacy highlights have no verified bound');
  let prior=-1;
  for(const row of tape.changes){
    if(!Array.isArray(row)||row.length!==2||!integer(row[0],0,(modern?tape.through:MAX_REPLAY_TICKS)-1)||row[0]<prior||
      modern&&row[0]===prior||!object(row[1]))throw Error('Invalid replay command timeline');
    if(modern&&!validModernCommand(row[1]))throw Error('Invalid replay command');
    prior=row[0];
  }
  if(byteLength(JSON.stringify(tape))>MAX_REPLAY_BYTES)throw Error('Replay exceeds storage budget');
  if(modern&&!verifiedResultSummary(tape))throw Error('Replay result summary differs from the terminal checkpoint');
  return tape;
}
export function replayAvailable(tape,now=Date.now()){
  return tape?.schema===1&&integer(now)&&integer(tape.createdAt,0,Number.MAX_SAFE_INTEGER-REPLAY_RETENTION_MS)&&
    tape.expiresAt===tape.createdAt+REPLAY_RETENTION_MS&&now>=tape.createdAt&&now<tape.expiresAt;
}
export function replayDescriptor(tape){
  return {id:tape.id,kind:tape.kind,v:tape.v,createdAt:tape.createdAt,expiresAt:tape.expiresAt,
    ids:[...tape.options.ids],venue:tape.options.venue??'unknown',through:tape.through??null,
    result:tape.kind==='command-replay'?verifiedResultSummary(tape):tape.result?{...tape.result}:null,highlights:tape.highlights.map(m=>({...m}))};
}
export function createReplayCursor(tape){
  // Pin the admitted timeline; legacy commands may also contain nested values.
  const changes=structuredClone(tape.changes);
  const modern=tape.schema===1&&tape.kind==='command-replay';
  let index=0,previous=-1,command={};
  return tick=>{
    if(!integer(tick,0,MAX_REPLAY_TICKS-1)||tick!==previous+1)throw Error('Replay cursor requires consecutive authority ticks');
    while(index<changes.length&&changes[index][0]===tick)command=changes[index++][1];
    if(index<changes.length&&changes[index][0]<tick)throw Error('Replay command was skipped');
    previous=tick;return modern?{...command}:structuredClone(command);
  };
}
export function verifyReplayStart(tape,match){
  if(match.version!==tape.v||match.tick!==0||tape.kind==='command-replay'&&replayState(match)!==tape.initial)throw Error('Replay opening state differs from the recording');
}
export function verifyReplayStep(tape,match,priorTick){
  if(match.version!==tape.v||match.tick!==priorTick+1)throw Error('Replay authority stopped advancing');
  if(tape.kind!=='command-replay'){
    if(match.phase!=='result'&&match.tick>=MAX_REPLAY_TICKS)throw Error('Legacy replay exceeded its safety bound');
    return match.phase==='result';
  }
  const finished=match.phase==='result';
  if(match.tick>tape.through||finished!== (match.tick===tape.through))throw Error('Replay finish differs from the recording');
  if(finished&&replayState(match)!==tape.terminal)throw Error('Replay terminal state differs from the recording');
  if(finished&&(!object(match.result)||signature(resultSummary(match.result,match.tick))!==signature(tape.result)))throw Error('Replay result summary differs from the reproduced authority');
  return finished;
}
// Reconstruct an observed highlight, verifying the full outcome without retaining extra frames.
export async function rebuildReplayClip({tape,match,mark,step,snapshot,active=()=>true,yieldWork=()=>new Promise(r=>setTimeout(r,0)),sliceTicks=60,now=Date.now}){
  validateReplayTape(tape,match.version);
  // Own the admitted tape and trim before yielding; caller edits cannot renew
  // retention or change the authority commands of an in-flight reconstruction.
  tape=structuredClone(tape);mark=structuredClone(mark);
  const checkRetention=()=>{if(!replayAvailable(tape,now()))throw Error('Replay retention has expired');};
  checkRetention();verifyReplayStart(tape,match);
  if(tape.kind!=='command-replay'||!tape.highlights.some(m=>signature(m)===signature(mark))||!validMark(mark,tape.through)||!integer(sliceTicks,1,120))throw Error('Unknown replay highlight');
  const cursor=createReplayCursor(tape),frames=[];let event=null,nextTick=0;
  const checkSequence=()=>{if(match.tick!==nextTick)throw Error('Replay authority sequence mismatch');};
  while(true){
    if(!active())return null;
    checkRetention();checkSequence();
    if(!active())return null;
    if(match.tick>=mark.start&&match.tick<=mark.end){
      const frame=snapshot(match);
      if(!active())return null;
      checkRetention();checkSequence();
      if(!active())return null;
      // Snapshot builders may reuse scratch storage or share nested pose state.
      // Retain the selected tick independently of later authority steps.
      const captured=structuredClone(frame);
      // A slow snapshot or clone must not authorize further private processing.
      if(!active())return null;
      checkRetention();checkSequence();
      if(!active())return null;
      if(!object(captured)||captured.tick!==nextTick)throw Error('Replay highlight frame differs from the recorded tick');
      frames.push(captured);
    }
    if(!active())return null;
    if(match.tick===mark.tick){
      event=mark.serial===0&&match.result?{t:match.tick,n:0,type:'finish',label:match.result.method}:
        match.events.find(e=>e.n===mark.serial&&e.t===mark.tick);
      if(!event||event.label!==mark.label)throw Error('Replay highlight event did not reproduce');
      event=clone(event);
    }
    // No frame or command crosses the original retention deadline, including
    // an expiration inside a snapshot callback or after a cooperative yield.
    checkRetention();checkSequence();
    if(!active())return null;
    // Recheck the terminal checkpoint after callbacks and yields, not only
    // immediately after the last command. No skipped tick can certify a clip.
    if(nextTick===tape.through){verifyReplayStep(tape,match,nextTick-1);break;}
    step(match,{0:cursor(nextTick)});verifyReplayStep(tape,match,nextTick);nextTick++;
    if(nextTick%sliceTicks===0)await yieldWork();
  }
  if(!event||!frames.length)throw Error('Replay highlight frames are missing');
  // The final authority comparison or clock callback may retire this review.
  checkRetention();
  if(!active())return null;
  return {event,frames};
}

// The caller records exactly once immediately before each admitted authority step.
export function createReplayRecorder(requested,match){
  const origin=captureReplayOrigin(requested,match),changes=[],admitted=[];let nextTick=0,previous='',failed=false,finalized=false,recording=false,bytes=0;
  return {changes,record(tick,command){
    if(failed||finalized)return false;
    // Serialization can invoke caller code; nested admission must fail closed.
    if(recording){failed=true;return false;}
    recording=true;
    try{
      if(tick!==nextTick||!integer(tick,0,MAX_REPLAY_TICKS-1)||!object(command))throw Error('Missing admitted replay tick');
      const packed=JSON.stringify(command);
      if(failed)return false;
      if(packed!==previous){
        const decoded=JSON.parse(packed);
        if(!validModernCommand(decoded))throw Error('Invalid replay command');
        bytes+=byteLength(packed)+20;if(bytes>MAX_REPLAY_BYTES)throw Error('Replay capture budget exceeded');
        // Budget and record the same serialized command, without rereading caller values.
        if(tick<=(changes.at(-1)?.[0]??-1))throw Error('Nonmonotonic replay capture');
        changes.push([tick,decoded]);admitted.push([tick,packed]);
      }
      previous=packed;nextTick++;return true;
    }catch{failed=true;return false;}finally{recording=false;}
  },finish(finalMatch,{id,marks=[],now=Date.now()}={}){
    if(failed||finalized||recording||finalMatch.phase!=='result')return null;
    // A terminal capture is consumed once, even if serialization fails.
    // Retrying with a new ID or clock would renew its private retention.
    finalized=true;
    if(nextTick!==finalMatch.tick||!finalMatch.result)return null;
    try{
      // The exposed recording remains mutable for the unranked fallback. Only
      // the privately admitted command bytes may certify a retained tape.
      const trusted=admitted.map(([tick,packed])=>[tick,JSON.parse(packed)]);
      // Pin authority before inspecting the exposed fallback timeline. Clone
      // its data so serialization hooks cannot conceal edits or rewrite the tape.
      const tape=makeReplayTape({id,origin,changes:trusted,match:finalMatch,now});
      if(JSON.stringify(structuredClone(changes))!==JSON.stringify(trusted))return null;
      return attachReplayHighlights(tape,marks);
    }catch{return null;}
  }};
}
