// edge/channel.js
import { shortlist,selectShow } from "../src/show.js";
import { boutRounds } from "../src/card-lab.js";
import { runScheduled } from "./lab-turns.js";
import { currentRules,HZ } from "../src/simulation.js";
import { strategies } from "../src/trials.js";
import { showHealth } from "./health.js";

export const changeover=5000;
export const channelName="broadcast-rules-"+currentRules;
export const channel=env=>env.LAB.get(env.LAB.idFromName(channelName));
const strategyFor=value=>strategies.includes(value)?value:"classic";
const configuration=b=>({ids:b.ids,venue:b.venue,format:b.format,seed:b.seed,
  rules:currentRules,difficulty:"hard",strategy:strategyFor(b.strategy)});
// Keep winner, finish and measured move sequences private until they happen.
export const publicCard=b=>({...configuration(b),start:b.start,end:b.end});
export const schedule=(b,start)=>({...b,start,end:start+Math.ceil(b.ticks*1000/HZ)+changeover});
const key=b=>b.start+"/"+b.seed;
const retryDelay=failures=>Math.min(60000,5000*2**failures);

export function bookShow(seed,past,strategy) {
  return bookings(seed,past,strategy,false).next().value;
}

export function scheduleBooking(seed,past,strategy,pause) {
  return runScheduled(bookings(seed,past,strategy,true),pause);
}

function* bookings(seed,past,strategy,scheduled) {
  const bouts=[];
  for(const options of shortlist(past,seed,6,strategy)) {
    try {
      const b=yield* boutRounds({...options,rules:currentRules,strategy:strategyFor(strategy)},scheduled);
      if(!b.issues.length && b.ticks>0 && Number.isFinite(b.ticks))bouts.push(b);
    } catch(error) {
      console.warn("Show candidate rejected",options.seed,String(error.message).slice(0,120));
    }
  }
  const b=selectShow(bouts,past,seed);
  return b?{...configuration(b),ticks:b.ticks,finish:b.finish,opening:b.opening,
    lastMove:b.lastMove,winner:b.winner,pattern:b.pattern}:null;
}

// One bounded batch belongs to the channel, independent of audience size.
// Late alarms skip expired broadcasts instead of simulating an unbounded backlog.
export async function rotateShow(storage,now,previous,book=scheduleBooking) {
  const began=Date.now();
  const state=previous?.rules===currentRules?previous:{};
  const past=[...(state.past??[])];
  const known=new Set(past.map(key));
  for(const b of [state.current,state.next]) {
    if(b && b.end<=now && !known.has(key(b))) {past.push(b);known.add(key(b));}
  }
  const strategy=strategyFor(state.strategy);
  let current=state.current?.end>now?state.current:
    state.next?.end>now?state.next:null;
  let next=current && current===state.current && state.next?.end>current.end?state.next:null;
  let sequence=state.sequence??0;
  const nonce=state.nonce??crypto.getRandomValues(new Uint32Array(1))[0];
  const seed=()=>Math.imul(nonce+(++sequence),0x9e3779b1)>>>0;
  if(!current) {
    const picked=await book(seed(),past.slice(-24),strategy);
    if(picked)current=schedule(picked,now);
  }
  if(current && !next) {
    const picked=await book(seed(),[...past,current].slice(-24),strategy);
    if(picked)next=schedule(picked,current.end);
  }
  const failures=current && next?0:Math.min(6,(state.failures??0)+1);
  const updated={kind:"show",rules:currentRules,nonce,sequence,strategy,policyAt:state.policyAt??0,
    current,next,past:past.slice(-24),updatedAt:now,failures,
    retries:(state.retries??0)+Number(failures>0),
    lastSuccessAt:current && next?now:state.lastSuccessAt??null,computeMs:Date.now()-began};
  // Save the complete choice before scheduling; duplicate delivery reuses it.
  await storage.put("channel",updated);
  const retry=now+retryDelay(failures);
  await storage.setAlarm(current && next?current.end:Math.min(current?.end??retry,retry));
  return updated;
}

// Restore a lost wake-up from the last persisted attempt, not audience arrival.
// Clamp a clock rollback to the current retry interval and retain a live card's boundary.
function repairShowAlarm(state,active,now) {
  if(active.length===2)return active[0].end;
  if(!Number.isSafeInteger(state.updatedAt)||state.updatedAt<0||
     !Number.isSafeInteger(state.failures)||state.failures<1)return now+100;
  const delay=retryDelay(state.failures);
  const due=Math.min(now+delay,state.updatedAt+delay,active[0]?.end??Infinity);
  return due>now?due:now+100;
}

export async function air(storage,now=Date.now()) {
  let state=await storage.get("channel");
  if(state?.kind!=="show") {
    state={kind:"show",rules:currentRules,strategy:"classic"};
    await storage.put("channel",state);
  }
  const active=[state.current,state.next].filter(b=>b && b.end>now);
  const alarm=await storage.getAlarm();
  // Reads repair a missing wake-up without letting audience traffic shorten
  // failure backoff or trigger another simulation batch.
  let nextAttemptAt=alarm;
  if(alarm==null || alarm<now-30000 || (active.length===2 && alarm>active[0].end+1000)) {
    nextAttemptAt=repairShowAlarm(state,active,now);
    await storage.setAlarm(nextAttemptAt);
  }
  return Response.json({now,rules:currentRules,updatedAt:state.updatedAt??null,
    health:{...showHealth(state,now,nextAttemptAt),
      ready:active.length,retries:state.retries??0,delayed:active.length<2},
    current:active[0]?publicCard(active[0]):null,next:active[1]?publicCard(active[1]):null},
    {headers:{"Cache-Control":"no-store"}});
}
