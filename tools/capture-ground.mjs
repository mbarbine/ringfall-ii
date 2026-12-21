// tools/capture-ground.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {routes,groundSequence} from './ground-sequence.js';
export async function captureGround(page,out){
 const dir=out+'/ground';
 fs.mkdirSync(dir,{recursive:true});
 await page.evaluate(async()=>{
  window.ground=await import('/tools/ground-sequence.js');
  window.probes=await import('/tools/ground-landmarks.js');
 });
 const shots=[];
 const cases=[...Object.keys(routes).map(id=>[id,'clean']),['mount','combo'],['mount','bridge'],['mount','freestyle'],['hair_drag','rise'],['rolling_elbow','guard'],['knee_drop','escape'],['mount','body']];
 for(const id of Object.keys(routes))cases.push([id,'clean','cinema']);
 for(const id of Object.keys(routes)){
  cases.push([id,'worn']);
  if(id!=='pull_out')cases.push([id,'ringside']);
 }
 for(const [index,[id,scenario,quality='performance']] of cases.entries()){
  const cinema=quality==='cinema';
  const r=groundSequence(id,{scenario});
  const t=r.events.find(e=>e.outcome)?.t??r.events[0].t;
  let ticks=[t-6,t,t+5,r.ready-1];
  if(scenario==='rise')ticks=[21,75,100,t,t+6,r.ready+8];
  if(scenario==='bridge')ticks=[26,46,47,54,64,74];
  if(scenario==='freestyle')ticks=[35,50,65,84,109,114,123];
  if(['combo','body'].includes(scenario))ticks=[26,46,51,67,72,88,93,105];
  if(id==='pull_out')ticks=[18,42,60,65,69];
  if(cinema)ticks=[t,t+5,t+5];
  const result=await page.evaluate(({id,scenario,ticks,cinema})=>{
   const preset=cinema?'cinema':'performance';
   if(arena.quality!==preset)arena.configure(preset,false);
   const frames=[];
   arena.snap=true;arena.poseTick=null;arena.lastShot=null;
   for(const actor of arena.actors){actor.transition.tick=-99;actor.lightRig=!cinema;actor.qualification={}}
   const run=ground.groundSequence(id,{scenario,observe(m,a,b){
    if(m.tick>ticks.at(-1))return;
    if(!ticks.includes(m.tick)){arena.poseOnDeck(m);return}
    const angles=cinema?(m.tick===ticks[0]?['Ringside']:['Ringside','Hard cam']):['Auto'];
    for(const angle of angles){
     arena.snap=true;
     arena.angle=angle;
     arena.draw(m,1/60);
     const [owner,receiver]=arena.actors;
     const landmarks=probes.landmarks(owner,receiver,id);
     const surface=receiver.surfaces[0];
     const projected=arena.actors.flatMap(x=>['head','pelvis'].map(k=>{
      const point=x.bones[k].getWorldPosition(arena.camera.position.clone()).project(arena.camera);
      return Math.max(Math.abs(point.x),Math.abs(point.y));
     }));
     frames.push({angle,limbs:receiver.qualification.matLimbs??0,tick:m.tick,owner:a.mode,receiver:b.mode,landmarks,extent:+Math.max(...projected).toFixed(3),
      wear:+Math.max(...surface.bruises.value.toArray(),...surface.headInjury.value.toArray()).toFixed(3),
      src:arena.canvas.toDataURL('image/jpeg',.87)});
    }
   }});
   return {run,frames,cinema};
  },{id,scenario,ticks,cinema});
  assert.deepEqual(result.run,r);
  assert.deepEqual(result.frames.map(f=>f.tick),ticks);
  for(const f of result.frames)assert.ok(Number.isFinite(f.extent)&&f.extent<=1&&f.src.length>4500);
  if(cinema&&id!=='hair_drag')assert.equal(result.frames[1].limbs,3,id);
  const name='view-'+index+'.js';
  fs.writeFileSync(dir+'/'+name,'groundViews.push('+JSON.stringify(result)+');\n');
  shots.push({name,id,scenario,quality,frames:ticks.length});
  console.log(name,id,scenario,Math.max(...result.frames.map(f=>f.extent)));
 }
 fs.writeFileSync(dir+'/index.json',JSON.stringify(shots,null,1)+'\n');
}
