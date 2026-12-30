// Offline pilot only. Single, short local shots. No URLs, playlists, shell
// interpolation, external data references, audio, or file names in output.
import {spawn,execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,realpath} from 'node:fs/promises';
import {extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {detectMarkers} from './calibration-pixels.js';
import {trackPair} from './tracking.js';

const execute=promisify(execFile);
const limit=900;
const bounded=['-v','error','-max_alloc','67108864','-protocol_whitelist','file',
  '-format_whitelist','mov,matroska,webm','-threads','1','-max_pixels','8294400'];
export async function digestFile(path){
  const h=createHash('sha256');
  for await(const chunk of createReadStream(path))h.update(chunk);
  return h.digest('hex');
}
export function validateProbe({streams,frames},crop){
  if(streams?.length!==1||!Array.isArray(frames)||frames.length<2||frames.length>limit)
    throw Error('Select one shot of 2–900 decoded frames.');
  const {width:w,height:h,sample_aspect_ratio:aspect,codec_name:codec,side_data_list:side}=streams[0];
  const rotation=side?.find(s=>s.rotation!==undefined)?.rotation??0;
  if(!['h264','hevc','vp8','vp9','av1','png'].includes(codec)||rotation%90!==0||
     ![w,h].every(v=>Number.isInteger(v)&&v>=32&&v<=4096)||w*h>8294400||
     aspect&&aspect!=='1:1'&&aspect!=='N/A')throw Error('Require a supported square-pixel video up to UHD.');
  const size=rotation%180?[h,w]:[w,h];
  const [x,y,width,height]=crop??[0,0,...size];
  if(![x,y,width,height].every(Number.isSafeInteger)||x<0||y<0||width<32||height<32||
     x+width>size[0]||y+height>size[1])throw Error('Invalid display crop.');
  const scale=Math.min(1,960/Math.max(width,height));
  const raster=[width,height].map(v=>Math.round(v*scale));
  if(Math.min(...raster)<32)throw Error('Crop too narrow for joint analysis.');
  const pts=frames.map(f=>Number(f.best_effort_timestamp_time));
  if(pts.some((t,i)=>!Number.isFinite(t)||Math.abs(t)>1e7||i&&t<=pts[i-1]||
     frames[i].width!==w||frames[i].height!==h)||pts.at(-1)-pts[0]>15)
    throw Error('Shot requires strictly increasing PTS, fixed dimensions and at most 15 seconds.');
  return {size,crop:[x,y,width,height],raster,pts,codec};
}

// Coarse luma change and histogram shift. Discontinuities are review
// boundaries. Adjacent coordinates must never bridge a cut.
function luminance(frame,w,h,prev){
  const values=[],histogram=new Uint16Array(16);
  let change=0;
  for(let y=0;y<36;y++)for(let x=0;x<64;x++){
    const n=4*(Math.floor((y+.5)*h/36)*w+Math.floor((x+.5)*w/64));
    const v=(54*frame[n]+183*frame[n+1]+19*frame[n+2])>>8;
    histogram[v>>4]++;
    if(prev)change+=Math.abs(v-prev.values[values.length]);
    values.push(v);
  }
  const distance=prev?histogram.reduce((d,k,i)=>d+Math.abs(k-prev.histogram[i]),0)/(2*values.length):0;
  return {values,histogram,cut:change/values.length>18&&distance>.1};
}
function processStream(command,args,timeout){
  const child=spawn(command,args,{stdio:['pipe','pipe','pipe'],timeout,killSignal:'SIGKILL'});
  let message='';
  child.stderr.on('data',s=>{if(message.length<1024)message+=s;});
  child.stdin.on('error',()=>{}); // terminal status and frame count checked below
  const done=new Promise(resolve=>{
    child.once('error',()=>resolve(false));
    child.once('close',code=>resolve(code===0));
  });
  return {child,done,reason:()=>message.slice(0,400)};
}

export async function decodeShot(input,view,{method='vision',progress=()=>{},active=()=>true}={}){
  if(!['vision','calibration'].includes(method))throw Error('Unknown detector');
  if(!active())throw Error('Take expired.');
  const stat=await lstat(input);
  if(!stat.isFile()||stat.size>128*1024*1024||!stat.size||!['.mp4','.mov','.webm'].includes(extname(input).toLowerCase()))
    throw Error('Choose a regular MP4, MOV or WebM file up to 128 MiB.');
  const file=await realpath(input);
  const hash=await digestFile(file);
  if(view.sha256!==hash)throw Error('Video differs from the approved shot.');
  const info=await execute('ffprobe',[...bounded,'-select_streams','v:0','-read_intervals','%+#902',
    '-show_entries','stream=codec_name,width,height,sample_aspect_ratio:stream_side_data=rotation:frame=width,height,best_effort_timestamp_time',
    '-of','json','-i',file],{timeout:45000,maxBuffer:1024*1024,killSignal:'SIGKILL'});
  const probe=validateProbe(JSON.parse(info.stdout),view.crop);
  const {raster:[w,h],crop:[x,y,width,height],pts}=probe,bytes=w*h*4;
  if(method==='vision'&&process.platform!=='darwin')throw Error('Use the macOS Vision worker for human footage.');
  const worker=method==='vision'?processStream('/usr/bin/swift',
    [fileURLToPath(new URL('vision.swift',import.meta.url)),String(w),String(h)],300000):null;
  const reader=worker?createInterface({input:worker.child.stdout})[Symbol.asyncIterator]():null;
  const proc=processStream('ffmpeg',['-nostdin',...bounded,'-i',file,'-map','0:v:0','-an','-sn','-dn',
    '-vf',`format=rgba,crop=${width}:${height}:${x}:${y}:exact=1,scale=${w}:${h}`,
    '-frames:v',String(limit+1),'-fps_mode','passthrough','-pix_fmt','rgba','-f','rawvideo','pipe:1'],300000);
  const frame=Buffer.alloc(bytes),rows=[];
  let prev=null,offset=0;
  try{
    for await(const chunk of proc.child.stdout){
      let i=0;
      while(i<chunk.length){
        const n=Math.min(chunk.length-i,bytes-offset);
        chunk.copy(frame,offset,i,i+n);i+=n;offset+=n;
        if(offset!==bytes)continue;
        offset=0;
        const index=rows.length;
        if(index>=pts.length||!active())throw Error('Take expired or decoded frame count changed.');
        const signal=luminance(frame,w,h,prev);
        prev=signal;
        let detections;
        if(worker){
          if(!worker.child.stdin.write(frame))await Promise.race([once(worker.child.stdin,'drain'),worker.done]);
          const response=await reader.next();
          if(response.done)throw Error('Vision worker stopped. '+worker.reason());
          detections=JSON.parse(response.value);
        }else detections=detectMarkers(frame,w,h);
        for(const body of detections)for(const p of body)if(p){
          p[0]=x+p[0]*width/w;p[1]=y+p[1]*height/h;
        }
        rows.push({pts:pts[index],detections,cut:signal.cut||index>0&&pts[index]-pts[index-1]>.1});
        progress(index+1,pts.length);
      }
    }
    worker?.child.stdin.end();
    if(!await proc.done||worker&&!await worker.done||offset||rows.length!==pts.length||
       !active()||hash!==await digestFile(file))throw Error('Video changed, expired, truncated or decode failed.');
  }finally{
    for(const stream of [worker,proc])if(stream&&stream.child.exitCode===null)stream.child.kill('SIGKILL');
  }
  return {hash,method,...probe,frames:trackPair(rows,view,method)};
}
