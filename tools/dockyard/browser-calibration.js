// One silent, in-memory calibration shot. WebCodecs does the encoding and
// decoding. The WebM writer accepts only local VP8 chunks from this session.
// No container parser or video model is loaded into ordinary gameplay.
import {paint,detectMarkers,calibrationI420} from './calibration-pixels.js';
import {trackPair} from './tracking.js';
import {reconstruct} from './reconstruct.js';
import {encodeTake,decodeTake} from './take.js';

const encoder=new TextEncoder();
const bytes=(v,n=1)=>Uint8Array.from({length:n},(_,i)=>Math.floor(v/256**(n-i-1))&255);
const hash=async buffer=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),
  x=>x.toString(16).padStart(2,'0')).join('');

function element(id,...payload){
  const data=new Blob(payload);
  if(data.size>=0xfffffe)throw Error('Synthetic film exceeds 16 MiB.');
  const code=bytes(id,Math.ceil(Math.log2(id+1)/8));
  return new Blob([code,bytes(0x10000000|data.size,4),data]);
}

// EBML + WebM, millisecond timestamps. One cluster fits the whole drill.
export function webm(chunks){
  if(!chunks.length||chunks.length>421||chunks[0].type!=='key')throw Error('Incomplete VP8 film.');
  const header=element(0x1a45dfa3,element(0x4286,bytes(1)),element(0x42f7,bytes(1)),
    element(0x42f2,bytes(4)),element(0x42f3,bytes(8)),element(0x4282,'webm'),
    element(0x4287,bytes(4)),element(0x4285,bytes(2)));
  const duration=new DataView(new ArrayBuffer(8));
  duration.setFloat64(0,chunks.length*1000/60);
  const info=element(0x1549a966,element(0x2ad7b1,bytes(1000000,3)),element(0x4489,duration),
    element(0x4d80,'FRWF'),element(0x5741,'FRWF'));
  const video=element(0xe0,element(0xb0,bytes(960,2)),element(0xba,bytes(540,2)));
  const tracks=element(0x1654ae6b,element(0xae,element(0xd7,bytes(1)),element(0x73c5,bytes(1)),
    element(0x83,bytes(1)),element(0x86,'V_VP8'),element(0x23e383,bytes(16666667,4)),video));
  const blocks=chunks.map((c,i)=>{
    if(c.timestamp!==Math.round(i*1e6/60))throw Error('Non-contiguous VP8 output.');
    const data=new Uint8Array(c.byteLength);c.copyTo(data);
    return element(0xa3,bytes(0x81),bytes(Math.round(c.timestamp/1000),2),bytes(c.type==='key'?128:0),data);
  });
  const cluster=element(0x1f43b675,element(0xe7,bytes(0)),...blocks);
  return new Blob([header,element(0x18538067,info,tracks,cluster)],{type:'video/webm'});
}

const yieldFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
async function film(view,donor,progress,stage=null){
  const cfg={codec:'vp8',width:960,height:540,framerate:60,bitrate:14_000_000,latencyMode:'quality'};
  if(!(await VideoEncoder.isConfigSupported(cfg)).supported)throw Error('VP8 encoding unavailable.');
  const chunks=[],rows=[];
  let error;
  const failed=e=>{error=e;};
  const enc=new VideoEncoder({output:c=>chunks.push(c),error:failed});
  const canvas=document.createElement('canvas');
  canvas.width=960;canvas.height=540;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const dec=new VideoDecoder({error:failed,output:frame=>{
    try{
      if(frame.timestamp!==Math.round(rows.length*1e6/60))throw Error('Decoded PTS mismatch.');
      ctx.drawImage(frame,0,0);
      const pixels=ctx.getImageData(0,0,960,540).data;
      rows.push({pts:Math.round(frame.timestamp/1000)/1000,detections:detectMarkers(pixels,960,540)});
    }catch(e){failed(e);}finally{frame.close();}
  }});
  try{
    enc.configure(cfg);
    const planes=new Uint8Array(960*540*3/2);
    const colorSpace={matrix:'smpte170m',primaries:'bt709',transfer:'bt709',fullRange:false};
    for(const [i,sample] of donor.frames.entries()){
      const pixels=paint(view,sample.points,stage?.frame(sample.index));
      calibrationI420(pixels,960,540,planes);
      const frame=new VideoFrame(planes,{format:'I420',colorSpace,codedWidth:960,codedHeight:540,
        timestamp:Math.round(i*1e6/60),duration:16667});
      try{enc.encode(frame,{keyFrame:i%30===0});}finally{frame.close();}
      if(i%6===0||enc.encodeQueueSize>12){
        progress('Encoding the synthetic film',i,donor.frames.length);await yieldFrame();
      }
      if(error)throw error;
    }
    await enc.flush();
    const video=webm(chunks);
    dec.configure({codec:'vp8',codedWidth:960,codedHeight:540,colorSpace});
    for(const [i,chunk] of chunks.entries()){
      dec.decode(chunk);
      if(i%6===0||dec.decodeQueueSize>12){
        progress('Tracking markers in decoded frames',i,chunks.length);await yieldFrame();
      }
      if(error)throw error;
    }
    await dec.flush();
    if(error)throw error;
    if(rows.length!==donor.frames.length)throw Error('Synthetic film dropped frames.');
    return {video,rows};
  }finally{
    if(enc.state!=='closed')enc.close();
    if(dec.state!=='closed')dec.close();
    canvas.width=0;
  }
}

export async function makeSample(ep,revision,progress,{renderRigs=false}={}){
  const view={origin:[480,478],size:[960,540],pixelsPerMetre:137,leftSlot:0,yawRadians:.27,
    anchors:Object.fromEntries(ep.marks.map(m=>[m.label,m.tick]))};
  let stage,sample;
  try{
    if(renderRigs){
      progress('Preparing the camera and original wrestlers',0,1);
      const {calibrationStage}=await import('./calibration-stage.js');
      stage=await calibrationStage(ep,view);
    }
    sample=await film(view,ep.demoGuide,progress,stage);
  }finally{stage?.release();}
  const {video,rows}=sample;
  const sha256=await hash(await video.arrayBuffer());
  const camera={...view,sha256,frames:rows.length,firstPts:0};
  const frames=trackPair(rows,view,'calibration');
  const result=reconstruct(ep,[{hash:sha256,size:view.size,frames}],[camera]);
  const expiresAt=new Date(Date.now()+3600000).toISOString();
  const artifact=await encodeTake({schema:1,compiler:'dockyard-1.0.0',revision,action:'dockyard_powerslam',
    rules:39,hz:60,seat:ep.seat,approach:ep.approach,ids:ep.options.ids,count:frames.length,
    source:'engine-simulation',rightsRef:renderRigs?'browser-rig-calibration':'browser-calibration',scope:'review-practice',expiresAt,
    views:[camera],calibration:await hash(encoder.encode(JSON.stringify(camera))),corrections:null,review:'pending'},result.frames);
  return {video,artifact,take:await decodeTake(artifact,{source:sha256})};
}
