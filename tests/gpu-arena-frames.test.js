import test from "node:test";
import assert from "node:assert/strict";
import {filmWebM,frameTimeUs} from "../src/gpu-arena-webm.js";
import {canRenderFrames,recordFrames} from "../src/gpu-arena-frames.js";

// Synthetic headers only. Real browser playback is checked separately.
const dims={width:640,height:360},options={...dims,count:4,fps:30};
function sample(index,key=index===0,fps=30,bytes=null){
 const data=bytes??(key?[16,0,0,157,1,42,128,2,104,1,0]:[17,0,0,0]);
 return {type:key?"key":"delta",byteLength:data.length,
  timestamp:frameTimeUs(index,fps),copyTo(array){array.set(data);}};
}
function fields(buf,offset=0,end=buf.length){
 const rows=[];
 function read(integer){
  let n=buf[offset++],flag=128;
  assert.ok(n>0);
  while(!(n&flag))flag>>=1;
  if(!integer)n-=flag;
  while(flag<128){n=n*256+buf[offset++];flag*=2;}
  return n;
 }
 while(offset<end){
  const position=offset,id=read(true),size=read(false);
  assert.ok(offset+size<=end);
  const payload=buf.subarray(offset,offset+size);
  rows.push({id,position,payload,children:()=>fields(payload),value:()=>payload.readUIntBE(0,size)});
  offset+=size;
 }
 assert.equal(offset,end);
 return rows;
}
const get=(root,id)=>root.children().find(f=>f.id===id);
test("the WebM index points to each keyframe cluster and stamps every tick at the chosen speed",async()=>{
 for(const fps of [15,30,60]){
  const writer=filmWebM({...options,fps,count:481});
  const keys=[0,47,155,305,479];
  for(let i=0;i<481;i++)writer.append(sample(i,keys.includes(i),fps));
  const blob=writer.finish();
  assert.equal(blob.type,"video/webm");
  const [head,segment]=fields(Buffer.from(await blob.arrayBuffer()));
  assert.equal(get(head,0x4282).payload.toString(),"webm");
  assert.equal(segment.id,0x18538067);
  const [,info,tracks,cues,...clusters]=segment.children();
  assert.equal(get(info,0x2ad7b1).value(),1000000);
  assert.equal(get(info,0x4489).payload.readDoubleBE(),481*1000/fps);
  for(const item of get(segment,0x114d9b74).children()){
   const needle=get(item,0x53ab).value();
   assert.equal(get(item,0x53ac).value(),get(segment,needle).position);
  }
  assert.equal(tracks.children().length,1);
  const track=tracks.children()[0];
  assert.equal(get(track,0x83).value(),1);
  assert.equal(get(track,0x86).payload.toString(),"V_VP8");
  assert.equal(get(track,0x23e383).value(),Math.round(1e9/fps));
  assert.equal(get(get(track,0xe0),0xb0).value(),640);
  assert.equal(get(get(track,0xe0),0xba).value(),360);
  assert.equal(cues.children().length,keys.length);
  assert.equal(clusters.length,keys.length);
  let i=0;
  for(const [n,c] of clusters.entries()){
   const cue=cues.children()[n],at=get(c,0xe7).value();
   assert.equal(c.id,0x1f43b675);
   assert.equal(at,Math.round(keys[n]*1000/fps));
   assert.equal(get(cue,0xb3).value(),at);
   assert.equal(get(get(cue,0xb7),0xf1).value(),c.position);
   for(const block of c.children().slice(1)){
    assert.equal(block.id,0xa3);assert.equal(block.payload[0],129);
    assert.equal(block.payload.readInt16BE(1)+at,Math.round(i*1000/fps));
    assert.equal(block.payload[3],keys.includes(i)?128:0);
    i++;
   }
  }
  assert.equal(i,481);
  assert.throws(()=>writer.finish(),/Incomplete/);
 }
});

