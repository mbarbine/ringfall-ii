// src/opening-frame.js
// A submitted WebGL draw may still be compiling or queued behind uploads.
// Poll a single GPU fence while the loading card is cancellable. Never use
// finish(), readPixels() or a blocking wait on the input thread.
export async function waitForOpeningFrame(gl,current,{diagnostics=false}={}){
  const started=performance.now();
  let polls=0;
  // Opt-in local evidence only: synchronous driver calls and asynchronous
  // scheduling delay are distinct. Preserve the default result and cadence.
  const timing=diagnostics?{contextCheckMaxMs:0,fenceSetupMs:0,flushMs:0,pollMaxMs:0,yieldMaxMs:0,cleanupMs:0,beforeFirstYieldMs:0,syncSegmentMaxMs:0}:null;
  let receipt,segmentAt=started,didYield=false;
  const closeSegment=at=>{
    if(!timing)return;
    timing.syncSegmentMaxMs=Math.max(timing.syncSegmentMaxMs,at-segmentAt);
    if(!didYield)timing.beforeFirstYieldMs=at-started;
  };
  const timed=(key,operation)=>{
    if(!timing)return operation();
    const at=performance.now();
    try{return operation();}
    finally{timing[key]=Math.max(timing[key],performance.now()-at);}
  };
  const lost=()=>timed('contextCheckMaxMs',()=>gl.isContextLost());
  const result=status=>{
    const at=performance.now();
    closeSegment(at);
    return receipt={status,elapsedMs:at-started,polls,...(timing??{})};
  };
  if(!gl.fenceSync)return result('unsupported');
  if(lost())return result('context-lost');
  const fence=timed('fenceSetupMs',()=>gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0));
  if(!fence)return result('fence-unavailable');
  try{
    timed('flushMs',()=>gl.flush());
    const deadline=performance.now()+12000;
    // Preserve the original bounded non-blocking wait and its fallback behavior.
    while(current() && !lost() && performance.now()<deadline){
      const yieldAt=timing?performance.now():0;
      if(timing){closeSegment(yieldAt);didYield=true;}
      await new Promise(resolve=>setTimeout(resolve,16));
      if(timing){
        segmentAt=performance.now();
        timing.yieldMaxMs=Math.max(timing.yieldMaxMs,segmentAt-yieldAt);
      }
      if(!current())return result('canceled');
      if(lost())return result('context-lost');
      const code=timed('pollMaxMs',()=>gl.clientWaitSync(fence,0,0));polls++;
      if(code===gl.TIMEOUT_EXPIRED)continue;
      if(code===gl.ALREADY_SIGNALED||code===gl.CONDITION_SATISFIED)
        return result(performance.now()>=deadline?'signaled-late':'signaled');
      if(code===gl.WAIT_FAILED)return result('wait-failed');
      return result('unknown-result');
    }
    return result(!current()?'canceled':lost()?'context-lost':'deadline');
  }finally{
    timed('cleanupMs',()=>gl.deleteSync(fence));
    // The original elapsedMs is measured before cleanup. Expose cleanup
    // separately rather than changing that existing measurement.
    if(timing&&receipt){
      closeSegment(performance.now());
      receipt.cleanupMs=timing.cleanupMs;
      receipt.syncSegmentMaxMs=timing.syncSegmentMaxMs;
      receipt.beforeFirstYieldMs=timing.beforeFirstYieldMs;
    }
  }
}

// Retain only the current local qualification card's pre-admission evidence.
// The caller rejects obsolete loading tokens before publishing a completion.
export function createOpeningPreparationEvidence(){
  let observation=null;
  return {
    reset(){observation=null;},
    record(token,drawMs,fence){
      observation={token,drawMs,fence:{...fence}};
    },
    report(token){
      if(!observation || observation.token!==token)return null;
      return {drawMs:observation.drawMs,fence:{...observation.fence}};
    }
  };
}

// On a severely overloaded display, input timers and taps can wait behind
// successive compositor submissions. Yield from the NEXT rAF, after the
// browser has presented the slow frame. Never enqueue a timer or a draw.
export function createSlowFrameYield(){
  let pending=null,until=0;
  return {
    submitted(card,elapsedSeconds){
      pending=elapsedSeconds>.25?card:null;
      until=0;
    },
    defer(card,now){
      if(!pending)return false;
      if(pending===card){
        if(!until)until=now+45;
        if(now<until)return true;
      }
      pending=null;
      return false;
    }
  };
}
