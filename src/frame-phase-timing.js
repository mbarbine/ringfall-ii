// src/frame-phase-timing.js
// Attribute bounded CPU/submission wall time without driving any game clock.
const phases=['simulation','arena','hud'];
// Each frame owns independent buckets, including the warm-up/reset path.
const empty=()=>({simulation:{ms:0,calls:0},arena:{ms:0,calls:0},hud:{ms:0,calls:0}});

export class FramePhaseSamples {
  #limit;
  #frames=[];
  #next=0;
  #pending=empty();
  #unavailable=0;
  #scratch=null;
  #summary=null;
  constructor(limit=180){
    if(!Number.isSafeInteger(limit)||limit<1||limit>180)throw new RangeError('invalid frame phase limit');
    this.#limit=limit;
  }
  reset(){this.#frames=[];this.#next=0;this.#pending=empty();this.#unavailable=0;this.#summary=null;}
  noteUnavailable(){this.#unavailable=Math.min(Number.MAX_SAFE_INTEGER,this.#unavailable+1);}
  record(phase,ms){
    if(!phases.includes(phase)||!Number.isFinite(ms)||ms<0)return false;
    const total=this.#pending[phase].ms+ms;
    if(!Number.isFinite(total))return false;
    this.#pending[phase].ms=total;
    this.#pending[phase].calls++;
    return true;
  }
  frame(){
    this.#summary=null;
    // Timer work belongs to the next sampled frame; never clear it at rAF entry.
    if(this.#frames.length<this.#limit){
      this.#frames.push(this.#pending);
      this.#pending=empty();
      return;
    }
    // Reuse the evicted bucket: avoid moving the rolling window and allocating
    // new phase records on every measured frame once the window is full.
    const evicted=this.#frames[this.#next];
    this.#frames[this.#next]=this.#pending;
    this.#next=(this.#next+1)%this.#limit;
    this.#pending=evicted;
    for(const phase of phases){evicted[phase].ms=0;evicted[phase].calls=0;}
  }
  summary(){
    const frames=this.#frames.length;
    if(!frames)return null;
    // Only completed frames change the numeric window. Keep the live
    // unavailable counter and returned snapshots separate from cached data.
    if(!this.#summary){
      const values=this.#scratch??=new Float64Array(this.#limit);
      const summary={};
      for(const name of phases){
        // Zero-duration buckets still count toward the percentile denominator,
        // but need no sort work. Keep positive durations in their original
        // ascending summation order so evidence remains exactly comparable.
        // Reuse one bounded numeric buffer for all three phase summaries.
        let count=0,calls=0;
        for(const frame of this.#frames){
          const phase=frame[name];
          calls+=phase.calls;
          if(phase.ms>0)values[count++]=phase.ms;
        }
        if(count===values.length&&count>1)values.sort();
        else if(count>1)values.subarray(0,count).sort();
        let sum=0;
        for(let i=0;i<count;i++)sum+=values[i];
        const rank=Math.ceil(frames*.95)-1-(frames-count);
        summary[name]={calls,meanMs:sum/frames,
          p95Ms:rank<0?0:values[rank]};
      }
      this.#summary=summary;
    }
    // Build detached snapshots directly, without transient entry arrays.
    const snapshot={};
    for(const name of phases)snapshot[name]={...this.#summary[name]};
    return {frames,...(this.#unavailable?{unavailable:this.#unavailable}:{}),phases:snapshot};
  }
}

export function createFrameCaptureLifecycle(reset){
  // CPU buckets and pending GPU replies must share the same active interval.
  let active=false;
  return enabled=>{
    const next=!!enabled;
    if(next!==active){active=next;reset();}
    return active;
  };
}

// Missing optional diagnostics are not a simulation or presentation failure.
function unavailable(samples){
  try{samples.noteUnavailable?.();}catch{/* Never replace the operation result. */}
}

export function measureFramePhase(enabled,samples,phase,operation,clock){
  if(!enabled)return operation();
  let start;
  try{start=clock();}catch{unavailable(samples);return operation();}
  if(!Number.isFinite(start)){unavailable(samples);return operation();}
  try{return operation();}
  finally{
    try{
      const end=clock(),elapsed=end-start;
      if(!Number.isFinite(end)||!Number.isFinite(elapsed)||elapsed<0||samples.record(phase,elapsed)===false)
        unavailable(samples);
    }catch{unavailable(samples);}
  }
}

export function framePhaseCaption(summary){
  if(!summary)return '';
  const value=name=>{
    const phase=summary.phases[name];
    return phase.calls?phase.meanMs.toFixed(1)+'/'+phase.p95Ms.toFixed(1):'none';
  };
  return 'CPU/submission wall ms/frame (mean/p95) · local sim '+value('simulation')+
    ' · arena '+value('arena')+' · HUD '+value('hud')+
    (summary.unavailable?' · incomplete ('+summary.unavailable+' unavailable measurements)':'');
}

// Keep diagnostics opt-in across input, simulation and rendering. The page
// can change its query without a reload; only parse when that query changes.
export function createFrameStatsOptIn(parse=search=>new URLSearchParams(search).get("stats")==="1"){
  let previous,requested=false;
  return (enabled,search)=>{
    if(!enabled)return false;
    if(search!==previous){requested=parse(search);previous=search;}
    return requested;
  };
}
