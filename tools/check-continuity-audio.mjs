// tools/check-continuity-audio.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {continuitySequence} from './continuity-sequence.js';
import {rearMoves,rearSequence,scenery} from './rear-sequence.js';
const browser=await chromium.launch();
try{
 const page=await browser.newPage();
 await page.route('**/*',async route=>{
  const {origin,pathname}=new URL(route.request().url());
  if(origin!=='http://localhost')return route.abort();
  if(pathname==='/')return route.fulfill({body:'<!doctype html><title>Landing audio</title>',contentType:'text/html'});
  if(pathname.startsWith('/src/'))return route.fulfill({body:readFileSync('.'+pathname),contentType:'text/javascript'});
  if(pathname.startsWith('/audio/'))return route.fulfill({path:'public'+pathname});
  return route.abort();
 });
 await page.goto('http://localhost/');
 for(const id of ['table','rail','steps',...Object.keys(scenery).map(o=>'rear-'+o)]){
  const events=[];
  const observe=m=>{
   for(const e of m.events)if(e.t===m.tick&&['throw','break'].includes(e.type))events.push(e);
  };
  if(id.startsWith('rear-'))rearSequence(rearMoves[0],{object:id.slice(5),observe});
  else continuitySequence(id,{observe});
  assert.equal(events.length,2);
  const peaks=await page.evaluate(async events=>{
   const {soundEvents,muteEffects}=await import('/src/sound.js');
   async function render(muted){
    const ctx=new OfflineAudioContext(2,48000,48000);
    soundEvents(ctx,events,.12,'dome');
    if(muted)muteEffects(ctx);
    const samples=await ctx.startRendering();
    let peak=0;
    for(let channel=0;channel<2;channel++)for(const v of samples.getChannelData(channel))peak=Math.max(peak,Math.abs(v));
    return peak;
   }
   return [await render(false),await render(true)];
  },events);
  assert.ok(Number.isFinite(peaks[0])&&peaks[0]>.001);
  assert.equal(peaks[1],0);
  console.log(id,peaks);
 }
}finally{await browser.close()}
