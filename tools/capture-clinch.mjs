// tools/capture-clinch.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs';
import assert from 'node:assert/strict';
import {clinchSequence,calls} from './clinch-sequence.js';

function landmarks(run,film,cinema){
 const [first]=run.events;
 const hits=run.events.filter(e=>e.link&&e.type!=='throw').map(e=>e.t);
 const start=run.beats[0].t,release=run.free;
 if(film)return Array.from({length:release-start+16},(_,i)=>i+start-4);
 if(cinema)return [first.t,first.t+4];
 const ticks=[start-1,start,start+3,...hits.flatMap(t=>[t-1,t,t+1,t+4]),release-1,release,release+3];
 if(run.counter)ticks.push(release+12);
 else ticks.push(run.events.at(-1).t,run.done);
 return [...new Set(ticks)].sort((a,b)=>a-b);
}
// A foreground span should disappear after a breakaway, but never hide a
// genuine rebound. Exercise the latter with the existing running route.
async function checkRebound(page){
 const loaded=await page.evaluate(async()=>{
  const {exchangeSequence}=await import('/tools/exchange-sequence.js');
  await arena.setCard(['chad','dale'],'dome');
  arena.angle='Auto';arena.snap=true;
  let loaded=0;
  exchangeSequence('clothesline',{observe(m){
   const contact=m.events.find(e=>e.t===m.tick&&e.contact?.kind==='rebound')?.contact;
   if(!contact)return;
   arena.draw(m,1/60);
   for(const rope of arena.ropes){
    const edge=rope.position.x?'x':'z';
    if(Math.abs(rope.position[edge]-contact[edge])>=.6)continue;
    if(!rope.loadedEdge||!rope.visible)throw Error('Rebound hidden at '+m.tick);
    loaded++;
   }
  }});
  return loaded;
 });
 assert.ok(loaded>=3,'Missing visible rebound edge');
}
export async function captureClinch(page,out,film){
 const dir=out+'/clinch';
 mkdirSync(dir,{recursive:true});
 const before=process.argv.includes('--baseline');
 const cases=Object.keys(calls).map(id=>[id,{}]);
 if(film)cases[3][1]={sequence:['punch','kick','headbutt']};
 if(!film){
  for(const id in calls)cases.push([id,{block:true,reply:cases.length%2?'reverse':'escape',delay:8}]);
  cases.push(['short_hook',{sequence:['punch','kick','headbutt']}]);
  if(!before)for(const i of [0,1,2,9,11,13,15,24])cases.push([...cases[i],true]);
  cases.push(['tie_knee',{ids:['chelsea','thomas'],slot:1}]);
  // Compare both sides of the size mismatch and give every strike a wide view.
  if(!before)for(const i of [35,3,4,5,6,7,8,10,12])cases.push([...cases[i],true]);
 }
 const index=[];
 let card='',arenaCinema=false;
 for(const [i,[id,opts,cinema=false]] of cases.entries()){
  if(before&&![0,1,2,3,4,9,11,12,13,14,15,24,27].includes(i))continue;
  if(film&&![0,2,3].includes(i))continue;
  if(!film&&!before&&process.env.CLINCH_ONLY && !process.env.CLINCH_ONLY.split(',').includes(id)){
   const name='angle-'+i+'.js',text=readFileSync(dir+'/'+name,'utf8');
   const view=JSON.parse(text.slice(text.indexOf('(')+1,text.lastIndexOf(')')));
   assert.deepEqual(view.run,clinchSequence(id,opts));
   assert.equal(cinema,view.cinema);
   index.push({id,opts,cinema,name,frames:view.frames.length});
   continue;
  }
  if(!cinema&&arenaCinema){
   await page.evaluate(()=>arena.configure('performance',false));arenaCinema=false;
  }
  if(cinema)arenaCinema=true;
  const expected=clinchSequence(id,opts);
  if(film||card!==expected.ids.join('/')){
   await page.evaluate(ids=>arena.setCard(ids,'dome').then(()=>null),expected.ids);
   card=expected.ids.join('/');
  }
  const ticks=landmarks(expected,film,cinema);
  const result=await page.evaluate(async({id,opts,ticks,film,cinema,baseline})=>{
   const {clinchSequence}=await import('/tools/clinch-sequence.js');
   if(cinema&&arena.quality!=='cinema')arena.configure('cinema',false);
   for(const actor of arena.actors){actor.transition.tick=-99;actor.lightRig=!cinema}
   arena.snap=true;arena.poseTick=null;arena.lastShot=null;
   const frames=[];
   const run=clinchSequence(id,{...opts,observe(m,a,b){
    if(m.tick>ticks.at(-1))return;
    if(!ticks.includes(m.tick)){arena.poseOnDeck(m);return}
    const angles=cinema?['Ringside','Hard cam']:['Auto'];
    if(cinema&&opts.slot===1)angles.push('Corner','Apron','Crane');
    for(const angle of angles){
     arena.angle=angle;
     if(!film)arena.snap=true;
     arena.draw(m,1/60);
     const points=arena.actors.flatMap(x=>['head','pelvis'].map(k=>{
      const v=x.bones[k].getWorldPosition(arena.camera.position.clone()).project(arena.camera);
      return Math.max(Math.abs(v.x),Math.abs(v.y));
     }));
     const surface=arena.actors[a.slot].surfaces[0];
     const ropes=(arena.ropes??[]).filter(r=>r.visible&&r.userData.flex?.loaded).length;
     if(!baseline&&(b.inside||opts.block)&&arena.ropes.some(rope=>{
      const edge=rope.position.x?'x':'z',plane=rope.position[edge];
      return rope.visible&&!rope.loadedEdge&&(arena.camera.position[edge]-plane)*(arena.target[edge]-plane)<0;
     }))throw Error('Unloaded foreground rope at '+id+' tick '+m.tick);
     frames.push({angle,tick:m.tick,owner:b.mode,receiver:a.mode,ropes,extent:+Math.max(...points).toFixed(3),
      wear:+Math.max(...surface.bruises.value.toArray(),...surface.headInjury.value.toArray()).toFixed(3),
      src:arena.canvas.toDataURL('image/jpeg',.86)});
    }
   }});
   return {run,frames,cinema};
  },{id,opts,ticks,film,cinema,baseline:before});
  assert.deepEqual(result.run,expected);
  assert.deepEqual(result.frames.map(f=>f.tick),cinema?ticks.flatMap(t=>Array(opts.slot===1?5:2).fill(t)):ticks);
  console.log(i,id,result.frames.length,Math.max(...result.frames.map(f=>f.extent)));
  if(film){
   encode(dir,id,result.frames.map(f=>f.src));
   continue;
  }
  const name=(before?'before-':'angle-')+i+'.js';
  writeFileSync(dir+'/'+name,'clinchViews.push('+JSON.stringify(result)+');\n');
  index.push({id,opts,cinema,name,frames:result.frames.length});
 }
 if(!film&&!before)await checkRebound(page);
 if(!film)writeFileSync(dir+(before?'/before.json':'/index.json'),JSON.stringify(index,null,1)+'\n');
}
function encode(dir,id,frames){
  const file=dir+'/'+id+'.mp4';
  const bytes=Buffer.concat(frames.map(src=>Buffer.from(src.split(',')[1],'base64')));
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','-','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-crf','21','-movflags','+faststart',file],{input:bytes});
  writeFileSync(dir+'/'+id+'.js','clinchFilms.'+id+'="data:video/mp4;base64,'+
   readFileSync(file).toString('base64')+'";\n');
  unlinkSync(file);
}
