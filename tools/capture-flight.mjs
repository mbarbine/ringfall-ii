// tools/capture-flight.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {flightSequence,routes,finishes} from './flight-sequence.js';

export async function captureFlight(page,out){
 const dir=out+'/flight';
 fs.mkdirSync(dir,{recursive:true});
 const compare=['rail_crossbody','falling_cross','rockslide_cross','canyon_press','runway_kick','scythe_sweep','backspin_sweep','spring_uppercut'];
 const before=process.argv.includes('--baseline');
 const cases=(before?compare:Object.keys(routes)).map(id=>[id,'clean']);
 if(!before){
  for(const finish of Object.keys(finishes).slice(1))cases.push(['flying_clinch','clean',false,finish]);
  for(const id of ['canyon_press','scythe_sweep','summit_high_kick','flying_clinch','spear'])
   for(const s of ['guard','evade','worn','floor'])cases.push([id,s]);
  for(const id of ['thunder_high_punch','hawk_hook','meteor_high_punch','rail_crossbody','canyon_press','runway_kick'])
   for(const slot of [0,1])cases.push([id,'clean',false,undefined,slot]);
  for(const id of [...compare,'summit_high_kick','flying_clinch','spear'])cases.push([id,'clean',true]);
 }
 await page.evaluate(async()=>{
  window.air=await import('/tools/flight-sequence.js');
  window.joints=await import('/tools/flight-landmarks.js');
 });
 const index=[];
 let card='';
 for(const [i,[id,scenario,cinema=false,finish,slot=0]] of cases.entries()){
  const ids=cases[i].length===5?['atlas','chelsea']:['chad','dale'];
  if(card!==ids.join('/')){
   await page.evaluate(ids=>arena.setCard(ids,'dome').then(()=>null),ids);
   card=ids.join('/');
  }
  const run=flightSequence(id,{scenario,finish,ids,slot}),t=run.contact;
  const ticks=cinema?[t,t,t+5,t+5]:[...new Set([run.press-1,run.started+1,Math.round((run.started+t)/2),t-2,t,t+5,
   ...(run.hit!==t?[Math.round((t+run.hit)/2),run.hit-3,run.hit,run.hit+6]:[]),t+13,run.ready+2])].sort((a,b)=>a-b);
  const result=await page.evaluate(({id,scenario,ticks,cinema,finish,ids,slot})=>{
   if(cinema&&arena.quality!=='cinema')arena.configure('cinema',false);
   const frames=[];
   arena.snap=true;arena.poseTick=null;arena.lastShot=null;
   for(const actor of arena.actors){actor.transition.tick=-99;actor.lightRig=!cinema}
   const run=air.flightSequence(id,{scenario,finish,ids,slot,observe(m,a,b){
    if(m.tick>ticks.at(-1))return;
    if(!ticks.includes(m.tick)){arena.poseOnDeck(m);return}
    for(const angle of cinema?['Ringside','Hard cam']:['Auto']){
    arena.angle=angle;
    arena.snap=true;
    arena.draw(m,1/60);
    const owner=arena.actors[slot],receiver=arena.actors[1-slot];
    const surface=receiver.surfaces[0];
    const points=arena.actors.flatMap(x=>['head','pelvis'].map(k=>{
     const v=x.bones[k].getWorldPosition(arena.camera.position.clone()).project(arena.camera);
     return Math.max(Math.abs(v.x),Math.abs(v.y));
    }));
    frames.push({angle,tick:m.tick,owner:a.mode,receiver:b.mode,extent:+Math.max(...points).toFixed(3),
     landmarks:joints.flightLandmarks(owner,receiver,id),
     wear:+Math.max(...surface.bruises.value.toArray(),...surface.headInjury.value.toArray()).toFixed(3),
     src:arena.canvas.toDataURL('image/jpeg',.86)});
    }
   }});
   return {run,frames,cinema};
  },{id,scenario,ticks,cinema,finish,ids,slot});
  assert.deepEqual(result.run,run);
  assert.deepEqual(result.frames.map(f=>f.tick),ticks);
  const extent=Math.max(...result.frames.map(f=>f.extent));
  console.log(i,id,scenario,extent);
  const name=(before?'before-':'angle-')+i+'.js';
  fs.writeFileSync(dir+'/'+name,'flightViews.push('+JSON.stringify(result)+');\n');
  index.push({id,scenario,finish,ids,slot,cinema,name,frames:ticks.length});
 }
 fs.writeFileSync(dir+(before?'/before.json':'/index.json'),JSON.stringify(index,null,1)+'\n');
}
