// tools/ground-film.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs';
import assert from 'node:assert/strict';
import {groundSequence} from './ground-sequence.js';

// Draw every fixed tick. Keep the normal director live between frames.
// Local slow motion can be inspected against the recorded event rate in the viewer.
export async function groundFilm(page,out){
 const dir=out+'/ground';
 mkdirSync(dir,{recursive:true});
 for(const [id,scenario] of [['rolling_elbow','clean'],['mount','combo']]){
  const expected=groundSequence(id,{scenario});
  const {run,frames}=await page.evaluate(async({id,scenario,end})=>{
   const {groundSequence}=await import('/tools/ground-sequence.js');
   await arena.setCard(['chad','dale'],'dome');
   const frames=[];
   const run=groundSequence(id,{scenario,observe(m){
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
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','-','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-crf','17','-movflags','+faststart',file],{input:bytes});
  writeFileSync(dir+'/'+id+'.js','films.'+id+'="data:video/mp4;base64,'+
   readFileSync(file).toString('base64')+'";\n');
  unlinkSync(file);
  console.log(id,frames.length);
 }
}
