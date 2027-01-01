// src/replay-feedback.js
import {angles,capturePlan,describeReplay,labels,validReport} from "./replay-report.js";

// Read in the same turn as draw. WebGL may discard its buffer on presentation.
// No preserveDrawingBuffer, capture stream or match-loop polling.
function snapshot(arena,view,measure,maxActors){
  const {canvas,camera,renderer}=arena;
  if(!canvas.width||!canvas.height||renderer.getContext().isContextLost())throw Error("Arena unavailable");
  const copy=document.createElement("canvas");
  const scale=Math.min(1,1280/Math.max(canvas.width,canvas.height));
  copy.width=Math.max(1,Math.round(canvas.width*scale));
  copy.height=Math.max(1,Math.round(canvas.height*scale));
  const ctx=copy.getContext("2d");
  ctx.drawImage(canvas,0,0,copy.width,copy.height);
  const pixels=ctx.getImageData(0,0,copy.width,copy.height).data;
  if(!pixels.some((n,i)=>i%4!==3&&n>8))throw Error("Empty render");
  for(const quality of [.9,.76,.6,.42,.28]){
    const image=copy.toDataURL("image/jpeg",quality);
    if(image.startsWith("data:image/jpeg;")&&image.length<=132000)
      return {...view,width:copy.width,height:copy.height,image,
        camera:[...camera.position.toArray(),...camera.quaternion.toArray(),camera.fov],
        landmarks:project(arena,measure,maxActors)};
  }
  throw Error("Image too large");
}

// Retain only numeric projections from the existing camera audit. No design
// objects or control rectangles. A missing rig cannot invalidate a screenshot.
function project(arena,measure,maxActors){
  try{
    const actors=measure?.(arena)?.actors;
    if(!Array.isArray(actors)||actors.length>maxActors)return [];
    const rows=actors.map(actor=>actor.landmarks.flatMap(point=>[...point.view,...point.ndc]));
    // Keep actor order intact; discard the optional projection as a unit if invalid.
    return rows.every(row=>row.length===36&&row.every(Number.isFinite))?rows:[];
  }catch{return [];}
}

