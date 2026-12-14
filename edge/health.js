// edge/health.js
import { rotation } from "../src/card-lab.js";

export const freshnessGrace=5*60*1000;

// A syntactically correct old card is not evidence that scheduled work is alive.
export function labHealth(latest,record={},now=Date.now(),nextAttemptAt=null) {
  const at=latest?.at;
  const valid=Number.isSafeInteger(at) && at>=0 && at<=now+60000;
  const fresh=valid && now-at<=rotation+freshnessGrace;
  return {status:record.retiredAt?"retired":!latest?"warming":!fresh?"stale":
    record.failures?"degraded":"ready",lastAttemptAt:record.lastAttemptAt??null,
    lastSuccessAt:record.lastSuccessAt??(valid?at:null),nextAttemptAt,
    failures:record.failures??0,computeMs:record.computeMs??null,
    ageMs:valid?Math.max(0,now-at):null};
}

export function showHealth(state,now,nextAttemptAt) {
  const onAir=[state.current,state.next].some(b=>b && b.start<=now && b.end>now);
  return {status:state.retiredAt?"retired":onAir?(state.failures?"degraded":"ready"):
    state.updatedAt?"stale":"warming",lastAttemptAt:state.updatedAt??null,
    lastSuccessAt:state.lastSuccessAt??null,nextAttemptAt,
    failures:state.failures??0,computeMs:state.computeMs??null};
}
