// Fresh, original calibration imagery. No retained fixture, player tape,
// external performer, soundtrack or projected coordinates enter the decoder.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {join} from 'node:path';
import {fittedActor,preload} from '../grip-continuity.mjs';
import {bakeDonor,stuntPair} from './guide.js';
import {finish} from './native.js';
import {simulate} from './episode.js';
import {digestFile} from './ingest.mjs';
import {paint} from './calibration-pixels.js';

export async function calibration(directory,seat=0,stereo=false){
  const ep=simulate({seat});
  await preload(stuntPair);
  const actors=stuntPair.map(fittedActor);
  let donor;
  try{donor=finish(bakeDonor(ep,actors));}finally{actors.forEach(a=>a.release());}
  const views=[];
  for(const yawRadians of (stereo?[.27,-.85]:[.27])){
    const path=join(directory,'calibration-'+views.length+'.mp4');
    const view={origin:[480,478],size:[960,540],pixelsPerMetre:137,leftSlot:0,yawRadians,
      anchors:Object.fromEntries(ep.marks.map(m=>[m.label,m.tick]))};
    const child=spawn('ffmpeg',['-v','error','-nostdin','-n','-f','rawvideo','-pix_fmt','rgb24','-s','960x540',
      '-r','60','-i','pipe:0','-an','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-crf','0',
      '-preset','ultrafast','-movflags','+faststart',path],{stdio:['pipe','ignore','inherit'],timeout:90000});
    const done=once(child,'close');
    child.stdin.on('error',()=>{});
    try{
      for(const frame of donor.frames){
        if(child.stdin.destroyed)throw Error('Calibration encoder unavailable.');
        if(!child.stdin.write(paint(view,frame.points)))await Promise.race([once(child.stdin,'drain'),done]);
      }
      child.stdin.end();
      if((await done)[0]!==0)throw Error('Calibration film failed.');
    }finally{if(child.exitCode===null)child.kill('SIGKILL');}
    views.push({...view,sha256:await digestFile(path)});
  }
  return {schema:1,seat,approach:true,rightsRef:'fresh-engine-calibration',scope:'review-practice-learning',
    expiresAt:new Date(Date.now()+11*3600000).toISOString(),views};
}
