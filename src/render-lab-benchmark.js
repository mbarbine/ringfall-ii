// Renderer lab only: scheduling policy kept independent of Three, DOM and WebGPU.
const validClock=n=>Number.isFinite(n)&&n>=0;
function validateSamples(samples) {
  if (!Array.isArray(samples) || !samples.length) throw new TypeError("Expected nonnegative timing samples");
  for (let i=0;i<samples.length;i++) {
    if (!Object.hasOwn(samples,i) || !validClock(samples[i])) throw new TypeError("Expected nonnegative timing samples");
  }
}
export function summarizeFrames(samples) {
  validateSamples(samples);
  const sorted = [...samples].sort((a,b) => a-b);
  const rank = p => sorted[Math.ceil(p * sorted.length)-1];
  return {count:sorted.length, p50:rank(.5), p95:rank(.95), max:sorted.at(-1)};
}

export const renderLabProfiles=Object.freeze({
  handheld:Object.freeze([640,360]),
  standard:Object.freeze([960,540]),
  hd:Object.freeze([1280,720]),
  desktop:Object.freeze([1920,1080]),
});
function validateFrameTarget(targetHz) {
  if(![30,60,120].includes(targetHz))throw new RangeError("Unsupported frame target");
}
export function frameBudget(samples,targetHz) {
  validateSamples(samples); // Deadline counts do not require a percentile sort.
  validateFrameTarget(targetHz);
  const budgetMs=1000/targetHz;
  const late=samples.filter(value=>value>budgetMs*1.08).length;
  return {targetHz,budgetMs,late,total:samples.length,tolerancePercent:8};
}
// Equal geometry and timing windows are evidence only when both are measured.
const positiveCount=n=>Number.isSafeInteger(n)&&n>0;
const validTiming=value=>positiveCount(value?.count)&&Number.isFinite(value.p95)&&value.p95>=0;
export function compareRenderResults(a,b) {
  const measured=value=>value?.status==="measured"&&positiveCount(value.triangles)&&positiveCount(value.drawCalls)&&
    validTiming(value.frameIntervalMs)&&validTiming(value.renderCpuMs);
  if(!measured(a)||!measured(b))return {status:"incomplete"};
  if(a.workload||b.workload){
    const valid=result=>{
      const frames=result.workload?.submissions,terminal=result.workload?.terminal;
      return Array.isArray(frames)&&frames.length===120&&frames.length===result.frameIntervalMs.count&&
        typeof terminal==="string"&&terminal.length>0&&
        Array.from(frames).every((f,i)=>Array.isArray(f)&&f.length===3&&f[0]===30+i&&positiveCount(f[1])&&positiveCount(f[2]))&&
        frames.at(-1)[1]===result.drawCalls&&frames.at(-1)[2]===result.triangles;
    };
    if(!valid(a)||!valid(b))return {status:"incomplete"};
    if(a.workload.terminal!==b.workload.terminal||
      a.workload.submissions.some((row,i)=>row.some((n,j)=>n!==b.workload.submissions[i][j])))
      return {status:"different-workload"};
  }
  if(a.triangles!==b.triangles || a.drawCalls!==b.drawCalls ||
     a.frameIntervalMs.count!==b.frameIntervalMs.count ||
     a.renderCpuMs.count!==a.frameIntervalMs.count || b.renderCpuMs.count!==b.frameIntervalMs.count)
    return {status:"different-workload"};
  return {status:"matched-submission",
    webGpuMinusWebGlFrameP95Ms:b.frameIntervalMs.p95-a.frameIntervalMs.p95,
    webGpuMinusWebGlCpuP95Ms:b.renderCpuMs.p95-a.renderCpuMs.p95};
}

// An animation frame may never arrive after the document becomes hidden.
// Settle the wait on abort and retire only this sample's outstanding request.
export function waitForFrame(nextFrame,signal,cancelFrame) {
  if(!signal)return nextFrame();
  return new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(callback,value)=>{
      if(settled)return;
      settled=true;
      signal.removeEventListener('abort',abort);
      callback(value);
    };
    const abort=()=>{
      if(settled)return;
      finish(reject,new Error("Benchmark cancelled or tab hidden"));
      try{cancelFrame?.();}catch{/* Preserve cancellation. */}
    };
    if(signal.aborted){finish(reject,new Error("Benchmark cancelled or tab hidden"));return;}
    signal.addEventListener('abort',abort,{once:true});
    try{Promise.resolve(nextFrame()).then(value=>finish(resolve,value),error=>finish(reject,error));}
    catch(error){finish(reject,error);}
  });
}

export async function runRenderSample({
  render, nextFrame, now, warmup = 30, count = 120, targetHz, interrupted = () => false, signal, cancelFrame
}) {
  if (!Number.isSafeInteger(warmup) || warmup < 1 || !Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(warmup + count)) {
    throw new RangeError("Expected positive benchmark sample counts");
  }
  if(targetHz!==undefined)validateFrameTarget(targetHz);
  const frameIntervals = [], renderCpu = [];
  let previous, previousEnd;
  for (let i = 0; i < warmup + count; i++) {
    if (signal?.aborted || interrupted()) throw new Error("Benchmark cancelled or tab hidden");
    const timestamp = await waitForFrame(nextFrame,signal,cancelFrame);
    if (signal?.aborted || interrupted()) throw new Error("Benchmark cancelled or tab hidden");
    if (!validClock(timestamp) || (previous!==undefined && timestamp<previous)) throw new Error("Invalid frame clock");
    const start = now();
    if (!validClock(start) || (previousEnd!==undefined && start<previousEnd)) throw new Error("Invalid CPU clock");
    render(i);
    const end = now();
    if (signal?.aborted || interrupted()) throw new Error("Benchmark cancelled or tab hidden");
    if (!validClock(end) || end<start) throw new Error("Invalid CPU clock");
    previousEnd=end;
    if (i >= warmup) {
      frameIntervals.push(timestamp - previous);
      renderCpu.push(end - start);
    }
    previous = timestamp;
  }
  return {frameIntervalMs:summarizeFrames(frameIntervals),renderCpuMs:summarizeFrames(renderCpu),
    ...(targetHz===undefined?{}:{frameBudget:frameBudget(frameIntervals,targetHz)})};
}

export async function qualifyWebGPU({supported, create, initialize, native, dispose, signal}) {
  const cancelled=()=>({status:"cancelled",reason:"Benchmark cancelled or tab hidden"});
  if(signal?.aborted)return cancelled();
  if (!supported) return {status:"unavailable", reason:"WebGPU is not exposed in this context"};
  let renderer;
  // Keep ownership until the outstanding operation settles; never dispose during init.
  const check=()=>{if(signal?.aborted)throw new Error("Benchmark cancelled or tab hidden");};
  try {
    renderer = await create();
    check();
    await initialize(renderer);
    check();
    if (!native(renderer)) throw new Error("Three selected a fallback backend, not native WebGPU");
    return {status:"ready", renderer};
  } catch (error) {
    try { if (renderer) dispose(renderer); } catch { /* keep the original failure */ }
    return signal?.aborted?cancelled():{status:"unavailable", reason:String(error?.message ?? error)};
  }
}
