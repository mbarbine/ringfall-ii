// Exhibition-only edit desk. Cut the broadcast from events already observed;
// do not replay instructions, predict outcomes or modify the underlying tape.
const CUES = Object.freeze({
  signature:[86,"Signature",96], throw:[70,"Throw",90], "chain-slam":[62,"Chain",90],
  "ledge-check":[74,"Flight",92], "ledge-counter":[77,"Counter",92],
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
// [anticipation ticks, hold ticks, release ticks, minimum rate, angle, cut lead]
// Throw landings need room for the whole arc; counters favor a side view.
// A count uses the arena's referee/pin framing rather than forcing a cut.
const IMPACT = Object.freeze({
  throw: [26,5,31,.44,3,13],
  aerial: [30,5,34,.46,3,15],
  counter: [12,2,16,.64,1,7],
  count: [9,4,15,.74,null,0],
  strike: [16,3,22,.55,1,9],
  wide: [0,0,0,1,null,0],
});
const THROW = new Set(["throw","chain-slam","corner-hit","pad-crash","break","gear-break"]);
const COUNTER_BEAT = new Set(["parry","reversal","escape"]);
const COUNT = new Set(["near-fall","submission","cover"]);
const ESTABLISH = new Set(["rope","feint","fan-in","fan-aid"]);
const ease = x => {
  x=Math.max(0,Math.min(1,x));
  return x*x*(3-2*x);
};
function cameraProfile(clip) {
  const type=clip.subject?.type;
  if (COUNT.has(type) || ["Near fall","Cover","Submission"].includes(clip.kind))return IMPACT.count;
  if (type==="dive-hit" || clip.kind==="Flight")return IMPACT.aerial;
  if (THROW.has(type) || ["Throw","Chain","Collision","Corner","Break"].includes(clip.kind))return IMPACT.throw;
  if (COUNTER_BEAT.has(type) || clip.kind==="Counter")return IMPACT.counter;
  if (ESTABLISH.has(type) || ["Setup","Ropes"].includes(clip.kind))return IMPACT.wide;
  return IMPACT.strike;
}
// Anticipation deepens late: hold full speed through the setup, then
// plunge into the beat. The release keeps the smoothstep, so a clip
// breathes out slowly after contact instead of snapping back to speed.
const anticipate = x => {
  x=Math.max(0,Math.min(1,x));
  return x*x*x;
};
function impactRate(delta,profile) {
  const [lead,hold,tail,min]=profile;
  if(min===1)return 1;
  const power=delta<0 ? anticipate(1+delta/lead) :
    delta<=hold ? 1 : 1-ease((delta-hold)/tail);
  return 1-(1-min)*power;
}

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
      // Include the last transfer and dive within the shareable two-second lead.
      const start=Math.max(0,at-(event.type==="dive-hit" && event.transfers>0?120:lead));
      const loss = Number.isFinite(event.loss) ? Math.min(24,Math.max(0,event.loss)) : 0;
      const score = base + (event.outcome === "hit" ? loss*.35 : 0);
      const nearby = next.filter(row=>Math.abs(row.tick-at)<CUT_SPACING);
      const subject = replaySubject(event) ?? (event.type==="finish" ?
        nearby.findLast(row=>row.subject)?.subject ?? null : null);
      const mark = Object.freeze({tick:at,start,kind,label:event.label,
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

// A persisted or staged trim must have a real, ordered recorded interval.
export function validPlaybackTrim(clip) {
  if(!clip)return false;
  const {start,tick,end}=clip;
  return Number.isSafeInteger(start) && Number.isSafeInteger(tick) && Number.isSafeInteger(end) &&
    start>=0 && start<=tick && tick<=end && start<end;
}

/** No simulation controls here: a replay-only timing multiplier and camera hint. */
export function highlightFrame(clip,tick,cinematic) {
  // Keep the exact terminal frame, but never direct a frame outside the trim.
  if (!validPlaybackTrim(clip) || !Number.isFinite(tick) || tick<clip.start || tick>clip.end) return null;
  const delta = tick-clip.tick, profile=cameraProfile(clip);
  const [,hold,,min,angle,cutLead]=profile;
  const phase = tick>=clip.end?"end":delta < -cutLead?"setup":delta<=Math.max(hold,12)?"contact":"aftermath";
  // Keep one contact angle through the release/hold; never switch sides.
  const reviewAngle = cinematic && phase!=="setup" && clip.subject ? angle : null;
  const rate = cinematic && phase!=="end" && min<1 ? impactRate(delta,profile) : 1;
  return {phase,rate,shot:reviewAngle==null?null:{...clip.subject,t:clip.tick,reviewAngle}};
}

/** Real elapsed time (in nominal frame units) owed for one recorded tick. */
export function highlightTickCost(clip,tick,cinematic) {
  return validPlaybackTrim(clip) && cinematic && Number.isFinite(tick) && tick>=clip.start && tick<clip.end ? 1/impactRate(tick+.5-clip.tick,cameraProfile(clip)) : 1;
}

const PUBLIC_CARD_FIELDS=["a","b","format","venue","seed","rules","strategy"];
const REPLAY_LIMIT=360*60;
// Writer, parser and resolver share one public replay boundary.
function validSharedTrim(clip) {
  if(!validPlaybackTrim(clip))return false;
  const {start,tick,end}=clip;
  return end<=REPLAY_LIMIT && tick-start<=120 && end-tick<=DEFAULT_TAIL;
}

/** Strip unrelated query data and fragments; links only identify public bouts. */
export function exhibitionLink(href,tick,clip) {
  const url=new URL(href), original=url.searchParams;
  const fields=PUBLIC_CARD_FIELDS.flatMap(key=>original.has(key)?[[key,original.get(key)]]:[]);
  url.search=new URLSearchParams([["live","0"],...fields]);
  url.hash="";
  url.username="";
  url.password="";
  if(validSharedTrim(clip)) {
    url.searchParams.set("highlight",[clip.start,clip.tick,clip.end].join("-"));
  } else if(Number.isSafeInteger(tick) && tick>=0 && tick<=REPLAY_LIMIT) {
    url.searchParams.set("tick",String(tick));
  }
  return url;
}

export function readSharedHighlight(params) {
  if(params.getAll("live").length!==1 || params.get("live")!=="0" || params.getAll("highlight").length!==1) return null;
  // A trim identifies one recorded card, not the first of several competing values.
  if(PUBLIC_CARD_FIELDS.some(key=>params.getAll(key).length>1) || params.has("tick"))return null;
  const str=params.get("highlight");
  if(!/^(0|[1-9]\d{0,4})-(0|[1-9]\d{0,4})-(0|[1-9]\d{0,4})$/.test(str))return null;
  const [start,tick,end]=str.split("-").map(Number);
  const cue={start,tick,end};
  return validSharedTrim(cue)?cue:null;
}

/** Verify the link against a recorded mark before staging its camera subject. */
export function resolveSharedHighlight(cue,rows,recordedThrough) {
  if(!validSharedTrim(cue) || !Array.isArray(rows) || !Number.isSafeInteger(recordedThrough) || cue.end>recordedThrough)return null;
  // Sparse or missing rows are not evidence. A shared cue must identify one
  // unambiguous observed mark, never an arbitrary choice of camera subject.
  let mark;
  for(const row of rows){
    if(row?.start!==cue.start || row.tick!==cue.tick)continue;
    if(mark)return null;
    mark=row;
  }
  const clip=makeHighlightClip(mark,cue.end);
  return clip?.end===cue.end ? clip : null;
}
