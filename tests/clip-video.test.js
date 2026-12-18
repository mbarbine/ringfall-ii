// tests/clip-video.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {chooseVideoType,videoFilename,recordCanvas} from "../src/clip-video.js";
test("video type selection and filename reflect the supported encoder",()=>{
 assert.equal(chooseVideoType(t=>t==="video/webm"),"video/webm");
 assert.equal(chooseVideoType(()=>false),null);
 assert.equal(videoFilename(4,120,"video/mp4"),"frwf2-4-tick-120.mp4");
 assert.equal(videoFilename(4,120,"video/webm;codecs=vp9"),"frwf2-4-tick-120.webm");
});
class FakeRecorder extends EventTarget{
 static isTypeSupported(t){return t==="video/webm";}
 constructor(stream,{mimeType}){super();this.mimeType=mimeType;this.state="inactive";}
 start(){this.state="recording";}
 stop(){
  this.state="inactive";
  const event=new Event("dataavailable");event.data=new Blob(["frames"]);
  this.dispatchEvent(event);this.dispatchEvent(new Event("stop"));
 }
}
test("canvas capture saves only on explicit finish, releases tracks on cancel",()=>{
 let stopped=0,results=[];
 const canvas={captureStream:()=>({getTracks:()=>[{stop(){stopped++;}}]})};
 const config={Recorder:FakeRecorder,onDone:(err,blob)=>results.push({err,blob})};
 recordCanvas(canvas,config).finish();
 assert.equal(results[0].blob.size,6);assert.equal(stopped,1);
 recordCanvas(canvas,config).cancel();
 assert.ok(results[1].err);assert.equal(results[1].blob,null);assert.equal(stopped,2);
 recordCanvas(canvas,{...config,maxBytes:2}).finish();
 assert.ok(results[2].err);assert.equal(results[2].blob,null);assert.equal(stopped,3);
});
