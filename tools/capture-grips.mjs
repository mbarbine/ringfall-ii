// tools/capture-grips.mjs
// Run from the repository root with Chromium installed by Playwright and ffmpeg on PATH.
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync,mkdirSync,writeFileSync,appendFileSync,copyFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const out='docs/evidence/rendered';
for(const path of [out,'shots','film'])mkdirSync(path,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
async function run(){
 const page=await browser.newPage({viewport:{width:400,height:225}});
 const failures=[];
 page.on('pageerror',e=>failures.push(e.message));
 page.on('requestfailed',r=>failures.push(r.url()));
 await page.route('**/*',async route=>{
  const {origin,pathname}=new URL(route.request().url());
  if(origin!=='http://localhost')return route.abort();
  if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas><script type=importmap>{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>'});
  const path=existsSync('.'+pathname)?'.'+pathname:'public'+pathname;
  await route.fulfill({path,...(path.endsWith('.js')?{contentType:'text/javascript'}:{})});
 });
 await page.goto('http://localhost/');
 const setup=async()=>{
  const {Arena}=await import('/src/arena.js');
  window.audit=await import('/tools/render-grips.js');
  window.arena=new Arena(document.querySelector('canvas'));
  arena.configure('performance',false);
  await arena.setCard(['chad','dale'],'dome');
  return audit.catalog;
 };
 const names=await page.evaluate(setup);
 if(process.argv.includes('--landings')||process.argv.includes('--signatures')){
  const {captureLandings}=await import('./capture-landings.mjs');
  await captureLandings(page,out,process.argv.includes('--signatures'));
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes('--ropes')||process.argv.includes('--ride')){
  const {captureRopes}=await import('./capture-ropes.mjs');
  await captureRopes(page,out,process.argv.includes('--ride'));
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes("--rear")||process.argv.includes("--rear-film")){
  const {captureRear}=await import("./capture-rear.mjs");
  await captureRear(page,out);
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes("--clinch")||process.argv.includes("--clinch-film")){
  const {captureClinch}=await import("./capture-clinch.mjs");
  await captureClinch(page,out,process.argv.includes("--clinch-film"));
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes("--continuity")||process.argv.includes("--continuity-film")){
  const {captureContinuity}=await import("./capture-continuity.mjs");
  await captureContinuity(page,out,process.argv.includes("--continuity-film"));
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes("--exchange")||process.argv.includes("--exchange-film")){
  const {captureExchange}=await import("./capture-exchange.mjs");
  await captureExchange(page,out,process.argv.includes("--exchange-film"));
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes("--flight-film")){
  const {flightFilm}=await import("./flight-film.mjs");
  await flightFilm(page,out);
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes("--flight")){
  const {captureFlight}=await import("./capture-flight.mjs");
  await captureFlight(page,out);
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes("--aerial-film")){
  const {aerialFilm}=await import("./aerial-film.mjs");
  await aerialFilm(page,out);
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes("--aerial")){
  const {captureAerial}=await import("./capture-aerial.mjs");
  await captureAerial(page,out);
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes('--ground-film')){
  const {groundFilm}=await import('./ground-film.mjs');
  await groundFilm(page,out);
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes('--ground')){
  const {captureGround}=await import('./capture-ground.mjs');
  await captureGround(page,out);
  assert.deepEqual(failures,[]);
  return;
 }
 const jpeg=body=>Buffer.from(body.split(',')[1],'base64');
 if(process.argv.includes('--impacts')){
  const {captureImpacts}=await import('./capture-impacts.mjs');
  const rows=['roster','exits'].flatMap(name=>JSON.parse(readFileSync(out+'/'+name+'.json','utf8')));
  await captureImpacts(page,rows,out);
  assert.deepEqual(failures,[]);
  return;
 }
 if(process.argv.includes('--roster') || process.argv.includes('--exits')){
  const {captureRoster}=await import('./capture-roster.mjs');
  const close=process.argv.includes('--exits');
  await captureRoster(page,JSON.parse(readFileSync(out+(close?'/exits.json':'/roster.json'),'utf8')),out,close);
  assert.deepEqual(failures,[]);
  return;
 }
 writeFileSync('shots/log.jsonl','');
 for(const id of names){
  const {image,...row}=await page.evaluate(id=>audit.show(arena,id,id==='whip'?45:id==='corner_smash'?109:.5),id);
  writeFileSync('shots/'+id+'.jpg',jpeg(image));
  appendFileSync('shots/log.jsonl',JSON.stringify(row)+'\n');
 }
 copyFileSync('shots/powerbomb.jpg',out+'/after.jpg');
 await page.setViewportSize({width:480,height:270});
 await page.reload();
 await page.evaluate(setup);
 const frames=[];
 await page.exposeFunction('saveFrame',(id,tick,body,row)=>{
  writeFileSync('film/'+id+'-'+tick+'.jpg',jpeg(body));
  frames.push(row);
 });
 for(const [act,end] of [['slam',83],['throw',90],['prop',139]]){
  const id='input-'+act;
  await page.evaluate(([id,end])=>audit.show(arena,id,end,async(i,m,a,b)=>{
   await saveFrame(id,m.tick,arena.canvas.toDataURL('image/jpeg',.82),{id,tick:m.tick,mode:a.mode,receiver:b.mode,move:a.action,event:m.events.at(-1)?.t===m.tick?m.events.at(-1).type:null});
  }),[id,end]);
  const clip=frames.filter(r=>r.id===id);
  assert.equal(clip.length,end+1);
  assert.equal(clip.filter(r=>r.event==='throw'&&r.receiver==='down').length,1);
  execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','60','-i','film/'+id+'-%d.jpg','-frames:v',String(clip.length),'-pix_fmt','yuv420p','-c:v','libx264','-crf','16','-movflags','+faststart',out+'/'+act+'.mp4']);
 }
 assert.deepEqual(failures,[]);
 writeFileSync(out+'/frames.jsonl',frames.map(r=>JSON.stringify(r)).join('\n')+'\n');
 await import('./build-review.mjs');
}
try{await run()}finally{await browser.close()}
