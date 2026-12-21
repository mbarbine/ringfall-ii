// tests/browser/continuity-frames.mjs
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

// Opt in separately from performance runs. Preserve the presented canvas
// synchronously, before the compositor clears it or the drill overlay opens.
export async function sampleDraws(page,info,kind){
 if(process.env.FRWF_CAPTURE_CONTINUITY!=='1')return async()=>{};
 await page.evaluate(async kind=>{
  const {Arena}=await import('/src/arena.js');
  const draw=Arena.prototype.draw,images=[];
  const capture=function(match,...rest){
   const result=draw.call(this,match,...rest);
   const p=match?.players?.[0],q=match?.players?.[1];
   if(!p||!q||this.spectator||images.length>=12)return result;
   if(kind==='slam'?p.mode!=='throw'||q.mode!=='thrown':p.action!=='return_sweep_kick'||p.mode!=='attack')return result;
   if(images.at(-1)?.tick===match.tick)return result;
   const canvas=document.createElement('canvas');
   canvas.width=480;canvas.height=270;
   canvas.getContext('2d').drawImage(this.canvas,0,0,480,270);
   images.push({canvas,tick:match.tick,age:p.age,mode:p.mode,receiver:q.mode,instance:p.actionInstance,move:p.action});
   return result;
  };
  Arena.prototype.draw=capture;
  window.finishDrawReview=()=>{
   Arena.prototype.draw=draw;
   delete window.finishDrawReview;
   return images.map(({canvas,...meta})=>({...meta,src:canvas.toDataURL('image/jpeg',.86)}));
  };
 },kind);
 return async started=>{
  const shots=await page.evaluate(()=>window.finishDrawReview());
  const frames=shots.filter(s=>s.move===started.move&&s.instance===started.actionInstance&&s.tick>=started.tick);
  assert.ok(frames.length>=2,'Need two live canvas samples of '+started.move);
  assert.ok(frames.every((f,i)=>f.src.length>4500&&(!i||f.tick>frames[i-1].tick)));
  assert.ok(new Set(frames.map(f=>f.src)).size>=2);
  await writeFile(info.outputPath(kind+'-draws.json'),JSON.stringify({revision:process.env.FRWF_EVIDENCE_REVISION,started,frames}));
 };
}
