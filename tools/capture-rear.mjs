// tools/capture-rear.mjs
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs';
import {scenes,rearSequence,rearMoves} from './rear-sequence.js';

const beforeScenes=[0,1,2,3,4,5,7,8,15];
function reviewTicks(i,r,cinema){
 if(i===19)return [25,30,43,44,48,58,78,98,112,115,116,117,126,138,r.done-10,r.done];
 if(i===3)return [29,30,44,63,76,90,93,97];
 if(i===7)return [45,55,57,61,73,74,96,111,127,130,140].filter(t=>t<=r.done+4);
 if(i===6)return [42,45,54,57,58,59,60,65,70,r.done];
 const hit=r.hit,lift=r.launch?.t??r.events.find(e=>e.type==='lift').t;
 const split=r.events.find(e=>e.type==='break')?.t;
 if(cinema)return [lift+4,Math.round((lift+hit)/2),hit-5,hit,hit+6];
 const beats=r.events.filter(e=>e.link&&e.link<4).flatMap(e=>[e.t,e.t+4]);
 const ticks=[24,26,34,40,43,lift-1,lift,lift+5,Math.round((lift+hit)/2),hit-12,hit-6,
   hit-2,hit-1,hit,hit+1,hit+5,hit+12,r.done-12,r.done,...beats];
 if(split)ticks.push(split-1,split);
 if(i===20)ticks.push(49,58);
 if(i===9)ticks.push(44,50,57);
 return [...new Set(ticks)].sort((a,b)=>a-b);
}
export async function captureRear(page,out){
 const dir=out+'/rear',before=process.argv.includes('--baseline'),film=process.argv.includes('--rear-film');
 mkdirSync(dir,{recursive:true});
 const index=[];
 let card='',quality='';
 const jobs=[...scenes.keys()].map(i=>[i,false]);
 if(!before)for(const i of [0,1,2,4,5,8,9,11,15,17,18])jobs.push([i,true]);
 for(const [i,cinema] of jobs){
  if(before&&!beforeScenes.includes(i))continue;
  if(film&&(cinema||![1,2,4,11,20].includes(i)))continue;
  const name=(before?'before-':cinema?'wide-':'auto-')+i+'.js';
  if(process.env.REAR_ONLY&&!process.env.REAR_ONLY.split(',').includes(String(i))){
   const raw=readFileSync(dir+'/'+name,'utf8');
   const v=JSON.parse(raw.slice(raw.indexOf('(')+1,raw.lastIndexOf(')')));
   index.push({i,name,cinema,count:v.frames.length});continue;
  }
  const [label,j,config]=scenes[i],id=rearMoves[j];
  const opts={...config,policy:before?'entry-only-v3':'entry-only-v4'},expected=rearSequence(id,opts);
  const start=i===20?41:23;
  const ticks=film?Array.from({length:expected.hit+15-start},(_,n)=>n+start):reviewTicks(i,expected,cinema);
  const mode=cinema?'cinema':'performance';
  if(mode!==quality){await page.evaluate(q=>{arena.configure(q,false)},mode);quality=mode}
  if(card!==expected.ids.join('/')){
   await page.evaluate(ids=>arena.setCard(ids,'dome').then(()=>null),expected.ids);card=expected.ids.join('/');
  }
  const data=await page.evaluate(async({id,opts,cinema,ticks,film})=>{
   const {rearSequence}=await import('/tools/rear-sequence.js');
   for(const actor of arena.actors){actor.transition.tick=-99;actor.lightRig=!cinema}
   arena.snap=true;arena.poseTick=null;arena.lastShot=null;
   const frames=[];
   const run=rearSequence(id,{...opts,observe(m,b,a){
    if(m.tick>ticks.at(-1))return;
    if(!ticks.includes(m.tick)){arena.poseOnDeck(m);return}
    for(const angle of cinema?['Ringside','Hard cam']:['Auto']){
     if(!film)arena.snap=true;
     arena.angle=angle;arena.draw(m,1/60);
     const extent=arena.actors.flatMap(x=>['head','pelvis'].map(k=>{
      const v=x.bones[k].getWorldPosition(arena.camera.position.clone()).project(arena.camera);
      return Math.max(Math.abs(v.x),Math.abs(v.y));
     }));
     frames.push({tick:m.tick,angle,owner:a.mode,other:b.mode,move:a.action??b.action??a.inside?.id??null,
       extent:+Math.max(...extent).toFixed(3),src:arena.canvas.toDataURL('image/jpeg',.88)});
    }
   }});
   return {run,frames};
  },{id,opts,cinema,ticks,film});
  assert.equal(JSON.stringify(data.run),JSON.stringify(expected));
  assert.deepEqual(data.frames.map(f=>f.tick),cinema?ticks.flatMap(t=>[t,t]):ticks);
  const count=data.frames.length;
  console.log(name,label,count,Math.max(...data.frames.map(f=>f.extent)));
  if(film){
   const bytes=Buffer.concat(data.frames.map(f=>Buffer.from(f.src.split(',')[1],'base64')));
   const file=dir+'/clip-'+i+'.mp4';
   execFileSync('ffmpeg',['-loglevel','error','-f','image2pipe','-framerate','60','-vcodec','mjpeg',
    '-i','-','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-crf','19',
    '-movflags','+faststart','-y',file],{input:bytes});
   const mp4=readFileSync(file);
   unlinkSync(file);
   const clip={start,count,src:'data:video/mp4;base64,'+mp4.toString('base64')};
   writeFileSync(dir+'/clip-'+i+'.js','rearFilms['+i+']='+JSON.stringify(clip)+';\n');
   continue;
  }
  writeFileSync(dir+'/'+name,'rearViews.push('+JSON.stringify(data)+');\n');
  index.push({i,name,cinema,count});
 }
 if(!film)writeFileSync(dir+'/'+(before?'before':'index')+'.json',JSON.stringify(index,null,1)+'\n');
}
