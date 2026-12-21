// tools/capture-aerial.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {aerialSequence,calls,situations} from './aerial-sequence.js';

export async function captureAerial(page,out){
 const dir=out+'/aerial';
 fs.mkdirSync(dir,{recursive:true});
 const cases=Object.keys(calls).flatMap(id=>situations.map(s=>[id,s]));
 cases.push(['aerial','descent'],['aerial','contest'],['aerial','twist']);
 for(const id of Object.keys(calls))cases.push([id,'standing',true],[id,'down',true]);
 await page.evaluate(async()=>{
  window.air=await import('/tools/aerial-sequence.js');
  window.joints=await import('/tools/aerial-landmarks.js');
 });
 const index=[];
 for(const [i,[id,scenario,cinema=false]] of cases.entries()){
  const run=aerialSequence(id,{scenario}),t=run.hit??32;
  const ticks=cinema?[t,t,t+5,t+5]:scenario==='descent'?[1,10,22,31,32,37,44,49]:scenario==='contest'?[5,14,27,32,40,57,74,run.ready]:[9,30,33,Math.round((32+t)/2),t-3,t,t+5,t+15,t+24,run.ready+2];
  const result=await page.evaluate(({id,scenario,ticks,cinema})=>{
   if(cinema&&arena.quality!=='cinema')arena.configure('cinema',false);
   const frames=[];
   arena.snap=true;arena.poseTick=null;arena.lastShot=null;
   for(const actor of arena.actors){actor.transition.tick=-99;actor.lightRig=!cinema}
   const run=air.aerialSequence(id,{scenario,observe(m,a,b){
    if(m.tick>ticks.at(-1))return;
    if(!ticks.includes(m.tick)){arena.poseOnDeck(m);return}
    for(const angle of cinema?['Ringside','Hard cam']:['Auto']){
    arena.angle=angle;
    arena.snap=true;
    arena.draw(m,1/60);
    const [owner,receiver]=arena.actors;
    const surface=receiver.surfaces[0];
    const points=arena.actors.flatMap(x=>['head','pelvis'].map(k=>{
     const v=x.bones[k].getWorldPosition(arena.camera.position.clone()).project(arena.camera);
     return Math.max(Math.abs(v.x),Math.abs(v.y));
    }));
    frames.push({angle,tick:m.tick,owner:a.mode,receiver:b.mode,extent:+Math.max(...points).toFixed(3),
     landmarks:joints.airLandmarks(owner,receiver,id),
     wear:+Math.max(...surface.bruises.value.toArray(),...surface.headInjury.value.toArray()).toFixed(3),
     src:arena.canvas.toDataURL('image/jpeg',.86)});
    }
   }});
   return {run,frames,cinema};
  },{id,scenario,ticks,cinema});
  assert.deepEqual(result.run,run);
  assert.deepEqual(result.frames.map(f=>f.tick),ticks);
  const extent=Math.max(...result.frames.map(f=>f.extent));
  console.log(i,id,scenario,extent);
  const name='angle-'+i+'.js';
  fs.writeFileSync(dir+'/'+name,'airViews.push('+JSON.stringify(result)+');\n');
  index.push({id,scenario,cinema,name,frames:ticks.length});
 }
 fs.writeFileSync(dir+'/index.json',JSON.stringify(index,null,1)+'\n');
}
