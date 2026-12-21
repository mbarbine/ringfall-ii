// tools/capture-roster.mjs
import {carries} from './grip-sequence.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

export async function captureRoster(page,rows,out,close=false){
 const photos=[];
 let last='';
 for(const row of rows.filter(r=>r.capture)){
  const {owner,receiver,slot,tick,name,move}=row;
  const ids=[owner,receiver].sort();
  if(last!==ids.join('/')){
   await page.evaluate(ids=>arena.setCard(ids,'dome'),ids);
   last=ids.join('/');
  }
  const [act,guard]=carries[name]??[];
  const route=act?{act,guard}:null;
  const id=route?'input-prop':'input-'+({Slam:'slam',Throw:'throw','Lift → Slam':'prop'})[name];
  const frames=await page.evaluate(async({id,ids,slot,tick,route})=>{
   const frames=[],ticks=new Set(route?[55,Math.round((tick+62)/2),tick]:[20,Math.round((tick+24)/2),tick]);
   await audit.show(arena,id,tick-1,(i,m,a,b)=>{
    const hit=m.events.findLast(e=>e.t===m.tick && e.type==='throw');
    if(route){
     // A second fixed side lens keeps the ropes out of the inspection view.
     const camera=arena.camera.clone();
     const center=arena.actors[0].root.position.clone().lerp(arena.actors[1].root.position,.5);
     center.y=m.tick===tick?.78:1.26;
     camera.position.copy(center);
     camera.position.z+=3.15;
     camera.position.y+=.6;
     camera.fov=52;
     camera.updateProjectionMatrix();
     camera.lookAt(center);
     arena.renderer.render(arena.scene,camera);
    }
    frames.push({tick:m.tick,mode:a.mode,receiver:b.mode,move:hit?.move,outcome:hit?.outcome,
     src:arena.canvas.toDataURL('image/jpeg',.8)});
   },{ids,slot,ticks,route});
   return frames;
  },{id,ids,slot,tick,route});
  assert.deepEqual(frames.map(f=>f.receiver),[route?'carried':'held','thrown','down']);
  assert.equal(frames[2].move,move);
  assert.equal(frames[2].outcome,'hit');
  for(const frame of frames)assert.ok(frame.src.length>4000);
  photos.push({owner,receiver,name,frames});
  console.log(owner,receiver,name,tick);
 }
 assert.equal(photos.length,rows.filter(r=>r.capture).length);
 for(let i=0;i<photos.length;i+=4){
  writeFileSync(out+(close?'/exits-':'/pairs-')+i+'.js','pairs.push(...'+JSON.stringify(photos.slice(i,i+4))+');\n');
 }
}
