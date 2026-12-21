// tools/capture-exchange.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs';
import assert from 'node:assert/strict';
import {exchangeSequence,paths,counters} from './exchange-sequence.js';

function landmarks(run){
 const [first,last]=run.events,rope=run.ropes[0],end=run.done;
 const times=[end+3];
 if(rope)times.push(rope-4,rope,rope+5,rope+12);
 if(first)times.push(run.press,first.t-2,first.t,first.t+4,first.t+11);
 if(last){
  const enter=run.actions[1].t;
  times.push(enter,Math.round((last.t+enter)/2),last.t-2,last.t,last.t+5,last.t+14);
  if(last.type==='throw')times.push(last.t+30,end-14);
 }
 return [...new Set(times)].sort((a,b)=>a-b);
}
export async function captureExchange(page,out,film){
 const dir=out+'/exchange';
 mkdirSync(dir,{recursive:true});
 const before=process.argv.includes('--baseline'),compare=['punchKick','check_hook','step_kick'];
 const cases=(film?['punchKick','step_kick','eagle_suplex']:before?compare:Object.keys({...paths,...counters})).map(id=>[id,{}]);
 if(!film&&!before){
  for(const id of ['step_kick','arm_drag','wheel_kick'])cases.push([id,{def:'weave'}]);
  for(const id of ['return_sweep_kick','corkscrew_uppercut','check_hook'])cases.push([id,{worn:true}]);
  for(const id of ['punchKick','step_kick','eagle_suplex','tide_side_toss'])
   for(const slot of [0,1])cases.push([id,{ids:['atlas','chelsea'],slot}]);
  for(const id of ['punchKick','check_hook','arm_drag','crater_spinebuster','eagle_suplex','tide_side_toss'])cases.push([id,{},true]);
 }
 if(!film)cases.push(['wheel_kick',{ids:['atlas','chelsea'],slot:0}]);
 const index=[];
 let card='',arenaCinema=false;
 for(const [i,[id,opts,cinema=false]] of cases.entries()){
  if(process.env.EXCHANGE_ONLY && !process.env.EXCHANGE_ONLY.split(',').includes(id)){
   if(!film){
    const name=(before?'before-':'angle-')+i+'.js';
    const text=readFileSync(dir+'/'+name,'utf8');
    const cached=JSON.parse(text.slice(text.indexOf('(')+1,text.lastIndexOf(')')));
    if(!before)assert.deepEqual(cached.run,exchangeSequence(id,opts));
    else assert.equal(cached.run.id,id);
    index.push({id,opts,cinema,name,frames:cached.frames.length});
   }
   continue;
  }
  if(!cinema&&arenaCinema){
   await page.evaluate(()=>arena.configure('performance',false));arenaCinema=false;
  }
  if(cinema)arenaCinema=true;
  const expected=exchangeSequence(id,opts);
  if(film||card!==expected.ids.join('/')){
   await page.evaluate(ids=>arena.setCard(ids,'dome').then(()=>null),expected.ids);
   card=expected.ids.join('/');
  }
  const ticks=film?Array.from({length:expected.done+8},(_,j)=>j+1):cinema?
    [expected.events.at(-1).t,expected.events.at(-1).t+5]:landmarks(expected);
  const result=await page.evaluate(async({id,opts,ticks,film,cinema})=>{
   const {exchangeSequence}=await import('/tools/exchange-sequence.js');
   if(cinema&&arena.quality!=='cinema')arena.configure('cinema',false);
   for(const actor of arena.actors){actor.transition.tick=-99;actor.lightRig=!cinema}
   arena.snap=true;arena.poseTick=null;arena.lastShot=null;
   const frames=[];
   const run=exchangeSequence(id,{...opts,observe(m,a,b){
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
     const surface=arena.actors[b.returning?a.slot:b.slot].surfaces[0];
     const ropes=(arena.ropes??[]).filter(r=>r.visible&&r.userData.flex?.loaded).length;
     frames.push({angle,tick:m.tick,owner:a.mode,receiver:b.mode,ropes,extent:+Math.max(...points).toFixed(3),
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
  writeFileSync(dir+'/'+name,'exchangeViews.push('+JSON.stringify(result)+');\n');
  index.push({id,opts,cinema,name,frames:result.frames.length});
 }
 if(!film)writeFileSync(dir+(before?'/before.json':'/index.json'),JSON.stringify(index,null,1)+'\n');
}
function encode(dir,id,frames){
  const file=dir+'/'+id+'.mp4';
  const bytes=Buffer.concat(frames.map(src=>Buffer.from(src.split(',')[1],'base64')));
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','-','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-crf',id==='eagle_suplex'?'24':'20','-movflags','+faststart',file],{input:bytes});
  writeFileSync(dir+'/'+id+'.js','exchangeFilms.'+id+'="data:video/mp4;base64,'+
   readFileSync(file).toString('base64')+'";\n');
  unlinkSync(file);
}
