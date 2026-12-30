// Give socket deliveries and timers an event-loop turn between fixed amounts
// of offline simulation. Microtasks alone starve other requests in workerd.
// Only one timer may be pending. No intermediate result escapes this job.
const nextTurn=()=>new Promise(resolve=>setTimeout(resolve,0));

export async function runScheduled(rounds,pause=nextTurn){
  let step=rounds.next();
  while(!step.done){
    // Let a host failure propagate to FightLab's retry path. It is not a
    // rejected bout or evidence in favour of the opposing policy.
    await pause(step.value);
    step=rounds.next();
  }
  return step.value;
}
