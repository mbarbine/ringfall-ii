// src/optional-feedback.js
// A failed optional output must not interrupt the fixed-step match. Disable
// only that output for the current card and report its first failure.
export function createOptionalFeedback(report = () => {}) {
  const failures = new Map();
  return {
    run(channel, operation) {
      if (failures.has(channel)) return false;
      try {
        operation();
        return true;
      } catch (error) {
        let message = 'Unprintable feedback error';
        try { message = String(error?.message ?? error); } catch { /* Preserve isolation even when formatting fails. */ }
        failures.set(channel, message);
        try { report(channel, error); } catch { /* Diagnostics are optional too. */ }
        return false;
      }
    },
    summary() { return Object.fromEntries(failures); },
    reset() { failures.clear(); },
  };
}
