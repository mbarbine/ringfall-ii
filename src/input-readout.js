// Presentation-only; physical capture is not an authoritative move outcome.
export function inputOverflowCaption(rejection, now, duration=650) {
  if (!rejection || !Number.isFinite(rejection.at) || !Number.isFinite(now)) return "";
  const age=now-rejection.at;
  if (age<0 || age>=duration) return "";
  if (rejection.reason==="capture-full") return "Room input queue full · Try again";
  if (rejection.reason==="queue-full") return "Input queue full · Finish the current combination";
  return "";
}

export function recentInputSummary(receipts, now, duration=5000) {
  const counts={started:0,waiting:0,handedOff:0,stopped:0};
  for (const entry of receipts) {
    const age=now-entry.at;
    if (!Number.isFinite(age) || age<0 || age>=duration) continue;
    const status=entry.authority?.status??entry.status;
    switch(status) {
      case "started":counts.started++;break;
      case "captured":
      case "queued":counts.waiting++;break;
      case "dispatched":counts.handedOff++;break;
      case "rejected":
      case "canceled":
      case "expired":counts.stopped++;break;
    }
  }
  const summary=[
    [counts.started,"started"],[counts.waiting,"waiting"],
    [counts.handedOff,"sent, unconfirmed"],[counts.stopped,"stopped"],
  ].filter(([count])=>count).map(([count,label])=>count+" "+label).join(", ");
  return summary?" · Input (5s): "+summary:"";
}

export class PoseLatencySamples {
  #times=[];
  observe(capturedAt, submittedAt) {
    const delay=submittedAt-capturedAt;
    if(!Number.isFinite(capturedAt)||!Number.isFinite(delay)||delay<0)return;
    this.#times.push(delay);
    if(this.#times.length>60)this.#times.shift();
  }
  reset(){this.#times.length=0;}
  summary() {
    const count=this.#times.length;
    if(!count)return null;
    const last=Math.round(this.#times.at(-1));
    if(count<5)return {last,count,p95:null};
    const ordered=this.#times.slice().sort((a,b)=>a-b);
    return {last,count,p95:Math.ceil(ordered[Math.ceil(count*.95)-1])};
  }
}
