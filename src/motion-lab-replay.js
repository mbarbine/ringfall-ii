// src/motion-lab-replay.js
// Reconstruct a retained bout with its own authority before exposing a small
// review window. The source tape and its original deadline are never rewritten.
import {createMotionObserver} from './motion-observer.js';
import {createMatch,step,currentRules} from './simulation.js';
import {createLocalReplayPlayback} from './local-replays.js';
import {validateReplayTape,replayAvailable,verifyReplayStep} from './replay-tape.js';

export const MOTION_REPLAY_WINDOW_TICKS=360;
export const MOTION_REPLAY_PREROLL_TICKS=60;
export const MOTION_REPLAY_WINDOW_BYTES=16*1024*1024;
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id);

export async function loadMotionLabReplay(library,id,options={}){
  if(!validId(id))throw Error('Invalid recorded bout identifier.');
  const tape=await library.get(id);
  if(!tape)throw Error('This recorded bout is unavailable or expired. Open it in the browser where you finished the match.');
  if(tape.id!==id)throw Error('The recorded bout identity did not match.');
  return createMotionLabReplay(tape,options);
}

export function createMotionLabReplay(tape,{now=Date.now}={}){
  validateReplayTape(tape,currentRules);
  if(tape.schema!==1||tape.kind!=='command-replay')
    throw Error('Motion Lab requires a completed, verified command replay.');
  if(tape.v!==39||tape.options.mode!=='singles'||tape.options.ids.length!==2)
    throw Error('Motion Lab bout review currently supports two-fighter rules-39 singles replays.');
  let source=structuredClone(tape),closed=false,observedAt=0,generation=0,prepared=null;
  const clearPrepared=()=>{
    if(prepared){prepared.frames.length=0;prepared.exchanges.length=0;prepared.events.length=0;prepared.highlights.length=0;}
    prepared=null;
  };
  const close=()=>{closed=true;source=null;clearPrepared();generation++;};
  function check(){
    if(closed)throw Error('Recorded bout review is closed or expired.');
    const at=now();
    if(!Number.isSafeInteger(at)||at<0){close();throw Error('Invalid replay clock.');}
    observedAt=Math.max(observedAt,at);
    if(!replayAvailable(source,observedAt)){close();throw Error('Replay retention has expired.');}
    return observedAt;
  }
  check();
  const details=()=>{
    check();
    return structuredClone({id:source.id,rules:source.v,options:source.options,
      through:source.through,createdAt:source.createdAt,expiresAt:source.expiresAt,
      result:source.result,highlights:source.highlights});
  };

  async function prepare(startTick=0,{active=()=>true,yieldWork=()=>new Promise(resolve=>setTimeout(resolve,0)),
    onProgress=()=>{}}={}){
    check();
    if(!integer(startTick,0,source.through))throw Error('Invalid Motion Lab review window.');
    const token=++generation,admitted=source;
    clearPrepared();
    const end=Math.min(admitted.through,startTick+MOTION_REPLAY_WINDOW_TICKS);
    const preRollStart=Math.max(0,startTick-MOTION_REPLAY_PREROLL_TICKS);
    const match=createMatch(structuredClone(admitted.options));
    const observer=createMotionObserver(match,{start:startTick,end});
    const playback=createLocalReplayPlayback(admitted,match,{now:check});
    let frames=[],bytes=0,lastSerial=0;
    const events=[],verifiedHighlights=[];
    const live=()=>!closed&&generation===token&&active();
    try{
      for(;;){
        if(!live())return null;
        check();
        const fresh=match.events.filter(event=>event.n>lastSerial);
        lastSerial=match.serial;
        if(match.tick>=startTick&&match.tick<=end)events.push(...structuredClone(fresh));
        for(const mark of admitted.highlights){
          if(mark.tick!==match.tick)continue;
          const event=mark.serial===0&&match.result?{n:0,t:match.tick,label:match.result.method}:
            fresh.find(row=>row.n===mark.serial&&row.t===mark.tick);
          if(!event||event.label!==mark.label)throw Error('A recorded highlight did not reproduce.');
          verifiedHighlights.push({...mark});
        }
        if(match.tick>=preRollStart&&match.tick<=end){
          const snapshot=structuredClone(match);
          bytes+=new TextEncoder().encode(JSON.stringify(snapshot)).byteLength;
          if(bytes>MOTION_REPLAY_WINDOW_BYTES)throw Error('This review window exceeds the local memory budget.');
          frames.push(snapshot);
        }
        if(match.tick===admitted.through){
          verifyReplayStep(admitted,match,match.tick-1);
          break;
        }
        const before=match.tick;
        step(match,{0:playback.command(before)});
        playback.advanced(match,before);
        observer.observe(match);
        if(match.tick%120===0){
          onProgress({tick:match.tick,through:admitted.through});
          await yieldWork();
          check();
        }
      }
      check();
      if(!live())return null;
      if(verifiedHighlights.length!==admitted.highlights.length)
        throw Error('The recorded highlight history is incomplete.');
      const data={frames,events,highlights:verifiedHighlights,exchanges:observer.rows()};
      frames=[];
      prepared=data;
      const current=()=>{
        check();
        if(generation!==token||prepared!==data)throw Error('The review window has changed.');
      };
      return Object.freeze({
        start:startTick,end,preRollStart,bytes,
        frame(tick){
          current();
          if(!integer(tick,preRollStart,end))throw Error('Frame is outside the verified review window.');
          return structuredClone(data.frames[tick-preRollStart]);
        },
        exchanges(){current();return structuredClone(data.exchanges);},
        events(){current();return structuredClone(data.events);},
        highlights(){current();return structuredClone(data.highlights);},
        check:current,
      });
    }finally{
      frames.length=0;
    }
  }
  return Object.freeze({details,prepare,check,close});
}
