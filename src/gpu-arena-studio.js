import {recordCanvas,chooseVideoType,videoFilename} from "./clip-video.js";

// No second simulation loop. Playback seeks the verified, in-memory cut.
// Live input, audio and the match clock remain suspended until Resume.
export function filmDesk({$,gate,submit,canvas,save,setBusy,failed}){
 let cut=null,mark=null,current=null,playing=false,handle=0;
 let recorder=null,exporting=false,generation=0,expiry=0;
 const say=text=>{$("film-status").textContent=text;};
 const allowed=()=>cut&&gate()&&!exporting;
 const time=tick=>Math.floor(tick/60)+"s "+String(tick%60).padStart(2,"0")+"f";
 function options(){
  const free=$("lens").value==="orbit";
  // The full singles buffer still has two real camera subjects, including
  // the opening and a miss. Do not manufacture a highlight or event time.
  const subject=mark??{cameraPair:[0,1]};
  return {review:{...subject,freeze:true,reviewAngle:free?1:Number($("lens").value)},playing,
   orbit:free?{yaw:Number($("yaw").value),tilt:Number($("tilt").value),distance:Number($("distance").value)}:null,
   detail:$("lens").value==="4"};
 }
 function controls(){
  const tick=current.tick;
  $("scrub").min=cut.start;$("scrub").max=cut.end;$("scrub").value=tick;
  $("scrub").setAttribute("aria-valuetext",time(tick));
  $("timecode").textContent=time(tick)+" · "+cut.start+"–"+cut.end+" / 60";
  $("back").disabled=tick===cut.start;$("forward").disabled=tick===cut.end;
  $("in").disabled=tick>=cut.end;$("out").disabled=tick<=cut.start;
  $("orbit").hidden=$("lens").value!=="orbit";
  $("play").textContent=playing?"Stop":"Play cut";
 }
 function freeze(){
  cancelAnimationFrame(handle);handle=0;playing=false;
 }
 function busy(value){
  exporting=value;
  $("edit").disabled=value;
  $("cancel-export").hidden=!value;
  setBusy(value);
 }
 function cancel(reason="Export cancelled"){
  generation++;clearTimeout(expiry);
  freeze();const active=recorder;recorder=null;
  if(exporting){busy(false);say(reason);}
  active?.cancel(reason);
 }
 function render(tick=current.tick,reset=false){
  if(!cut)return;
  try{
   const discontinuous=reset||!current||tick<current.tick||tick-current.tick>6;
   const view=options();
   if(discontinuous)view.review.frames=cut.warmup(tick);
   if(!current||current.tick!==tick)current=cut.seek(tick);
   submit(current,{...view,reset});
   controls();
  }catch(error){cancel();failed(error);}
 }
 function stop(){
  const active=playing;
  cancel();
  if(active&&cut&&gate()&&!document.hidden)render();
 }
 function choose(){
  freeze();
  const chosen=$("highlight").value;
  mark=chosen===""?null:cut.marks.find(e=>e.n===Number(chosen))??null;
  if(mark){
   const a=Math.max(cut.first,mark.t-120),b=Math.min(cut.through,mark.t+54);
   cut.trim(a,b);
  }else cut.trim(cut.first,cut.through);
  render(mark?.t??cut.end,true);
 }
 function open(review,live){
  cut=review.open(live);
  $("film").hidden=false;$("controls").hidden=true;
  const options=cut.marks.map(e=>{
   const o=document.createElement("option");o.value=e.n;o.textContent=time(e.t)+" · "+(e.label??e.type);return o;
  });
  const all=document.createElement("option");all.value="";all.textContent="Full buffer";
  $("highlight").replaceChildren(all,...options);
  $("highlight").value=String(cut.marks.at(-1)?.n??"");
  $("lens").value="1";
  $("record").disabled=typeof MediaRecorder!=="function"||!canvas().captureStream||
   !chooseVideoType(type=>MediaRecorder.isTypeSupported(type));
  say("Verified through tick "+cut.through+". The live clock stays paused.");
  choose();
 }
 function close(){
  cancel();cut=mark=current=null;
  $("film").hidden=true;$("controls").hidden=false;
  $("highlight").replaceChildren();
 }
 function play(prepared=false){
  const speed=Number($("rate").value);
  const start=exporting||current.tick===cut.end?cut.start:current.tick;
  let epoch=null;
  playing=true;if(!prepared)render(start,true);
  function advance(now){
   if(!playing||!gate()||document.hidden){stop();return;}
   epoch??=now;
   const tick=Math.min(cut.end,start+Math.floor((now-epoch)*.06*speed));
   if(tick!==current.tick)render(tick);
   if(!playing)return;
   if(tick===cut.end){
    freeze();controls();
    if(recorder)recorder.finish();else render();
   }else handle=requestAnimationFrame(advance);
  }
  if(playing)handle=requestAnimationFrame(advance);
 }
 function seek(tick){if(allowed()){freeze();render(tick);}}
 $("play").onclick=()=>{if(allowed()){if(playing)stop();else play();}};
 $("highlight").onchange=()=>{if(allowed())choose();};
 $("lens").onchange=()=>{if(allowed()){freeze();render(current.tick,true);}};
 $("rate").onchange=()=>{if(allowed())stop();};
 for(const id of ["yaw","tilt","distance"])$(id).oninput=()=>{if(allowed())seek(current.tick);};
 $("scrub").oninput=()=>seek(Number($("scrub").value));
 $("back").onclick=()=>{if(allowed())seek(Math.max(cut.start,current.tick-1));};
 $("forward").onclick=()=>{if(allowed())seek(Math.min(cut.end,current.tick+1));};
 for(const id of ["in","out","uncut"])$(id).onclick=()=>{
  if(!allowed())return;
  stop();
  if(id==="uncut")cut.trim(cut.first,cut.through);
  else if(id==="in"&&current.tick<cut.end)cut.trim(current.tick,cut.end);
  else if(id==="out"&&current.tick>cut.start)cut.trim(cut.start,current.tick);
  controls();
 };
 function exportCut(video){
  if(!allowed())return;
  stop();
  const token=++generation,seed=current.options.seed,tick=video?cut.start:current.tick;
  busy(true);
  say(video?"Recording the cut locally without audio…":"Saving this frame…");
  function finish(error,blob){
   if(token!==generation)return;
   generation++;clearTimeout(expiry);recorder=null;freeze();
   try{
    if(error)throw error;
    if(!blob?.size)throw Error("Encoder returned no frames");
    if(!gate()||document.hidden)throw Error("Export interrupted");
    save(blob,video?videoFilename(seed,tick,blob.type):"frwf2-"+seed+"-tick-"+tick+".png");
    say(video?"Saved silent video.":"Saved PNG.");
   }catch(reason){say(reason.message);}
   finally{busy(false);if(cut&&gate()&&!document.hidden)render();}
  }
  expiry=setTimeout(()=>{if(token===generation){cancel("Export timed out");if(cut)render();}},65000);
  try{
   if(video){
    // Set the playback resolution before captureStream observes the canvas.
    playing=true;render(cut.start,true);
    if(token!==generation)return;
    recorder=recordCanvas(canvas(),{onDone:finish});play(true);
   }else{
    // Read in the same task, before the browser can discard the back buffer.
    render();
    if(token===generation)canvas().toBlob(blob=>finish(null,blob),"image/png");
   }
  }catch(reason){finish(reason);}
 }
 $("photo").onclick=()=>exportCut(false);
 $("record").onclick=()=>exportCut(true);
 $("cancel-export").onclick=()=>{if(exporting){cancel();if(cut)render();}};
 return {open,close,stop,render,get current(){return current;},get playing(){return playing;},
  evidence:()=>cut?{from:cut.start,to:cut.end,verifiedThrough:cut.through,tick:current?.tick,
   event:mark?.n??null,angle:$("lens").value,orbit:options().orbit,rate:Number($("rate").value)}:null};
}