export function installReplayFeedback({current,freeze,draw,restore,measure,agent=false}){
  document.body.insertAdjacentHTML("beforeend",`<dialog id="feedback-panel" aria-labelledby="feedback-title">
      <div class="feedback-bar"><h2 id="feedback-title">Match feedback</h2><button id="feedback-close" autofocus>Back to replay</button></div>
      <p id="feedback-context"></p>
      <div id="feedback-views"></div>
      <button id="feedback-more">Add angles &amp; adjacent frames</button>
      <fieldset id="feedback-edit">
        <legend>What did you see?</legend>
        <div id="feedback-tags"></div>
        <details id="feedback-extra"><summary>Graphics, physics &amp; more</summary>
          <div id="feedback-other"></div>
        </details>
        <input id="feedback-note" aria-label="Optional observation" placeholder="Optional note" maxlength="240">
        <input id="feedback-rating" aria-label="Optional score out of 10" placeholder="0–10" type="number" inputmode="decimal" min="0" max="10" step=".5">
      </fieldset>
      <small>Send these arena views, match details and your feedback to private review for up to 12 hours. Leave personal details out. Saved files stay under your control.</small>
      <div class="feedback-bar"><button id="feedback-save">Save report</button><button id="feedback-send">Send feedback</button></div>
      <p id="feedback-status" role="status"></p>
    </dialog>`);
  const $=id=>document.getElementById("feedback-"+id);
  const panel=$("panel"),status=$("status"),tags=$("tags"),strip=$("views");
  const choices=[];
  let session=null;
  // Keep an unsent observation only for the same replay and frame, and
  // never past its original deadline. Weak references do not retain tapes.
  let draft=null;
  const keyOf=s=>JSON.stringify([s.meta.build,s.meta.tick,s.meta.impact,s.meta.angle,s.meta.scene,
    s.context.start,s.context.end,s.meta.online,s.context.quality,s.meta.reduced,s.meta.blood]);
  function discardDraft(){
    if(draft)clearTimeout(draft.timeout);
    draft=null;
  }
  function snapshotDraft(s){
    discardDraft();
    if(s.meta.expires<=Date.now())return;
    const note=$("note").value,rating=$("rating").value;
    const tags=new Set(choices.filter(b=>b.getAttribute("aria-pressed")==="true").map(b=>b.dataset.tag));
    if(!note&&!rating&&!tags.size)return;
    const saved=draft={note,rating,tags,key:keyOf(s),shot:new WeakRef(s.shot),clip:new WeakRef(s.clip),expires:s.meta.expires};
    saved.timeout=setTimeout(()=>{if(draft===saved)discardDraft();},saved.expires-Date.now());
  }
  function restoreDraft(s){
    const saved=draft;
    discardDraft();
    if(!saved||saved.expires<=Date.now()||saved.key!==keyOf(s)||
      saved.shot.deref()!==s.shot||saved.clip.deref()!==s.clip)return;
    s.meta.expires=Math.min(s.meta.expires,saved.expires);
    $("note").value=saved.note;$("rating").value=saved.rating;
    for(const b of choices)b.setAttribute("aria-pressed",String(saved.tags.has(b.dataset.tag)));
  }
  function resetDraft(){
    discardDraft();
    $("note").value="";$("rating").value="";
    for(const b of choices)b.setAttribute("aria-pressed","false");
  }
  for(const [key,label] of Object.entries(labels)){
    const b=document.createElement("button");
    b.type="button";b.textContent=label;b.dataset.tag=key;
    b.setAttribute("aria-pressed","false");
    b.onclick=()=>{
      const on=b.getAttribute("aria-pressed")==="false";
      for(const other of choices)if(key==="retest"||other.dataset.tag==="retest")
        other.setAttribute("aria-pressed","false");
      b.setAttribute("aria-pressed",String(on));
    };
    choices.push(b);
    (["fake","miss","phantom"].includes(key)?tags:$("other")).append(b);
  }
  const say=message=>{status.textContent=message;};
  // Object URLs are application-owned copies; saved files belong to the viewer.
  function releaseDownload(s,url){
    if(!s.downloads.has(url))return;
    clearTimeout(s.downloads.get(url));
    s.downloads.delete(url);
    URL.revokeObjectURL(url);
  }
  function clear(preserve=true){
    // Only a deliberate close of the still-current context may retain observations.
    if(preserve&&session&&matches(session))snapshotDraft(session);
    else if(session||!preserve)discardDraft();
    if(session){
      clearTimeout(session.timeout);
      const retired=session;session=null;
      for(const url of retired.downloads.keys())releaseDownload(retired,url);
      retired.views.length=0;
      retired.abort.abort();
    }
    strip.replaceChildren();
    $("extra").open=false;
    $("note").value="";$("rating").value="";
    $("context").textContent="";say("");
    for(const b of choices)b.setAttribute("aria-pressed","false");
  }
  function close(preserve=true){clear(preserve);panel.close();}
  panel.addEventListener("cancel",e=>{e.preventDefault();close();});
  // Native closure can bypass our close button. A queued event from a prior
  // dialog must not retire a replacement that is already open.
  panel.addEventListener("close",()=>{if(!panel.open)clear();});
  panel.addEventListener("keydown",e=>e.stopPropagation());
  $("close").onclick=close;
  // A back/forward-cached page can suspend expiry timers. Retire private
  // feedback before navigation, without discarding the underlying replay.
  window.addEventListener?.("pagehide",()=>{if(session)close(false);else discardDraft();});

  function matches(s){
    if(!s||s!==session)return false;
    const c=current();
    return !!c&&s.shot===c.shot&&s.clip===c.clip&&
      s.meta.expires>Date.now()&&s.shot.tick===s.meta.tick&&!s.shot.playing&&
      s.shot.scene===s.context.scene&&s.shot.angle===s.context.angle&&
      s.shot.impact===s.context.impact&&s.shot.start===s.context.start&&s.shot.end===s.context.end&&
      c.online===s.meta.online&&c.deadline===s.context.deadline&&
      c.quality===s.context.quality&&c.reduced===s.meta.reduced&&c.blood===s.meta.blood;
  }
  const active=s=>panel.open&&matches(s);
  // Retire only the session that failed admission. Late callbacks from an
  // older dialog must never clear a newly opened report.
  function admit(s){
    if(!s||s!==session)return false;
    if(active(s))return true;
    close();return false;
  }
  // Background tabs may suspend expiry timers; validate before showing a
  // resumed report, without discarding valid observations on a tab switch.
  document.addEventListener?.("visibilitychange",()=>{if(session)admit(session);else if(draft&&draft.expires<=Date.now())discardDraft();});
  function display(s){
    strip.replaceChildren();
    for(const v of s.views){
      const a=document.createElement("a"),img=new Image();
      a.href=v.image;a.download="frwf-"+v.tick+"-"+v.angle+".jpg";
      a.onclick=e=>{if(!admit(s))e.preventDefault();};
      img.src=v.image;img.alt="Save "+v.angle+" frame "+v.tick;
      a.append(img,v.angle+" · "+v.tick);strip.append(a);
    }
    $("send").disabled=$("save").disabled=!s.views.length;
    $("more").disabled=s.views.length===s.plan.length;
    $("more").textContent=!s.views.length?"Retry capture":s.views.length===s.plan.length?"All views added":"Add all angles & ±1 frame";
  }
  async function collect(s,expanded){
    if(!admit(s)||s.busy)return;
    s.busy=true;
    $("more").disabled=$("send").disabled=$("save").disabled=true;
    try{
      const plan=expanded?s.plan:s.plan.slice(0,1);
      for(const v of plan.slice(s.views.length)){
        say("Capturing "+v.angle+" · F "+v.tick+"…");
        await new Promise(resolve=>requestAnimationFrame(resolve));
        if(!admit(s))return;
        const arena=draw(v.tick,angles.indexOf(v.angle));
        // Rendering and image encoding can cross the original retention deadline.
        if(!admit(s))return;
        const captured=snapshot(arena,v,s.meta.online?null:measure,s.meta.actors.length);
        if(!admit(s))return;
        s.views.push(captured);
      }
      say("Tap a view to save its JPG. Select what you saw.");
    }catch{
      if(session===s)say("Could not capture that view. Retry or return to replay.");
    }finally{
      if(s===session){
        s.busy=false;
        if(admit(s))display(s);
      }
      if(!session||session===s)restore();
    }
  }
  async function open(source,expanded){
    // Native close dispatch is deferred; retire the old session before reopening.
    if(session&&admit(session))return;
    if(draft&&draft.expires<=Date.now())discardDraft();
    if(!current())return;
    freeze();
    const c=current();
    if(!c)return;
    const meta=describeReplay(c,source);
    if(meta.expires<=Date.now())return;
    // The transport mutates shot properties in place; pin the capture context.
    const {scene,angle,impact,start,end}=c.shot;
    const context={scene,angle,impact,start,end,deadline:c.deadline,quality:c.quality};
    const s=session={meta,context,shot:c.shot,clip:c.clip,views:[],downloads:new Map(),plan:capturePlan(c.shot,true),abort:new AbortController()};
    restoreDraft(s);
    s.timeout=setTimeout(()=>{if(session===s)close(false);},meta.expires-Date.now());
    $("context").textContent=meta.highlight+" · F "+meta.tick+" · "+meta.angle+
      (meta.scene==="recorded"?"":" · "+(meta.tick-meta.impact>=0?"+":"")+(meta.tick-meta.impact)+" from highlight")+
      " · Recorded here: "+(meta.outcome==="unknown"?"no outcome":meta.outcome);
    $("edit").disabled=false;$("send").textContent="Send feedback";
    panel.showModal();panel.scrollTop=0;
    await collect(s,expanded);
    return s;
  }
  function report(s){
    if(!admit(s))return null;
    if(s.busy){say("Capture is still in progress.");return null;}
    const tagsSelected=choices.filter(b=>b.getAttribute("aria-pressed")==="true").map(b=>b.dataset.tag);
    const rating=$("rating").value;
    const data={...s.meta,views:s.views,tags:tagsSelected,note:$("note").value.trim(),
      rating:rating===""?null:Number(rating)};
    if(!tagsSelected.length){say("Choose at least one observation.");return null;}
    if(!$("rating").checkValidity()){say("Use a score from 0 to 10 in half points.");return null;}
    if(!validReport(data)){say("Incomplete or expired report. Return to replay and retry.");return null;}
    return data;
  }
  $("open").onclick=()=>open("human",false).catch(close);
  $("more").onclick=()=>collect(session,!!session?.views.length);
  $("save").onclick=()=>{
    const s=session,data=report(s);
    if(!data)return;
    let url;
    try{
      const a=document.createElement("a");
      url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
      s.downloads.set(url,setTimeout(()=>releaseDownload(s,url),Math.max(0,Math.min(10000,data.expires-Date.now()))));
      if(!admit(s))return;
      a.href=url;a.download="frwf-report-"+data.tick+"-"+data.created+".json";a.click();
      say("Download requested. This does not send feedback.");
    }catch{
      if(url)releaseDownload(s,url);
      if(admit(s))say("Download could not start. Retry or return to replay.");
    }
  };
  $("send").onclick=async()=>{
    const s=session,data=report(s);
    if(!data||$("send").disabled)return;
    $("edit").disabled=$("send").disabled=$("more").disabled=true;
    say("Sending feedback…");
    try{
      const res=await fetch("/api/replay-feedback",{method:"POST",credentials:"omit",referrerPolicy:"no-referrer",
        redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),
        signal:AbortSignal.any([s.abort.signal,AbortSignal.timeout(15000)])});
      const receipt=await res.json();
      if(!admit(s))return;
      if(res.status===503&&receipt.error==="Review inbox disabled"){
        $("edit").disabled=false;display(s);
        say("Private inbox not enabled. Save the report for review.");return;
      }
      if(res.status!==201||!/^([a-f0-9]{64})$/.test(receipt?.id))throw Error("No receipt");
      resetDraft();
      $("send").textContent="Sent";
      say("Received · "+receipt.id.slice(0,12)+" · Awaiting review");
    }catch{
      if(!admit(s))return;
      $("edit").disabled=false;display(s);
      say("Delivery unconfirmed. Save the report or retry.");
    }
  };
  // Only enabled on an explicitly instrumented local game. Never submit on capture.
  if(agent)Object.defineProperty(window,"frwfReplayFeedback",{value:async()=>{
    const s=await open("agent",true).catch(close);
    if(!admit(s)||s.views.length!==s.plan.length)return null;
    return structuredClone({...s.meta,views:s.views});
  }});
  return {close};
}
