// Shared bounded writer for synthetic rig footage. Never mix external media.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {chromium} from '@playwright/test';

export const launch=()=>chromium.launch({
  ...(process.env.FRWF_CHROMIUM?{executablePath:process.env.FRWF_CHROMIUM}:{}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
});

export async function silentClip(file,fps,render){
  const ffmpeg=spawn('ffmpeg',['-nostdin','-v','error','-n','-f','image2pipe','-framerate',String(fps),
    '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','14',
    '-g',fps===30?'8':'30','-movflags','+faststart',file],{stdio:['pipe','ignore','inherit']});
  const complete=once(ffmpeg,'close');
  let count=0,failure;
  ffmpeg.stdin.on('error',e=>{failure=e;});
  try{
    await render(async base64=>{
      if(failure)throw failure;
      if(!ffmpeg.stdin.write(Buffer.from(base64,'base64')))await once(ffmpeg.stdin,'drain');
      count++;
    });
  }finally{
    ffmpeg.stdin.end();
    if((await complete)[0]!==0||failure)throw Error('Silent preview encoding failed.');
  }
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',file]));
  assert.equal(probe.streams.length,1);
  const [stream]=probe.streams;
  assert.equal(stream.codec_type,'video');assert.equal(stream.r_frame_rate,fps+'/1');
  assert.equal(Number(stream.nb_read_frames),count);
  // A valid H.264 stream can still be a lost WebGL context. Inspect all
  // decoded pictures including the final one before accepting a film.
  const stats=execFileSync('ffmpeg',['-nostdin','-v','error','-i',file,'-vf',
    'scale=96:54,signalstats,metadata=print:key=lavfi.signalstats.YHIGH:file=-',
    '-f','null','-'],{encoding:'utf8'});
  const highs=Array.from(stats.matchAll(/lavfi.signalstats.YHIGH=(\d+)/g),m=>Number(m[1]));
  assert.equal(highs.length,count);assert.ok(highs.every(v=>v>30),'blank rendered frame');
  const hash=createHash('sha256');
  for await(const part of createReadStream(file))hash.update(part);
  return {frames:count,fps,minimumYHigh:Math.min(...highs),width:stream.width,height:stream.height,sha256:hash.digest('hex')};
}
