// src/opening-frame.js
// A submitted WebGL draw may still be compiling or queued behind uploads.
// Poll a single GPU fence while the loading card is cancellable. Never use
// finish(), readPixels() or a blocking wait on the input thread.
export async function waitForOpeningFrame(gl,current){
  const started=performance.now();
  let polls=0;
  const result=status=>({status,elapsedMs:performance.now()-started,polls});
  if(!gl.fenceSync)return result('unsupported');
  if(gl.isContextLost())return result('context-lost');
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!fence)return result('fence-unavailable');
  try{
    gl.flush();
    const deadline=performance.now()+12000;
    // Preserve the original bounded non-blocking wait and its fallback behavior.
    while(current() && !gl.isContextLost() && performance.now()<deadline){
      await new Promise(resolve=>setTimeout(resolve,16));
      if(!current())return result('canceled');
      if(gl.isContextLost())return result('context-lost');
      const code=gl.clientWaitSync(fence,0,0);polls++;
      if(code===gl.TIMEOUT_EXPIRED)continue;
      if(code===gl.ALREADY_SIGNALED||code===gl.CONDITION_SATISFIED)
        return result(performance.now()>=deadline?'signaled-late':'signaled');
      if(code===gl.WAIT_FAILED)return result('wait-failed');
      return result('unknown-result');
    }
    return result(!current()?'canceled':gl.isContextLost()?'context-lost':'deadline');
  }finally{
    gl.deleteSync(fence);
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
