// edge/optional-ai.js
export const optionalAiDeadlineMs = 2500;
const pending = new WeakSet();

// A slow optional note must not hold a service request or start more inference
// while its first call is still running. The deadline bounds waiting; it does
// not claim to cancel provider computation. Late results have no write access.
export async function optionalAiRun(ai, model, input, deadlineMs = optionalAiDeadlineMs) {
  if (!ai || typeof ai.run !== "function" || pending.has(ai)) return null;
  pending.add(ai);
  const job = Promise.resolve().then(() => ai.run(model, input)).catch(() => null)
    .finally(() => pending.delete(ai));
  let timer;
  try {
    return await Promise.race([job, new Promise(resolve => {
      timer = setTimeout(() => resolve(null), deadlineMs);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
