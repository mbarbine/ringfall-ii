// src/opening-frame.js
// A submitted WebGL draw may still be compiling or queued behind uploads.
// Poll a single GPU fence while the loading card is cancellable. Never use
// finish(), readPixels() or a blocking wait on the input thread.
export async function waitForOpeningFrame(gl,current){
  if(!gl.fenceSync || gl.isContextLost())return;
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!fence)return;
  try{
    gl.flush();
    const deadline=performance.now()+12000;
    while(current() && !gl.isContextLost() && performance.now()<deadline){
      // Yield to the browser before polling, including on the first attempt.
      await new Promise(resolve=>setTimeout(resolve,16));
      if(!current() || gl.isContextLost())return;
      if(gl.clientWaitSync(fence,0,0)!==gl.TIMEOUT_EXPIRED)return;
    }
  }finally{
    gl.deleteSync(fence);
  }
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
