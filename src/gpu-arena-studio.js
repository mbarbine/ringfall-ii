import {recordCanvas,chooseVideoType,videoFilename} from "./clip-video.js";

import {recordFrames,canRenderFrames} from "./gpu-arena-frames.js";
import {cameraTrack,maxShots,sameCamera} from "./gpu-arena-cuts.js";

// Camera controls edit the shot under the playhead. Trimming or changing
// the highlighted exchange never edits the stored sequence.
function shotControls($,time){
 let dirty=true,selected=null,visible=[];
 const picker=$("shot-list"),strip=$("shot-strip"),lens=$("lens");
 const name=angle=>Array.from(lens.options).find(o=>o.value===angle).textContent;
 return {
  invalidate(){dirty=true;},
  clear(){
   dirty=true;visible=[];selected=null;
   picker.replaceChildren();strip.replaceChildren();strip.hidden=true;
   $("shot-editor").open=false;
  },
  update(track,cut,tick){
   const active=track.at(tick);
   const trimmed=!visible.length||visible[0].start!==cut.start||visible.at(-1).end!==cut.end;
   if(dirty||trimmed){
    visible=track.visible(cut.start,cut.end);
    const choices=[],bars=[];
    for(const [j,segment] of visible.entries()){
     const option=document.createElement("option");
     option.value=segment.start;
     option.textContent=(j+1)+" · "+time(segment.start)+" · "+name(segment.angle);
     choices.push(option);
     const bar=document.createElement("span");
     bar.style.flexGrow=segment.end-segment.start+1;
     bars.push(bar);
    }
    picker.replaceChildren(...choices);strip.replaceChildren(...bars);
    strip.hidden=visible.length===1;
    const count=visible.length<track.size?visible.length+" of "+track.size:String(track.size);
    $("shot-count").textContent=count+(track.size===1?" shot":" shots");
    selected=null;dirty=false;
   }
   if(selected!==active){
    selected=active;
    lens.value=active.angle;
    if(active.orbit)for(const [key,value] of Object.entries(active.orbit))$(key).value=value;
    const index=visible.findIndex(c=>c.tick===active.tick);
    picker.selectedIndex=index;
    Array.from(strip.children).forEach((bar,i)=>bar.classList.toggle("current",i===index));
    $("join-shot").disabled=index<1;
    $("orbit").hidden=active.angle!=="orbit";
   }
   $("split-shot").disabled=track.size>=maxShots||tick<=cut.start||tick>=cut.end||tick===active.tick;
   $("undo-shot").disabled=!track.canUndo;
  }
 };
}