test("reject unsupported dimensions, wrong headers, non-display frames, missing ticks and oversize output",()=>{
 for(const bad of [{count:482},{fps:59},{width:0},{height:2161},{maxBytes:65*1024*1024}])
  assert.throws(()=>filmWebM({...options,...bad}),/Invalid/);
 const video=filmWebM(options);
 assert.throws(()=>video.append(sample(1,true)),/out-of-order/);
 assert.throws(()=>video.append(sample(0,false)),/Incomplete/);
 assert.throws(()=>video.append(sample(0,true,30,[16,0,0,157,1,42,128,2,0,0])),/size/);
 assert.throws(()=>video.append(sample(0,true,30,[0,0,0,157,1,42,128,2,104,1])),/displayed/);
 video.append(sample(0));
 assert.throws(()=>video.append(sample(0)),/out-of-order/);
 assert.throws(()=>video.finish(),/Incomplete/);
 assert.throws(()=>filmWebM({...options,maxBytes:9}).append(sample(0)),/size limit/);
 const tiny=filmWebM({...options,maxBytes:150});
 for(let i=0;i<4;i++)tiny.append(sample(i));
 assert.throws(()=>tiny.finish(),/size limit/);
});

async function setup({unsupported=false,skip=-1,throwAt=-1}={}){
 const state={closed:0,frames:0,queue:0,active:true,done:[],progress:[],samples:[],canvas:{...dims}};
 let next=null;
 const host={
  requestAnimationFrame(cb){assert.equal(next,null);next=cb;return 1;},
  cancelAnimationFrame(){next=null;},
  VideoFrame:class{
   constructor(canvas,{timestamp,duration}){this.timestamp=timestamp;this.duration=duration;}
   close(){state.frames++;}
  },
  VideoEncoder:class{
   static async isConfigSupported(config){state.config=config;return {supported:!unsupported};}
   constructor({output,error}){this.output=output;state.fail=error;}
   configure(){}
   get encodeQueueSize(){return state.queue;}
   encode(frame,{keyFrame}){
    const i=state.samples.length;
    if(i===throwAt)throw Error("Encoder failed");
    state.samples.push([frame.timestamp,frame.duration,keyFrame]);
    if(i!==skip)this.output(sample(i,keyFrame));
   }
   async flush(){}
   close(){state.closed++;}
  }
 };
 state.job=recordFrames(state.canvas,{start:40,end:43,rate:.5,host,
  active:()=>state.active,render:(tick,n,count)=>{state.progress.push([tick,n,count]);return tick===42;},
  onDone:(error,blob)=>state.done.push({error,blob})});
 state.step=async()=>{const fn=next;next=null;fn?.();await Promise.resolve();await Promise.resolve();};
 await Promise.resolve();
 return state;
}

test("backpressure waits, camera changes request keys and the last frame is flushed exactly once",async()=>{
 const s=await setup();
 s.queue=3;await s.step();await s.step();
 assert.equal(s.frames,0);s.queue=0;
 for(let i=0;i<6;i++)await s.step();
 assert.equal(s.config.framerate,30);
 assert.deepEqual(s.progress,[[40,1,4],[41,2,4],[42,3,4],[43,4,4]]);
 assert.deepEqual(s.samples,[[0,33333,true],[33333,33334,false],[66667,33333,true],[100000,33333,false]]);
 assert.equal(s.frames,4);assert.equal(s.closed,1);
 s.job.cancel();
 assert.equal(s.done.length,1);assert.equal(s.done[0].error,null);
 assert.ok(s.done[0].blob.size>0);
});

test("cancellation, resize, hidden page, unavailable codec and encoder losses leave no partial file",async()=>{
 assert.equal(canRenderFrames({}),false);
 for(const fault of ["cancel","resize","hidden","unsupported","drop","error","throw"]){
  const s=await setup({unsupported:fault==="unsupported",skip:fault==="drop"?1:-1,throwAt:fault==="throw"?1:-1});
  await s.step();
  if(fault==="cancel")s.job.cancel();
  if(fault==="resize")s.canvas.width++;
  if(fault==="hidden")s.active=false;
  if(fault==="error")s.fail(Error("device lost"));
  for(let i=0;i<6;i++)await s.step();
  s.job.cancel();
  assert.equal(s.done.length,1,fault);
  assert.ok(s.done[0].error,fault);assert.equal(s.done[0].blob,undefined);
  assert.equal(s.closed,Number(fault!=="unsupported"),fault);
  assert.equal(s.frames,s.progress.length,fault);
 }
});
