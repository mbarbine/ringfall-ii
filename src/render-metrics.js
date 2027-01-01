// src/render-metrics.js
// Optional, bounded observation of the complete presentation, never a quality controller.
const SAMPLE_EVERY=6,MAX_PENDING=2,MAX_AGE=120,WINDOW=60;

function validCounter(start,end){
  return Number.isSafeInteger(start)&&start>=0&&Number.isSafeInteger(end)&&end>=start;
}

export function createRenderMetrics(renderer){
  const info=renderer.info;
  let gl,extension=null,status='unavailable',closed=false,sequence=0,active=null;
  let before=null,autoReset=null,latest=null,rendererLabel=null;
  const pending=[],samples=[];
  let sampleSummary=null,lastSampleAt=null;
  try{
    gl=renderer.getContext?.();
    extension=gl?.getExtension('EXT_disjoint_timer_query_webgl2')??null;
    if(extension)status='pending';
  }catch{status='unavailable';}
  try{
    // Read the opt-in context label once; blocked identity must not disable timing.
    const debug=gl?.getExtension('WEBGL_debug_renderer_info');
    const value=debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
    if(typeof value==='string')rendererLabel=value.replace(/[^\x20-\x7e]/g,'').trim().slice(0,128)||null;
  }catch{}

  function remove(query){try{gl.deleteQuery(query);}catch{}}
  function clearPending(){for(const row of pending)remove(row.query);pending.length=0;}
  function clearSamples(){samples.length=0;sampleSummary=null;lastSampleAt=null;}
  function ownsActiveQuery(){
    return active!==null&&gl.getQuery(extension.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)===active;
  }
  function fail(reason){
    // A failed or replaced query must not terminate another observer's timer.
    if(active){try{if(ownsActiveQuery())gl.endQuery(extension.TIME_ELAPSED_EXT);}catch{}remove(active);active=null;}
    clearPending();clearSamples();extension=null;status=reason;
  }
  function poll(){
    if(!extension)return false;
    if(gl.isContextLost()){fail('context lost');return false;}
    while(pending.length&&sequence-pending[0].at>MAX_AGE){
      remove(pending.shift().query);clearSamples();status='timed out';
    }
    // Read availability first. A result is never requested while the GPU is busy.
    const ready=pending[0]&&gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE);
    if(gl.getParameter(extension.GPU_DISJOINT_EXT)){
      clearPending();clearSamples();status='disjoint';return false;
    }
    // No pending query is required for a stale interval: another observer
    // or a refused allocation can prevent new timing submissions entirely.
    if(lastSampleAt!==null&&sequence-lastSampleAt>MAX_AGE){
      clearSamples();status='timed out';
    }
    if(ready){
      // Keep ownership until the result read succeeds; fail() retires the
      // pending query if the driver throws while retrieving its value.
      const row=pending[0],ns=gl.getQueryParameter(row.query,gl.QUERY_RESULT);
      pending.shift();remove(row.query);
      if(Number.isFinite(ns)&&ns>=0){
        samples.push(ns/1e6);if(samples.length>WINDOW)samples.shift();sampleSummary=null;lastSampleAt=row.at;status='measured';
      }else{
        // An invalid driver result cannot leave an older measurement looking current.
        clearSamples();status='invalid result';
      }
    }
    return true;
  }

  return {
    begin(){
      if(closed||before)return;
      sequence++;
      // Retain the renderer's monotonic pass counter and caller-owned accumulation mode.
      autoReset=info.autoReset;
      if(autoReset)info.reset();
      // Keep the per-frame counter snapshot free of intermediate entry arrays.
      before={frame:info.render.frame,calls:info.render.calls??0,triangles:info.render.triangles??0,
        points:info.render.points??0,lines:info.render.lines??0};
      info.autoReset=false;
      try{
        const valid=poll();
        if(valid&&extension&&sequence%SAMPLE_EVERY===1&&pending.length<MAX_PENDING&&
            !gl.getQuery(extension.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
          active=gl.createQuery();
          if(active)gl.beginQuery(extension.TIME_ELAPSED_EXT,active);
        }
      }catch{fail('unavailable');}
    },
    end(succeeded=true){
      if(!before)return;
      // A callback returning is not proof of a submitted presentation pass.
      const after=info.render.frame;
      const submitted=succeeded&&Number.isSafeInteger(before.frame)&&before.frame>=0&&
        Number.isSafeInteger(after)&&after>before.frame;
      try{
        if(active){
          if(!ownsActiveQuery())throw Error('elapsed query ownership lost');
          gl.endQuery(extension.TIME_ELAPSED_EXT);
          if(submitted)pending.push({query:active,at:sequence});else remove(active);
          active=null;
        }
      }catch{fail('unavailable');}
      // A reset or invalid accumulator must not look like measured draw work.
      // Keep actual GPU submission evidence independent of counter availability.
      latest=null;
      if(submitted){
        const {calls,triangles,points,lines}=info.render;
        if(validCounter(before.calls,calls)&&validCounter(before.triangles,triangles)&&
           validCounter(before.points,points)&&validCounter(before.lines,lines)){
          latest={renders:after-before.frame,calls:calls-before.calls,triangles:triangles-before.triangles,
            points:points-before.points,lines:lines-before.lines};
        }
      }
      info.autoReset=autoReset;before=null;
    },
    snapshot(){
      // Readouts can run more often than the timer query cadence. Recompute
      // only on a changed sample window; never cache live status or workload.
      if(!sampleSummary){
        const count=samples.length,sorted=samples.slice().sort((a,b)=>a-b);
        sampleSummary={count,meanMs:count?samples.reduce((a,b)=>a+b,0)/count:null,
          p95Ms:count?sorted[Math.ceil(count*.95)-1]:null};
      }
      const {count,meanMs,p95Ms}=sampleSummary;
      return {presentation:latest&&{...latest},adapter:{status:rendererLabel?'reported':'unavailable',renderer:rendererLabel},
        gpu:{status,count,pending:pending.length,
        meanMs,p95Ms,
        samplingEvery:SAMPLE_EVERY,scope:'presentation commands; excludes compositor and display'}};
    },
    dispose(){
      if(closed)return;
      if(before)this.end(false);
      clearPending();clearSamples();latest=null;extension=null;status='disabled';closed=true;
    }
  };
}

export function renderMetricsText(metrics){
  if(!metrics)return '';
  const {presentation,gpu,adapter}=metrics.snapshot();
  const work=presentation?` · Draws ${presentation.calls} · ${Math.round(presentation.triangles/1000)}k triangles (${presentation.renders} renders)`:'';
  const time=gpu.count?`${gpu.meanMs.toFixed(1)} ms / p95 ${gpu.p95Ms.toFixed(1)} ms (${gpu.count} samples)`:`${gpu.status}`;
  return work+` · GPU commands ${time} · GPU renderer ${adapter.renderer??'unavailable'}`;
}
