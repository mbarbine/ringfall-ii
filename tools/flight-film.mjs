// tools/flight-film.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs';
import assert from 'node:assert/strict';
import {flightSequence} from './flight-sequence.js';

// Draw every fixed tick. Keep the normal director live between frames.
// Local slow motion can be inspected against the recorded event rate in the viewer.
export async function flightFilm(page,out){
 const dir=out+'/flight';
 mkdirSync(dir,{recursive:true});
 for(const id of ['falling_cross','canyon_press','backspin_sweep','runway_kick']){
  const scenario='clean';
  const expected=flightSequence(id,{scenario});
  const {run,frames}=await page.evaluate(async({id,scenario,end})=>{
   const {flightSequence}=await import('/tools/flight-sequence.js');
   await arena.setCard(['chad','dale'],'dome');
   arena.snap=true;arena.poseTick=null;arena.lastShot=null;
   for(const actor of arena.actors){actor.transition.tick=-99;actor.lightRig=true}
   const frames=[];
   const run=flightSequence(id,{scenario,observe(m){
    if(m.tick>end)return;
    arena.draw(m,1/60);
    frames.push(arena.canvas.toDataURL('image/jpeg',.88));
   }});
   return {run,frames};
  },{id,scenario,end:expected.ready+8});
  assert.deepEqual(run,expected);
  assert.equal(frames.length,run.ready+8);
  const file=dir+'/'+id+'.mp4';
  const bytes=Buffer.concat(frames.map(src=>Buffer.from(src.split(',')[1],'base64')));
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','-','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-crf','20','-movflags','+faststart',file],{input:bytes});
  writeFileSync(dir+'/'+id+'.js','films.'+id+'="data:video/mp4;base64,'+
   readFileSync(file).toString('base64')+'";\n');
  unlinkSync(file);
  console.log(id,frames.length);
 }
}