// No second simulation loop. Playback seeks the verified, in-memory cut.
// Live input, audio and the match clock remain suspended until Resume.
export function filmDesk({$,gate,submit,canvas,save,setBusy,failed}){
 let cut=null,mark=null,current=null,playing=false,handle=0;
 let recorder=null,exporting=false,generation=0,expiry=0;
 const say=text=>{$("film-status").textContent=text;};
 const allowed=()=>cut&&gate()&&!exporting;
 const time=tick=>Math.floor(tick/60)+"s "+String(tick%60).padStart(2,"0")+"f";
 const shots=shotControls($,time);
 let track=null,lastCamera=null,dragging=false;
 function options(view){
  const {angle,orbit}=view;
  // The full singles buffer still has two real camera subjects, including
  // the opening and a miss. Do not manufacture a highlight or event time.
  const subject=mark??{cameraPair:[0,1]};
  return {review:{...subject,freeze:true,reviewAngle:orbit?1:Number(angle)},playing,
   orbit,detail:angle==="4",cameraCut:lastCamera!==null&&!sameCamera(lastCamera,view)};
 }
 function controls(){
  const tick=current.tick;
  $("scrub").min=cut.start;$("scrub").max=cut.end;$("scrub").value=tick;
  $("scrub").setAttribute("aria-valuetext",time(tick));
  $("timecode").textContent=time(tick)+" · "+cut.start+"–"+cut.end+" / 60";
  $("back").disabled=tick===cut.start;$("forward").disabled=tick===cut.end;
  $("in").disabled=tick>=cut.end;$("out").disabled=tick<=cut.start;
  shots.update(track,cut,tick);
  $("play").textContent=playing?"Stop":"Play cut";
 }
 function freeze(){
  cancelAnimationFrame(handle);handle=0;playing=false;
 }
 function busy(value){
  exporting=value;
  $("edit").disabled=value;
  $("cancel-export").hidden=!value;
  if(!value)$("frame-progress").hidden=true;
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
   const active=track.at(tick),view=options(active);
   if(discontinuous)view.review.frames=cut.warmup(tick);
   if(!current||current.tick!==tick)current=cut.seek(tick);
   submit(current,{...view,reset});
   lastCamera=active;
   controls();
  }catch(error){cancel();failed(error);}
 }
 function stop(){
  const active=playing;
  cancel();
  if(active&&cut&&gate()&&!document.hidden)render();
 }
 function choose(){
  dragging=false;freeze();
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
  track=cameraTrack(cut);shots.clear();
  lastCamera=null;dragging=false;
  for(const key of ["yaw","tilt","distance"])$(key).value=$(key).defaultValue;
  $("film").hidden=false;$("controls").hidden=true;
  const options=cut.marks.map(e=>{
   const o=document.createElement("option");o.value=e.n;o.textContent=time(e.t)+" · "+(e.label??e.type);return o;
  });
  const all=document.createElement("option");all.value="";all.textContent="Full buffer";
  $("highlight").replaceChildren(all,...options);
  $("highlight").value=String(cut.marks.at(-1)?.n??"");
  $("lens").value="1";
  $("frames-note").hidden=$("frames").hidden=!canRenderFrames();
  $("record").disabled=typeof MediaRecorder!=="function"||!canvas().captureStream||
   !chooseVideoType(type=>MediaRecorder.isTypeSupported(type));
  say("Verified through tick "+cut.through+". The live clock stays paused.");
  choose();
 }
 function close(){
  cancel();cut=mark=current=track=lastCamera=null;
  shots.clear();dragging=false;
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
   const target=Math.min(cut.end,start+Math.floor(Math.max(0,now-epoch)*.06*speed));
   const tick=track.advance(current.tick,Math.max(current.tick,target));
   if(tick!==current.tick)render(tick);
   if(!playing)return;
   if(tick===cut.end){
    freeze();controls();
    if(recorder)recorder.finish();else render();
   }else handle=requestAnimationFrame(advance);
  }
  if(playing)handle=requestAnimationFrame(advance);
 }
 function seek(tick){if(allowed()){dragging=false;freeze();render(tick);}}
 $("play").onclick=()=>{if(allowed()){if(playing)stop();else play();}};
 $("highlight").onchange=()=>{if(allowed())choose();};
 function editCamera(action){
  if(!allowed())return;
  freeze();
  const tick=current.tick;
  let changed=false;
  if(action==="split"){
   if(tick>cut.start&&tick<cut.end)changed=track.split(tick);
  }else if(action==="join"){
   if(track.at(tick).tick>cut.start)changed=track.join(tick);
  }else if(action==="undo")changed=track.undo();
  else{
   changed=track.set(tick,$("lens").value,
    {yaw:Number($("yaw").value),tilt:Number($("tilt").value),distance:Number($("distance").value)},
    action==="drag"&&dragging);
  }
  dragging=action==="drag"&&(dragging||changed);
  if(changed)shots.invalidate();
  render();
  if(!cut||!changed)return;
  if(action==="split"){
   say("New shot at "+time(tick)+". Choose its replay camera.");
   $("lens").focus();
  }else if(action==="join"||action==="undo"){
   say(action==="join"?"Previous shot extended.":"Camera edit undone.");
   $("shot-list").focus();
  }
 }
 $("lens").onchange=()=>editCamera("camera");
 $("rate").onchange=()=>{if(allowed())stop();};
 $("shot-list").onchange=()=>seek(Number($("shot-list").value));
 for(const action of ["split","join","undo"])$(action+"-shot").onclick=()=>editCamera(action);
 for(const id of ["yaw","tilt","distance"]){
  $(id).oninput=()=>editCamera("drag");
  $(id).onchange=()=>{dragging=false;};
 }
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
 function exportCut(video,exact=false){
  if(!allowed())return;
  stop();
  const token=++generation,seed=current.options.seed,tick=video?cut.start:current.tick;
  busy(true);
  const count=cut.end-cut.start+1;
  say(exact?"Preparing "+count+" frames…":video?"Recording the cut locally without audio…":"Saving this frame…");
  function finish(error,blob){
   if(token!==generation)return;
   generation++;clearTimeout(expiry);recorder=null;freeze();
   try{
    if(error)throw error;
    if(!blob?.size)throw Error("Encoder returned no frames");
    if(!gate()||document.hidden)throw Error("Export interrupted");
    const file=video?videoFilename(seed,tick,blob.type):"frwf2-"+seed+"-tick-"+tick+".png";
    save(blob,exact?file.replace(/\.webm$/,"-"+count+"-frames.webm"):file);
    say(exact?"Saved all "+count+" frames as silent WebM.":video?"Saved silent video.":"Saved PNG.");
   }catch(reason){say(reason.message);}
   finally{busy(false);if(cut&&gate()&&!document.hidden)render();}
  }
  expiry=setTimeout(()=>{if(token===generation){cancel("Export timed out");if(cut)render();}},exact?180000:65000);
  try{
   if(video){
    // Both encoders use the playback resolution. Still export can be larger.
    playing=true;render(cut.start,true);
    if(token!==generation)return;
    if(exact){
     const progress=$("frame-progress");
     progress.max=count;progress.value=0;progress.hidden=false;
     recorder=recordFrames(canvas(),{start:cut.start,end:cut.end,rate:Number($("rate").value),
      active:()=>token===generation&&gate()&&!document.hidden,
      render:(tick,n)=>{
       render(tick);
       if(token!==generation)return false;
       progress.value=n;
       if(n===1)say("Rendering every tick. Keep this tab visible.");
       if(n===count)say("Finishing video…");
       return track.at(tick).tick===tick;
      },onDone:finish});
    }else{
     recorder=recordCanvas(canvas(),{onDone:finish});play(true);
    }
   }else{
    // Read in the same task, before the browser can discard the back buffer.
    render();
    if(token===generation)canvas().toBlob(blob=>finish(null,blob),"image/png");
   }
  }catch(reason){finish(reason);}
 }
 $("photo").onclick=()=>exportCut(false);
 $("record").onclick=()=>exportCut(true);
 $("frames").onclick=()=>exportCut(true,true);
 $("cancel-export").onclick=()=>{if(exporting){cancel();if(cut)render();}};
 return {open,close,stop,render,get current(){return current;},get playing(){return playing;},
  evidence:()=>cut?{from:cut.start,to:cut.end,verifiedThrough:cut.through,tick:current?.tick,
   event:mark?.n??null,angle:lastCamera?.angle,orbit:lastCamera?.orbit,rate:Number($("rate").value),
   shots:track.visible(cut.start,cut.end)}:null};
}
