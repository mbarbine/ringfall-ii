// tools/capture-continuity.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs';
import assert from 'node:assert/strict';
import {continuitySequence,returns,targets} from './continuity-sequence.js';

function landmarks(run){
 const hit=run.events.find(e=>e.result==='hit').t;
 const lift=run.events.find(e=>e.type==='lift')?.t??run.reply;
 const crash=run.events.find(e=>e.type==='break')?.t;
 const sweep=run.id==='return_sweep_kick';
 const times=[lift-1,lift+2,hit-1,hit,hit+1,hit+4,hit+10,run.done];
 if(crash)times.push(crash-1,crash,hit+20,lift+13);
 if(hit-lift>20)times.push(lift+7,lift+10,lift+11,lift+16,hit-9,run.done-16);
 if(sweep)times.push(hit+5,hit+6,hit+7,hit+8,hit+9,hit+15);
 return [...new Set(times)].sort((a,b)=>a-b);
}
export async function captureContinuity(page,out,film){
 const dir=out+'/continuity';
 mkdirSync(dir,{recursive:true});
 const before=process.argv.includes('--baseline');
 const ids=['atlas','chelsea'];
 const cases=[['tide_side_toss',{ids:['sonny','wrecking_ball'],slot:1}],
  ['return_sweep_kick',{ids}],['check_hook',{ids}],['table',{}],['steps',{}],
  ['rail',{ids,slot:1},true],['chair',{ids:['chelsea','wrecking_ball']},true]];
 if(!before&&!film){
  for(const id of returns)for(const slot of [0,1]){
   if(!slot&&cases.some(c=>c[0]===id&&c[1].ids===ids))continue;
   cases.push([id,{ids,slot}]);
  }
  cases.push(['return_sweep_kick',{ids,worn:true}]);
  for(const id of targets)if(!cases.some(c=>c[0]===id))cases.push([id,{}]);
  for(const i of [0,1,2,3,4])cases.push([...cases[i],true]);
 }
 const index=[];
 let card='',arenaCinema=false;
 for(const [i,[id,opts,cinema=false]] of cases.entries()){
  if(film&&![0,1,3].includes(i))continue;
  if(!film&&!before&&process.env.CONTINUITY_ONLY && !process.env.CONTINUITY_ONLY.split(',').includes(id)){
   const name='angle-'+i+'.js',text=readFileSync(dir+'/'+name,'utf8');
   const view=JSON.parse(text.slice(text.indexOf('(')+1,text.lastIndexOf(')')));
   assert.deepEqual(view.run,continuitySequence(id,opts));
   assert.equal(cinema,view.cinema);
   index.push({id,opts,cinema,name,frames:view.frames.length});
   continue;
  }
  if(!cinema&&arenaCinema){
   await page.evaluate(()=>arena.configure('performance',false));arenaCinema=false;
  }
  if(cinema)arenaCinema=true;
  const expected=continuitySequence(id,opts);
  if(film||card!==expected.ids.join('/')){
   await page.evaluate(ids=>arena.setCard(ids,'dome').then(()=>null),expected.ids);
   card=expected.ids.join('/');
  }
  const ticks=film?Array.from({length:Math.min(expected.done+6,expected.events.at(-1).t+34)-(expected.reply??22)+7},(_,j)=>j+(expected.reply??22)-6):cinema?
    (id==='rail'?[54,58,59,65,66,68,69,73]:id==='chair'?[24,25,26,27,40,68,69,74]:
     [expected.events.at(-1).t,expected.events.at(-1).t+5]):landmarks(expected);
  const result=await page.evaluate(async({id,opts,ticks,film,cinema})=>{
   const {continuitySequence}=await import('/tools/continuity-sequence.js');
   if(cinema&&arena.quality!=='cinema')arena.configure('cinema',false);
   for(const actor of arena.actors){actor.transition.tick=-99;actor.lightRig=!cinema}
   arena.snap=true;arena.poseTick=null;arena.lastShot=null;
   const frames=[];
   const run=continuitySequence(id,{...opts,observe(m,a,b){
    if(m.tick>ticks.at(-1))return;
    if(!ticks.includes(m.tick)){arena.poseOnDeck(m);return}
    for(const angle of cinema?['Ringside','Hard cam']:['Auto']){
     arena.angle=angle;
     if(!film)arena.snap=true;
     arena.draw(m,1/60);
     const points=arena.actors.flatMap(x=>['head','pelvis'].map(k=>{
      const v=x.bones[k].getWorldPosition(arena.camera.position.clone()).project(arena.camera);
      return Math.max(Math.abs(v.x),Math.abs(v.y));
     }));
     const surface=arena.actors[a.slot].surfaces[0];
     const ropes=(arena.ropes??[]).filter(r=>r.visible&&r.userData.flex?.loaded).length;
     frames.push({angle,tick:m.tick,owner:b.mode,receiver:a.mode,ropes,extent:+Math.max(...points).toFixed(3),
      wear:+Math.max(...surface.bruises.value.toArray(),...surface.headInjury.value.toArray()).toFixed(3),
      src:arena.canvas.toDataURL('image/jpeg',.86)});
    }
   }});
   return {run,frames,cinema};
  },{id,opts,ticks,film,cinema});
  assert.deepEqual(result.run,expected);
  assert.deepEqual(result.frames.map(f=>f.tick),cinema?ticks.flatMap(t=>[t,t]):ticks);
  console.log(i,id,result.frames.length,Math.max(...result.frames.map(f=>f.extent)));
  if(film){
   encode(dir,id,result.frames.map(f=>f.src));
   continue;
  }
  const name=(before?'before-':'angle-')+i+'.js';
  writeFileSync(dir+'/'+name,'continuityViews.push('+JSON.stringify(result)+');\n');
  index.push({id,opts,cinema,name,frames:result.frames.length});
 }
 if(!film)writeFileSync(dir+(before?'/before.json':'/index.json'),JSON.stringify(index,null,1)+'\n');
}
function encode(dir,id,frames){
  const file=dir+'/'+id+'.mp4';
  const bytes=Buffer.concat(frames.map(src=>Buffer.from(src.split(',')[1],'base64')));
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','-','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-crf','21','-movflags','+faststart',file],{input:bytes});
  writeFileSync(dir+'/'+id+'.js','continuityFilms.'+id+'="data:video/mp4;base64,'+
   readFileSync(file).toString('base64')+'";\n');
  unlinkSync(file);
}
