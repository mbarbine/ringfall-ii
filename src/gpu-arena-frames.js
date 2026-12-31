// Browser-local, silent VP8 export. Time comes only from the verified
// edit. A slow display or encoder waits on the current tick, never skips.
import {filmWebM,frameTimeUs} from "./gpu-arena-webm.js";

export function canRenderFrames(host=globalThis){
 return typeof host.VideoEncoder==="function"&&typeof host.VideoFrame==="function"&&
  typeof host.VideoEncoder.isConfigSupported==="function";
}

export function recordFrames(canvas,{start,end,rate,render,active,onDone,host=globalThis}){
 if(!canRenderFrames(host))throw Error("Frame export unavailable. Try Save silent video.");
 if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(end)||end<=start||end-start>480||
    ![.25,.5,1].includes(rate))throw Error("Invalid replay interval");
 const {width,height}=canvas,count=end-start+1,fps=60*rate;
 const video=filmWebM({width,height,fps,count});
 const config={codec:"vp8",width,height,framerate:fps,latencyMode:"quality",
  bitrate:Math.min(16000000,Math.round(fps*Math.max(64000,width*height*.14)))};
 let encoder=null,handle=null,closed=false,index=0;
 function endJob(error,blob){
  if(closed)return;
  closed=true;
  if(handle!==null)host.cancelAnimationFrame(handle);
  if(encoder&&encoder.state!=="closed")encoder.close();
  encoder=null;
  onDone(error,blob);
 }
 const fail=error=>endJob(error instanceof Error?error:Error("Frame encoder stopped"));
 function check(){
  if(!active())throw Error("Frame export interrupted");
  if(canvas.width!==width||canvas.height!==height)throw Error("Canvas size changed. Render again.");
 }
 function output(chunk){
  if(closed)return;
  try{video.append(chunk);}catch(error){fail(error);}
 }
 function encode(){
  handle=null;
  if(closed)return;
  try{
   check();
   if(encoder.encodeQueueSize>=3){handle=host.requestAnimationFrame(encode);return;}
   const cut=render(start+index,index+1,count);
   if(closed)return;
   check();
   const timestamp=frameTimeUs(index,fps),duration=frameTimeUs(index+1,fps)-timestamp;
   // Capture before the browser presents and can discard the back buffer.
   const frame=new host.VideoFrame(canvas,{timestamp,duration});
   try{encoder.encode(frame,{keyFrame:!!cut||index%(2*fps)===0});}
   finally{frame.close();}
   if(closed)return;
   if(++index<count){handle=host.requestAnimationFrame(encode);return;}
   encoder.flush().then(()=>{
    if(closed)return;
    check();
    endJob(null,video.finish());
   }).catch(fail);
  }catch(error){fail(error);}
 }
 async function begin(){
  const supported=await host.VideoEncoder.isConfigSupported(config);
  if(closed)return;
  check();
  if(!supported.supported)throw Error("VP8 unavailable at this size. Try Save silent video.");
  encoder=new host.VideoEncoder({output,error:fail});
  encoder.configure(config);
  if(!closed)handle=host.requestAnimationFrame(encode);
 }
 begin().catch(fail);
 return {cancel(reason="Export cancelled"){fail(Error(reason));}};
}
