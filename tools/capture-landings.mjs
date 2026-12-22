// tools/capture-landings.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {scenes as aerials,landingSequence} from './landing-sequence.js';
import {scenes as finishes,signatureSequence} from './signature-sequence.js';

export async function captureLandings(page,out,signatures=false){
 const scenes=signatures?finishes:aerials;
 const sequence=signatures?signatureSequence:landingSequence;
 const prior=process.argv.includes('--baseline'),dir=out+(signatures?'/signatures':'/landings');
 mkdirSync(dir,{recursive:true});
 await page.setViewportSize({width:480,height:270});
 const index=[];
 let cast='';
 for(const [i,opts] of scenes.entries()){
  const run=sequence(opts),{impact:t,ready,done,planned}=run;
  const comparisons=signatures?[0,1,7,8,12,23,24]:[0,3,8,12,14,18,19,20,22,23];
  if(prior&&!comparisons.includes(i))continue;
  if(cast!==run.ids.join('/')){
   await page.evaluate(ids=>arena.setCard(ids,'dome').then(()=>null),run.ids);
   cast=run.ids.join('/');
  }
  const lift=run.lift?.t;
  const picks=signatures?[1,run.launch,lift-1,lift,lift+1,lift+4,lift+8,
    lift+Math.round(run.lift?.duration*.33),lift+Math.round(run.lift?.duration*.5),
    lift+Math.round(run.lift?.duration*.72),t-4,t-1,t,t+1,t+8,t+18,ready,done]:[12,31,32,42,t-4,t-1,t,t+1,t+4,t+8,t+13,t+20,t+26,t+32,t+40,t+44,t+49,ready-1,ready,ready+3,done,planned];
  const ticks=[...new Set(picks.concat(opts.inspect??[]).filter(Number.isFinite))]
    .sort((a,b)=>a-b).filter(n=>n<=done+4&&n>=1&&(!prior||(signatures?n>=lift-1&&n<t-4:n>=t-1&&n<=ready)));
  const result=await page.evaluate(async({opts,ticks,t,signatures,lift})=>{
   const sequence=signatures?(await import('/tools/signature-sequence.js')).signatureSequence:
    (await import('/tools/landing-sequence.js')).landingSequence;
   const {Vector3}=await import('three');
   const frames=[];
   arena.poseTick=null;arena.lastShot=null;arena.snap=true;
   for(const actor of arena.actors){actor.transition.tick=-99;actor.tipTick=undefined}
   const run=sequence({...opts,observe(m,a,b){
    if(m.tick>ticks.at(-1))return;
    if(!ticks.includes(m.tick)){arena.poseOnDeck(m);return}
    for(const angle of (signatures?[lift,t]:[t,t+13,t+44]).includes(m.tick)?['Auto','Hard cam','Crane']:['Auto']){
     arena.angle=angle;arena.snap=true;arena.draw(m,1/60);
     const p=bone=>bone.getWorldPosition(new Vector3());
     const hero=arena.actors[a.slot],other=arena.actors[b.slot];
     const points=arena.actors.flatMap(x=>['head','pelvis'].map(k=>{
      const q=p(x.bones[k]).project(arena.camera);
      return Math.max(Math.abs(q.x),Math.abs(q.y));
     }));
     frames.push({tick:m.tick,angle,extent:+Math.max(...points).toFixed(3),diver:a.mode,rival:b.mode,
      head:Math.round(1000*p(hero.bones.head).distanceTo(p(other.bones.head))),
      sole:Math.round(1000*Math.min(...hero.contacts.map(c=>p(c.leg.tip).y-hero.root.position.y-c.ankle.y))),
      src:arena.canvas.toDataURL('image/jpeg',.81)});
    }
   }});
   return {run,frames};
  },{opts,ticks,t,signatures,lift});
  assert.equal(JSON.stringify(result.run),JSON.stringify(run));
  assert.deepEqual(result.frames.filter(f=>f.angle==='Auto').map(f=>f.tick),ticks);
  const file=(prior?'old-':'view-')+i+'.js';
  const body='landings.push('+JSON.stringify(result)+');\n';
  console.log(file,run.id,opts.test,result.frames.length,Math.max(...result.frames.map(f=>f.extent)),body.length);
  writeFileSync(dir+'/'+file,body);
  index.push({i,file,count:result.frames.length});
 }
 writeFileSync(dir+'/'+(prior?'before':'index')+'.json',JSON.stringify(index)+'\n');
}
