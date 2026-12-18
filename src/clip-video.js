// src/clip-video.js
// Browser-local canvas capture. No microphone, external storage or authority writes.
export function chooseVideoType(supported){
 return ["video/mp4;codecs=avc1.42001E","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm","video/mp4"].find(type=>supported(type))??null;
}
export function videoFilename(seed,tick,type){
 const n=Number.isSafeInteger(seed)&&seed>=0?seed:0,at=Number.isSafeInteger(tick)&&tick>=0?tick:0;
 return "frwf2-"+n+"-tick-"+at+(type.startsWith("video/mp4")?".mp4":".webm");
}
export function recordCanvas(canvas,{Recorder=globalThis.MediaRecorder,maxBytes=64*1024*1024,onDone}={}){
 if(typeof Recorder!=="function"||typeof canvas?.captureStream!=="function")throw Error("Video capture unavailable");
 const mimeType=chooseVideoType(type=>Recorder.isTypeSupported(type));
 if(!mimeType)throw Error("No supported video encoder");
 const stream=canvas.captureStream(30);
 let recorder,bytes=0,parts=[],outcome=null,closed=false;
 const release=()=>{for(const track of stream.getTracks())track.stop();};
 const settle=(error,blob=null)=>{
  if(closed)return;
  closed=true;release();parts=[];onDone?.(error,blob);
 };
 const stop=(save,error)=>{
  if(closed||outcome)return;
  outcome={save,error};
  if(recorder?.state!=="inactive"){
   try{recorder.stop();}catch(e){settle(e);}
  }else settle(error??Error("Recording ended unexpectedly"));
 };
 try{
  recorder=new Recorder(stream,{mimeType,videoBitsPerSecond:6000000});
  recorder.addEventListener("dataavailable",event=>{
   if(closed||!event.data?.size)return;
   bytes+=event.data.size;
   if(bytes>maxBytes){parts=[];outcome={save:false,error:Error("Video size limit exceeded")};if(recorder.state!=="inactive")recorder.stop();return;}
   if(!outcome||outcome.save)parts.push(event.data);
  });
  recorder.addEventListener("error",event=>settle(event.error??Error("Video encoder failed")));
  recorder.addEventListener("stop",()=>{
   if(outcome?.save&&bytes&&bytes<=maxBytes)settle(null,new Blob(parts,{type:recorder.mimeType||mimeType}));
   else settle(outcome?.error??Error("Recording canceled"));
  });
  recorder.start(250);
 }catch(error){release();throw error;}
 return {finish:()=>stop(true),cancel:(reason="Recording canceled")=>stop(false,Error(reason))};
}
