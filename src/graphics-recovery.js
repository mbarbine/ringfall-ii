// Graphics-only recovery. Keep the failed canvas (including the browser's
// automatic restore handler) until a new surface has drawn a fenced pose.
import {ArenaRuntime,disposeArena} from "./arena-runtime.js";
import {waitForOpeningFrame} from "./opening-frame.js";

export function emptySurface(canvas){
  const fresh=canvas.cloneNode(false);
  // Old Cinema buffers may be very large. Let the next arena choose a size.
  fresh.removeAttribute("width");
  fresh.removeAttribute("height");
  return fresh;
}

export function retireSurface(arena){
  if(!arena||arena.disposed)return;
  try{disposeArena(arena);}
  catch(error){console.warn("Could not finish retiring arena resources",error);}
  // Only called after detaching the game's loss listeners, or for a
  // private surface which never acquired them.
  try{
    if(!arena.renderer.getContext().isContextLost())arena.renderer.forceContextLoss();
  }catch(error){console.warn("Could not release old graphics context",error);}
}

export function submittedPose(arena,held){
  const {presented,visible:v}=arena.cinemaEvidence;
  return presented&&v.current&&v.tick===held.tick&&v.poseTick===held.tick&&
    v.rules===held.version&&v.renderFrame>v.renderBefore&&arena.quality==="performance";
}

export async function prepareRecovery({canvas,current,read,configure,commit,
  make=surface=>new ArenaRuntime(surface),release=retireSurface,wait=waitForOpeningFrame}){
  if(!current())return "canceled";
  const {version,options}=read();
  const surface=emptySurface(canvas);
  // Size it like the game without taking its ID or exposing two live
  // arenas to assistive technology. A detached canvas has no CSS viewport.
  const css=surface.style.cssText;
  surface.removeAttribute("id");
  surface.setAttribute("aria-hidden","true");
  surface.style.cssText="position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;width:"+
    canvas.clientWidth+"px;height:"+canvas.clientHeight+"px";
  canvas.after(surface);
  let runtime,owned=false;
  try{
    runtime=make(surface);
    const next=await runtime.get(version,"performance");
    if(!current())return "canceled";
    configure(next);
    await next.setCard(options.ids,options.venue,options.designs);
    if(!current())return "canceled";
    const gl=next.renderer.getContext();
    if(gl.isContextLost())return "context-lost";
    const held=structuredClone(read());
    next.draw(held,0);
    if(!submittedPose(next,held))return "no-submission";
    const fence=await wait(gl,current);
    if(!current())return "canceled";
    if(fence.status!=="signaled"||gl.isContextLost())return "unconfirmed";
    // No await between the final ownership check and synchronous handoff.
    surface.style.cssText=css;
    surface.removeAttribute("aria-hidden");
    commit(surface,runtime,next,held.tick);
    owned=true;
    return "ready";
  }finally{
    if(!owned){
      surface.remove();
      release(runtime?.arena);
    }
  }
}

// Match only the renderer constructor. An asset error or draw failure must
// not start a second match, and a detached button cannot retry a later card.
export function startupRetry(error,current,resume){
  if(!/^(?:THREE\.WebGLRenderer:\s*)?Error creating WebGL context(?: with your selected attributes)?\.$/.test(error?.message)||
    !current())return null;
  let used=false;
  return ()=>{
    if(used||!current())return;
    used=true;
    return resume();
  };
}
