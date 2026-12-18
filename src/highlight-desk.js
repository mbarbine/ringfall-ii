// Exhibition-only edit desk. Cut the broadcast from events already observed;
// do not replay instructions, predict outcomes or modify the underlying tape.
const CUES = Object.freeze({
  signature:[86,"Signature",96], throw:[70,"Throw",90], "chain-slam":[62,"Chain",90],
  "dive-hit":[78,"Flight",102], "corner-hit":[74,"Corner",92], "pad-crash":[82,"Collision",96],
  break:[76,"Break",82], "gear-break":[69,"Break",82], rope:[42,"Ropes",64],
  reversal:[72,"Counter",74], parry:[63,"Counter",65], feint:[34,"Setup",54],
  "near-fall":[85,"Near fall",116], escape:[67,"Escape",88], cover:[47,"Cover",96],
  submission:[84,"Submission",102], combo:[58,"Combo",80], clutch:[82,"Clutch",90],
  "fan-in":[31,"Ringside",64], "fan-out":[64,"Ringside",74],
  "fan-ko":[81,"Ringside",88], "fan-aid":[51,"Ringside",68],
});
const FINISH = [110,"Finish",120];
const COUNTER = [74,"Counter",78];
const CLUTCH = [87,"Clutch",94];
const MAX_ROWS = 18;
const DEFAULT_TAIL = 54;
const HIGH_ANGLE = new Set(["throw","dive-hit","corner-hit","pad-crash","break","near-fall","submission"]);
const validSlot = n => Number.isInteger(n) && n >= 0 && n < 4;
function replaySubject(event) {
  const slot = event.attacker ?? event.slot, target = event.defender ?? event.target;
  if (!validSlot(slot) || !validSlot(target) || slot === target) return null;
  return Object.freeze({slot,target,type:event.type,
    ...(Number.isFinite(event.axis)?{axis:event.axis}:{}),
    ...(event.zone==="head"?{zone:"head"}:{})});
}

const CUT_SPACING = 84; // 1.4 seconds at the game's 60 Hz simulation clock.

const priority = (a,b) => b.score-a.score || b.tick-a.tick || b.serial-a.serial;
const chronological = (a,b) => a.tick-b.tick || a.serial-b.serial;

export class HighlightDesk {
  rows = Object.freeze([]);
  revision = 0;

  observe(tick, events, result) {
    if (!Number.isSafeInteger(tick) || tick < 0 || (events.length===0 && !result?.method)) return;
    let next = [...this.rows];
    const candidates = result?.method ? [...events, { t:tick, n:0, type:"finish", label:result.method }] : events;
    for (const event of candidates) {
      if (!event || typeof event.label !== "string" || !event.label.trim()) continue;
      const at = event.t ?? tick;
      if (!Number.isSafeInteger(at) || at < 0 || at > tick) continue;
      const cue = event.type === "finish" ? FINISH : event.pressure === 3 ? CLUTCH :
        event.riposte ? COUNTER : Object.hasOwn(CUES,event.type) ? CUES[event.type] : null;
      if (!cue) continue;
      const [base,kind,lead] = cue;
      const loss = Number.isFinite(event.loss) ? Math.min(24,Math.max(0,event.loss)) : 0;
      const score = base + (event.outcome === "hit" ? loss*.35 : 0);
      const nearby = next.filter(row=>Math.abs(row.tick-at)<CUT_SPACING);
      const subject = replaySubject(event) ?? (event.type==="finish" ?
        nearby.findLast(row=>row.subject)?.subject ?? null : null);
      const mark = Object.freeze({tick:at,start:Math.max(0,at-lead),kind,label:event.label,
        serial:Number.isSafeInteger(event.n)?event.n:0,score,subject});
      // Never evict a stronger beat because a nearby setup happened later.
      // For equal ranks, keep the existing beat so the UI does not churn.
      if (nearby.some(row=>row.score>=score)) continue;
      next = next.filter(row=>!nearby.includes(row));
      next.push(mark);
      next = next.sort(priority).slice(0,MAX_ROWS);
    }
    next.sort(chronological);
    if (next.length===this.rows.length && next.every((row,i)=>row===this.rows[i])) return;
    this.rows = Object.freeze(next);
    this.revision++;
  }
}

/** An explicit highlight can never play beyond what the viewer has seen. */
export function makeHighlightClip(mark, recordedThrough) {
  if (!mark || !Number.isSafeInteger(recordedThrough) ||
      !Number.isSafeInteger(mark.tick) || !Number.isSafeInteger(mark.start) ||
      mark.start < 0 || mark.start > mark.tick || mark.tick > recordedThrough) return null;
  const end = Math.min(recordedThrough,mark.tick+DEFAULT_TAIL);
  if (end<=mark.start) return null;
  return Object.freeze({...mark,end});
}

/** No simulation controls here: a replay-only timing multiplier and camera hint. */
export function highlightFrame(clip,tick,cinematic) {
  if (!clip) return null;
  const delta = tick-clip.tick;
  const phase = tick>=clip.end?"end":delta < -12?"setup":delta<=18?"contact":"aftermath";
  const close = cinematic && phase!=="setup" && !!clip.subject;
  // Match the established film-room angles. High is useful for full-body
  // throws; side keeps exchanges legible. No cut across the action axis.
  const reviewAngle = close ? (HIGH_ANGLE.has(clip.subject.type)?3:1) : null;
  // Ease back to normal speed; no hit-stop or artificial state changes.
  const proximity = cinematic ? Math.max(0,1-Math.abs(delta)/18) : 0;
  const rate = 1-.46*proximity*proximity*(3-2*proximity);
  return {phase,rate,shot:reviewAngle==null?null:{...clip.subject,t:clip.tick,reviewAngle}};
}
