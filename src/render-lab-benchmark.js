// Renderer lab only: scheduling policy kept independent of Three, DOM and WebGPU.
export function summarizeFrames(samples) {
  if (!samples.length || samples.some(n => !Number.isFinite(n) || n < 0)) {
    throw new TypeError("Expected nonnegative timing samples");
  }
  const sorted = [...samples].sort((a,b) => a-b);
  const rank = p => sorted[Math.ceil(p * sorted.length)-1];
  return {count:sorted.length, p50:rank(.5), p95:rank(.95), max:sorted.at(-1)};
}

export const renderLabProfiles=Object.freeze({
  handheld:Object.freeze([640,360]),
  standard:Object.freeze([960,540]),
  desktop:Object.freeze([1920,1080]),
});
export function frameBudget(samples,targetHz) {
  summarizeFrames(samples); // Validate real nonnegative frame intervals.
  if(![30,60,120].includes(targetHz))throw new RangeError("Unsupported frame target");
  const budgetMs=1000/targetHz;
  const late=samples.filter(value=>value>budgetMs*1.08).length;
  return {targetHz,budgetMs,late,total:samples.length,tolerancePercent:8};
}
export function compareRenderResults(a,b) {
  if(a?.status!=="measured" || b?.status!=="measured")return {status:"incomplete"};
  if(a.triangles!==b.triangles || a.drawCalls!==b.drawCalls ||
     !a.frameIntervalMs?.count || a.frameIntervalMs.count!==b.frameIntervalMs?.count)
    return {status:"different-workload"};
  if(![a.frameIntervalMs.p95,b.frameIntervalMs.p95,a.renderCpuMs?.p95,b.renderCpuMs?.p95].every(Number.isFinite))
    return {status:"incomplete"};
  return {status:"matched-submission",
    webGpuMinusWebGlFrameP95Ms:b.frameIntervalMs.p95-a.frameIntervalMs.p95,
    webGpuMinusWebGlCpuP95Ms:b.renderCpuMs.p95-a.renderCpuMs.p95};
}

export async function runRenderSample({
  render, nextFrame, now, warmup = 30, count = 120, targetHz, interrupted = () => false
}) {
  if (!Number.isInteger(warmup) || warmup < 1 || !Number.isInteger(count) || count < 1) {
    throw new RangeError("Expected positive benchmark sample counts");
  }
  const frameIntervals = [], renderCpu = [];
  let previous;
  for (let i = 0; i < warmup + count; i++) {
    if (interrupted()) throw new Error("Benchmark cancelled or tab hidden");
    const timestamp = await nextFrame();
    if (interrupted()) throw new Error("Benchmark cancelled or tab hidden");
    const start = now();
    render(i);
    const end = now();
    if (i >= warmup) {
      frameIntervals.push(timestamp - previous);
      renderCpu.push(end - start);
    }
    previous = timestamp;
  }
  return {frameIntervalMs:summarizeFrames(frameIntervals),renderCpuMs:summarizeFrames(renderCpu),
    ...(targetHz===undefined?{}:{frameBudget:frameBudget(frameIntervals,targetHz)})};
}

export async function qualifyWebGPU({supported, create, initialize, native, dispose}) {
  if (!supported) return {status:"unavailable", reason:"WebGPU is not exposed in this context"};
  let renderer;
  try {
    renderer = await create();
    await initialize(renderer);
    if (!native(renderer)) throw new Error("Three selected a fallback backend, not native WebGPU");
    return {status:"ready", renderer};
  } catch (error) {
    try { if (renderer) dispose(renderer); } catch { /* keep the original failure */ }
    return {status:"unavailable", reason:String(error?.message ?? error)};
  }
}
