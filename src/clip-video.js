// src/clip-video.js
// Browser-local canvas capture. No microphone, external storage or authority writes.
export function chooseVideoType(supported,withAudio=false){
 const types=withAudio?["video/mp4;codecs=avc1.42001E,mp4a.40.2","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm","video/mp4"]:
 ["video/mp4;codecs=avc1.42001E","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm","video/mp4"];
 return types.find(type=>supported(type))??null;
}
export function videoFilename(seed,tick,type){
 const n=Number.isSafeInteger(seed)&&seed>=0?seed:0,at=Number.isSafeInteger(tick)&&tick>=0?tick:0;
 return "frwf2-"+n+"-tick-"+at+(type.startsWith("video/mp4")?".mp4":".webm");
}
const FINALIZATION_TIMEOUT_MS=30_000;
export function recordCanvas(canvas,{Recorder=globalThis.MediaRecorder,maxBytes=64*1024*1024,audioTracks=[],onDone}={}){
 if(!Number.isSafeInteger(maxBytes)||maxBytes<=0)throw Error("Invalid video size limit");
 if(typeof Recorder!=="function"||typeof canvas?.captureStream!=="function")throw Error("Video capture unavailable");
 const mimeType=chooseVideoType(type=>Recorder.isTypeSupported(type),audioTracks.length>0);
 if(!mimeType)throw Error("No supported video encoder");
 const stream=canvas.captureStream(30);
 let recorder,bytes=0,parts=[],outcome=null,closed=false,finalizationTimer=null,finalizationDeadline=null;
 // Own captured and cloned tracks even if stream admission fails or membership changes.
 const ownedTracks=new Set(stream.getTracks());
 const release=()=>{
  let failure=null;
  // A failed stop must not prevent release of the remaining owned tracks.
  for(const track of ownedTracks){
   try{track.stop();}catch(cause){failure??=Error("Video track cleanup failed",{cause});}
  }
  ownedTracks.clear();return failure;
 };
 const settle=(error,blob=null)=>{
  if(closed)return;
  closed=true;clearTimeout(finalizationTimer);finalizationTimer=null;finalizationDeadline=null;
  const cleanupError=release();parts=[];
  const failure=error??cleanupError;onDone?.(failure,failure?null:blob);
 };
 // A delayed timer must not allow an already-expired export to publish.
 const expireIfOverdue=()=>{
  if(finalizationDeadline===null||Date.now()<finalizationDeadline.wall&&performance.now()<finalizationDeadline.monotonic)return false;
  settle(Error("Video finalization timed out"));return true;
 };
 const stop=(save,error)=>{
  if(closed)return;
  if(outcome){
   if(save&&expireIfOverdue())return;
   if(outcome.save&&!save){outcome={save:false,error};settle(error);}
   return;
  }
  outcome={save,error};
  if(recorder?.state!=="inactive"){
   if(save){
    finalizationDeadline={wall:Date.now()+FINALIZATION_TIMEOUT_MS,monotonic:performance.now()+FINALIZATION_TIMEOUT_MS};
    finalizationTimer=setTimeout(()=>settle(Error("Video finalization timed out")),FINALIZATION_TIMEOUT_MS);
   }
   try{recorder.stop();}catch(e){settle(e);return;}
   // Discarded exports need no final bytes. Do not retain tracks or chunks
   // waiting for an encoder event that may be delayed or never delivered.
   if(!outcome.save)settle(outcome.error);
   else if(!closed)expireIfOverdue();
  }else settle(error??Error("Recording ended unexpectedly"));
 };
 try{
  for(const track of audioTracks){
   const clone=track.clone();
   ownedTracks.add(clone);
   stream.addTrack(clone);
  }
  recorder=new Recorder(stream,{mimeType,videoBitsPerSecond:6000000,...(audioTracks.length?{audioBitsPerSecond:128000}:{})});
  recorder.addEventListener("dataavailable",event=>{
   if(closed||outcome?.save===false||expireIfOverdue()||!event.data?.size)return;
   bytes+=event.data.size;
   if(bytes>maxBytes){parts=[];stop(false,Error("Video size limit exceeded"));return;}
   if(!outcome||outcome.save)parts.push(event.data);
  });
  recorder.addEventListener("error",event=>settle(outcome?.save===false?outcome.error:event.error??Error("Video encoder failed")));
  recorder.addEventListener("stop",()=>{
   if(closed||expireIfOverdue())return;
   if(outcome?.save&&bytes&&bytes<=maxBytes){
    let blob;
    // Assembly can fail under allocation pressure; retire capture before reporting failure.
    try{blob=new Blob(parts,{type:recorder.mimeType||mimeType});}catch(error){settle(error);return;}
    if(!expireIfOverdue())settle(null,blob);
   }else settle(outcome?.error??Error("Recording canceled"));
  });
  recorder.start(250);
 }catch(error){
  // Failed startup has no export owner; retire callbacks before cleanup.
  closed=true;parts=[];release();throw error;
 }
 return {finish:()=>stop(true),cancel:(reason="Recording canceled")=>stop(false,Error(reason))};
}
