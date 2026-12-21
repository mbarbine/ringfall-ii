// tools/capture-ropes.mjs
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {ropeSequence,ropeScenes} from './rope-sequence.js';
import {rideSequence,rideScenes} from './ride-sequence.js';

function samples(r,opts){
 const ticks=[29,30,34];
 for(const e of r.events){
  if(e.type==='grip')continue;
  ticks.push(e.tick-1,e.tick,e.tick+3);
  if(e.type==='rope'||e.type==='buckles')ticks.push(e.tick-7,e.tick+8);
  if(e.type==='charge')ticks.push(e.tick+21);
  if(e.type==='splash'||e.type==='pad-crash')ticks.push(e.tick-12,e.tick-6,e.tick+7,e.tick+12,e.tick+18,e.tick+28);
 }
 if(opts.reply)ticks.push(opts.reply,opts.reply+4);
 if(opts.check)ticks.push(opts.check);
 if(opts.cancel)ticks.push(opts.cancel);
 ticks.push(r.done);
 return [...new Set(ticks)].sort((a,b)=>a-b).filter(t=>t<=r.done);
}
function mountSamples(r){
 const ticks=[22,26,29,r.done];
 for(const e of [...r.events,...r.pressure]){
  if(e.tick<27)continue;
  ticks.push(e.tick-2,e.tick,e.tick+3,e.tick+7);
  if(e.type==='reversal')ticks.push(e.tick+13,e.tick+20,e.tick+27);
 }
 return [...new Set(ticks)].sort((a,b)=>a-b).filter(t=>t<=r.done);
}
export async function captureRopes(page,out,ride=false){
 const before=process.argv.includes('--baseline'),dir=out+(ride?'/ride':'/ropes');
 mkdirSync(dir,{recursive:true});
 const index=[];
 let cast='';
 for(const [i,[name,opts]] of (ride?rideScenes:ropeScenes).entries()){
  if(before&&!(ride?[2,3,5]:[0,4,6,9]).includes(i))continue;
  const r=(ride?rideSequence:ropeSequence)(opts),ticks=ride?mountSamples(r):samples(r,opts);
  if(cast!==r.ids.join('/')){
   await page.evaluate(ids=>arena.setCard(ids,'dome').then(()=>null),r.ids);
   cast=r.ids.join('/');
  }
  const result=await page.evaluate(async({opts,ticks,ride})=>{
   const sequence=ride?(await import('/tools/ride-sequence.js')).rideSequence:(await import('/tools/rope-sequence.js')).ropeSequence;
   const frames=[];
   const runAngle=m=>m.events.some(e=>e.t===m.tick&&e.move?.startsWith("mat_"))||m.players.some(p=>p.matPlay?.freeHold)&&[49,67].includes(m.tick);
   arena.snap=true;arena.poseTick=null;arena.lastShot=null;
   for(const a of arena.actors){a.transition.tick=-99;a.lightRig=true}
   const run=sequence({...opts,observe(m,b,a){
    if(m.tick>ticks.at(-1))return;
    if(!ticks.includes(m.tick)){arena.poseOnDeck(m);return}
    const angles=ride?(runAngle(m)?['Auto','Ringside','Crane']:['Auto']):m.events.some(e=>e.t===m.tick&&['rope','corner-hit','pad-crash','rush-check','punch','block'].includes(e.type))?
     ['Auto','Corner','Crane']:['Auto'];
    for(const angle of angles){
     arena.angle=angle;arena.snap=true;arena.draw(m,1/60);
     const points=arena.actors.flatMap(x=>['head','pelvis'].map(k=>{
      const p=x.bones[k].getWorldPosition(arena.camera.position.clone()).project(arena.camera);
      return Math.max(Math.abs(p.x),Math.abs(p.y));
     }));
     frames.push({t:m.tick,angle,extent:+Math.max(...points).toFixed(3),owner:a.mode,receiver:b.mode,
      gap:+Math.hypot(a.x-b.x,a.z-b.z).toFixed(2),src:arena.canvas.toDataURL('image/jpeg',.83)});
    }
   }});
   return {run,frames};
  },{opts,ticks,ride});
  assert.equal(JSON.stringify(result.run),JSON.stringify(r));
  assert.deepEqual(result.frames.filter(f=>f.angle==='Auto').map(f=>f.t),ticks);
  const file=(before?'old-':'view-')+i+'.js';
  const body='ropeViews.push('+JSON.stringify(result)+');\n';
  console.log(i,name,result.frames.length,Math.max(...result.frames.map(f=>f.extent)),body.length);
  writeFileSync(dir+'/'+file,body);
  index.push({i,file,count:result.frames.length});
 }
 writeFileSync(dir+'/'+(before?'before':'index')+'.json',JSON.stringify(index)+'\n');
}
