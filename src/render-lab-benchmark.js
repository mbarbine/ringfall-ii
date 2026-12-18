// Renderer lab only: scheduling policy kept independent of Three, DOM and WebGPU.
export function summarizeFrames(samples) {
  if (!samples.length || samples.some(n => !Number.isFinite(n) || n < 0)) {
    throw new TypeError("Expected nonnegative timing samples");
  }
  const sorted = [...samples].sort((a,b) => a-b);
  const rank = p => sorted[Math.ceil(p * sorted.length)-1];
  return {count:sorted.length, p50:rank(.5), p95:rank(.95), max:sorted.at(-1)};
}

export async function runRenderSample({
  render, nextFrame, now, warmup = 30, count = 120, interrupted = () => false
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
  return {frameIntervalMs:summarizeFrames(frameIntervals), renderCpuMs:summarizeFrames(renderCpu)};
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
