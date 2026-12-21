// tools/capture-impacts.mjs
import {carries} from './grip-sequence.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

export async function captureImpacts(page,rows,out){
 const cases=new Map();
 for(const r of rows)if(!cases.has(r.move)||r.owner==='chelsea'&&r.receiver==='wrecking_ball')cases.set(r.move,r);
 const photos=[];
 for(const row of cases.values()){
  const {name,slot,owner,receiver,tick,move}=row;
  const ids=[owner,receiver].sort();
  const [act,guard]=carries[name]??[];
  const route=act?{act,guard}:null;
  const id=route?'input-prop':'input-'+({Slam:'slam',Throw:'throw','Lift → Slam':'prop'})[name];
  const frames=await page.evaluate(async({ids,id,slot,route,tick,move})=>{
   await arena.setCard(ids,'dome');
   const {deckResponse}=await import('/src/deck.js');
   const {venues}=await import('/src/league.js');
   const frames=[],ticks=new Set([tick,tick+6,tick+18]);
   await audit.show(arena,id,tick+17,(i,m,a,b)=>{
    const actor=arena.actors[1-slot],surface=actor.surfaces[0];
    const hit=m.events.find(e=>e.t===tick && e.move===move && e.defender===b.slot && e.outcome==='hit');
    if(!hit||!b.landed||b.mode!=='down'||!actor.impactAccent)throw Error(move+' at '+m.tick);
    const camera=arena.camera.clone();
    const center=actor.bones.pelvis.getWorldPosition(camera.position.clone());
    center.y+=.26;
    camera.position.copy(center);
    camera.position.z+=2.55;
    camera.position.y+=1.55;
    camera.fov=44;
    camera.updateProjectionMatrix();
    camera.lookAt(center);
    arena.renderer.render(arena.scene,camera);
    frames.push({tick:m.tick,zone:actor.impactAccent.zone,pulse:actor.impactAccent.pulse,
     deck:Math.max(...deckResponse(venues.dome,[hit],m.tick,false,arena.actors).map(Math.abs)),
     injury:Math.max(...surface.bruises.value.toArray(),...surface.headInjury.value.toArray()),
     jaw:surface.jaw.value,head:actor.bones.head.getWorldPosition(center).toArray(),
     src:arena.canvas.toDataURL('image/jpeg',.86)});
   },{ids,slot,ticks,route});
   return frames;
  },{ids,id,slot,route,tick,move});
  assert.equal(frames.length,3);
  assert.ok(frames[1].pulse>0 && frames[1].injury>frames[0].injury && frames[1].deck>0);
  assert.ok(frames[1].jaw>0 && frames.every(f=>f.head.every(Number.isFinite)&&f.src.length>4000));
  assert.notDeepEqual(frames[1].head,frames[0].head);
  photos.push({name,owner,receiver,move,frames});
  console.log(move,tick);
 }
 for(let i=0;i<photos.length;i+=3)writeFileSync(out+'/impact-'+i+'.js','impacts.push(...'+JSON.stringify(photos.slice(i,i+3))+');\n');
}
