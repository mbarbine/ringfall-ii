import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/arena-context-actions.spec.js
import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {observedMove} from './observed-move.mjs';

// Browser automation supplies real controls; diagnostics are read-only.
test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
const report=(page,compact=false)=>page.evaluate(small=>window.frwfGameplayEvidence?.(small)??null,compact);
const pad=(page,act)=>page.locator('.buttons [data-primary][data-control="'+act+'"]');
const shortcut=(page,name)=>page.locator('#calls button').filter({hasText:new RegExp('^'+name+'$')});
function monitor(page){
 const errors=[],assets=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('crash',()=>errors.push('Browser page crashed'));
 page.on('response',response=>{
  if(response.status()>=400&&/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(response.url()))
   assets.push({status:response.status(),url:response.url()});
 });
 page.on('requestfailed',request=>{
  if(/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(request.url()))
   assets.push({error:request.failure()?.errorText,url:request.url()});
 });
 return {errors,assets};
}
async function capture(page,info,name,log,detail={}){
 const before=await report(page),path=info.outputPath(name+'.png'),json=info.outputPath(name+'.json');
 const graphics=await page.evaluate(()=>{
  const canvas=document.querySelector('#arena'),gl=canvas?.getContext('webgl2');
  const debug=gl?.getExtension('WEBGL_debug_renderer_info');
  return {renderer:gl?.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER)??null,
   vendor:gl?.getParameter(debug?debug.UNMASKED_VENDOR_WEBGL:gl.VENDOR)??null,
   canvasWidth:canvas?.width,canvasHeight:canvas?.height,devicePixelRatio:window.devicePixelRatio};
 });
 const localHead=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 const dirty=Boolean(execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim());
 const evidence={revision:process.env.FRWF_EVIDENCE_REVISION??
  localHead+(dirty?'+dirty':''),localHead,dirty,sourceManifest:process.env.FRWF_EVIDENCE_SOURCE_MANIFEST??null,
  name,settings:{viewport:'390x844',input:'touch shortcuts and keyboard movement',
   browser:page.context().browser()?.version(),softwareCompositor:process.env.FRWF_SOFTWARE_COMPOSITOR==='1',...graphics},
  beforeTick:before?.latest?.tick,afterTick:null,detail,...log,report:before};
 // Preserve completed gameplay evidence even if image capture is interrupted.
 await writeFile(json,JSON.stringify(evidence,null,2));
 await page.screenshot({path,timeout:10000});
 await info.attach(name,{path,contentType:'image/png'});
 evidence.afterTick=(await report(page,true))?.latest?.tick;
 await writeFile(json,JSON.stringify(evidence,null,2));
 await info.attach(name+'-evidence',{path:json,contentType:'application/json'});
}
async function healthy(page,log){
 const r=await report(page);
 expect(log.errors).toEqual([]);expect(log.assets).toEqual([]);
 expect(r.invalid,JSON.stringify(r.issues.slice(-5))).toBe(0);
 expect(r.faults).toEqual([]);
 expect(r.impactIntegrity.duplicates).toBe(0);
 expect(r.impactIntegrity.invalidLoss).toBe(0);
 expect(r.impactIntegrity.lossOnMiss).toBe(0);
 expect(r.impactIntegrity.missing).toBe(0);
 expect(r.maxFrameGapMs).toBeLessThan(5000);
 expect(r.maxClockStallMs).toBeLessThan(5000);
 return r;
}
async function start(page,drill='timing'){
 await page.goto('/?mode=training&drill='+drill+'&gameplayEvidence=1&visualAudit=1');
 await openDeskSection(page,"custom-match");
 await page.locator('#venue').selectOption('dome');
 await page.locator('#player').selectOption('chad');
 await page.locator('#opponent').selectOption('dale');
 await page.locator('#controls').click();
 await page.locator('#graphics').selectOption('performance');
 await page.locator('#entrances').uncheck();
 await page.locator('#close-help').click();
 await page.locator('#start').click();
 await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
 await expect.poll(async()=>(await report(page,true))?.totalFrames??0,{timeout:20000}).toBeGreaterThan(0);
}
async function corner(page){
 await page.keyboard.down('d');await page.keyboard.down('s');
 try{
  await expect.poll(async()=>{
   const f=(await report(page,true)).latest.players[0];
   return f.x>5.10&&f.z>3.60;
  },{timeout:60000,intervals:[32,64,100]}).toBe(true);
 }finally{await page.keyboard.up('d');await page.keyboard.up('s');}
 await expect.poll(async()=>(await report(page,true)).latest.players[0].speed,{timeout:15000}).toBeLessThan(.1);
 await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
 await expect(shortcut(page,'Climb corner')).toBeVisible();
 await expect(shortcut(page,'Climb corner')).toBeEnabled();
}
async function climb(page){
 await shortcut(page,'Climb corner').tap();
 await expect.poll(async()=>{
  const r=await report(page,true);
  return r.latest.players[0].mode==='perched'&&(r.fitCounts['cornerSupport:boot']??0)>0;
 },{timeout:12000,intervals:[16,32,64]}).toBe(true);
 await expect(pad(page,'action')).toHaveText('Climb down');
}

test('touch discovers climbing, descent and a rope round trip with More closed',async({page},info)=>{
 test.setTimeout(240000);
 const log=monitor(page);
 try{
  await start(page);await corner(page);
  await capture(page,info,'01-corner-discovery',log);
  await climb(page);
  await expect(page.locator('#calls button:visible')).toHaveText(['Elbow','Dive kick','Crossbody','Splash']);
  const hp=(await report(page,true)).latest.players[1].hp;
  await pad(page,'action').tap();
  await expect.poll(async()=>(await report(page,true)).latest.players[0].mode,{timeout:12000}).toBe('ready');
  await expect.poll(async()=>(await report(page,true)).fitCounts['cornerDismount:voluntary']??0,{timeout:12000}).toBeGreaterThan(0);
  const r=await healthy(page,log);
  expect(r.latest.players[1].hp).toBe(hp);
  expect(r.eventCounts.climb).toBe(1);
  expect(r.eventCounts['perch-takedown']??0).toBe(0);
  expect(r.events.filter(e=>e.type==='takeoff')).toHaveLength(0);
  await capture(page,info,'02-free-descent',log);
  await expect(shortcut(page,'Exit ring')).toBeVisible();
  await shortcut(page,'Exit ring').tap();
  await expect.poll(async()=>(await report(page,true)).eventCounts.exit??0,{timeout:12000}).toBe(1);
  await expect(shortcut(page,'Return to ring')).toBeVisible();
  await shortcut(page,'Return to ring').tap();
  await expect.poll(async()=>(await report(page,true)).eventCounts.entry??0,{timeout:12000}).toBe(1);
  expect((await report(page,true)).latest.players[0].outside).toBe(false);
  await healthy(page,log);
  await capture(page,info,'03-rope-round-trip',log);
 }catch(error){await capture(page,info,'99-failure',log).catch(()=>{});throw error;}
});

for(const [name,move,act] of [
 ['Elbow','aerial_elbow','punch'],['Dive kick','aerial_kick','kick'],
 ['Crossbody','aerial','jump'],['Splash','frog_splash','grapple'],
])test('touch '+name+' shortcut renders its advertised aerial and one landing outcome',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page);await corner(page);await climb(page);
  await expect(shortcut(page,name)).toBeVisible();
  const before=await report(page,true),afterTick=before.latest.tick;
  await shortcut(page,name).tap();
  let visual;
  await expect.poll(async()=>{
   visual=observedMove(await report(page),{slot:0,move,afterTick});
   return !!visual&&visual.frames>=3&&visual.travel>.15&&visual.articulation>.04;
  },{timeout:15000,intervals:[32,64,120],message:'No articulated '+name+' shortcut motion'}).toBe(true);
  const {started}=visual;
  expect(started.act).toBe(act);expect(Number.isSafeInteger(started.pressId)).toBe(true);
  await expect.poll(async()=>['ready','stun'].includes((await report(page,true)).latest.players[0].mode),
   {timeout:20000}).toBe(true);
  const r=await healthy(page,log);
  expect(r.receipts.filter(e=>e.slot===0&&e.pressId===started.pressId&&e.status==='started')).toHaveLength(1);
  const outcomes=r.events.filter(e=>e.slot===0&&e.t>=started.tick&&e.contact?.kind==='aerial');
  expect(outcomes).toHaveLength(1);
  expect(outcomes[0].type).toMatch(/^dive-(hit|miss)$/);
  if(outcomes[0].type==='dive-miss')expect(r.latest.players[1].hp).toBe(before.latest.players[1].hp);
  await capture(page,info,'03-'+move+'-recovery',log,{...visual,outcome:outcomes[0]});
 }catch(error){await capture(page,info,'99-failure',log).catch(()=>{});throw error;}
});

test('held Guard reveals a flip shortcut without opening More and keeps its native move',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page);await corner(page);
  await page.keyboard.down('i');
  try{
   await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
   const before=await report(page,true),afterTick=before.latest.tick;
   // Prepare the held input and baseline before the native 210-tick perch
   // window. Slow diagnostic round trips must not spend the action opening.
   await climb(page);
   await expect(page.locator('#calls button:visible')).toHaveText(['Flip elbow','Flip kick','Flip splash']);
   await shortcut(page,'Flip splash').tap({timeout:10000});
   let visual;
   await expect.poll(async()=>{
    visual=observedMove(await report(page),{slot:0,move:'frog_splash',afterTick});
    return !!visual&&visual.frames>=3&&visual.travel>.15&&visual.articulation>.04;
   },{timeout:15000,intervals:[32,64,120]}).toBe(true);
   await expect.poll(async()=>['ready','stun'].includes((await report(page,true)).latest.players[0].mode),
    {timeout:20000}).toBe(true);
   const r=await healthy(page,log);
   const {started}=visual;
   expect(started.act).toBe('grapple');expect(Number.isSafeInteger(started.pressId)).toBe(true);
   expect(r.receipts.filter(e=>e.slot===0&&e.pressId===started.pressId&&e.status==='started')).toHaveLength(1);
   expect(r.events.filter(e=>e.type==='takeoff'&&e.slot===0&&e.t>=afterTick&&/Somersault/.test(e.label))).toHaveLength(1);
   const outcomes=r.events.filter(e=>e.slot===0&&e.t>=started.tick&&e.contact?.kind==='aerial');
   expect(outcomes).toHaveLength(1);expect(outcomes[0].type).toMatch(/^dive-(hit|miss)$/);
   if(outcomes[0].type==='dive-miss')expect(r.latest.players[1].hp).toBe(before.latest.players[1].hp);
   await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
   await capture(page,info,'04-flip-splash',log,{...visual,outcome:outcomes[0]});
  }finally{if(!page.isClosed())await page.keyboard.up('i');}
 }catch(error){await capture(page,info,'99-failure',log).catch(()=>{});throw error;}
});

test('held Guard reveals an Irish whip that reaches the actual ropes from a touch shortcut',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page,'whip');
  await page.keyboard.down('d');
  try{
   await expect.poll(async()=>parseFloat(await page.locator('#range').innerText()),
    {timeout:30000,intervals:[32,64,100]}).toBeLessThan(1.2);
  }finally{await page.keyboard.up('d');}
  const afterTick=(await report(page,true)).latest.tick;
  await pad(page,'grapple').tap();
  await page.keyboard.down('i');
  try{
   await expect(shortcut(page,'Irish whip')).toBeVisible({timeout:12000});
   await expect(shortcut(page,'Corner whip')).toBeVisible();
   await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
   await shortcut(page,'Irish whip').tap();
  }finally{await page.keyboard.up('i');}
  // The result overlay covers the ring at contact. Preserve a live sample
  // while the receiver is still moving, separate from the final HUD.
  await expect.poll(async()=>{
   const f=(await report(page,true)).lastFrame;
   return f?.poseTick>=afterTick&&f.players.some(p=>p.slot===1&&p.mode==='whipped');
  },{timeout:12000,intervals:[32,64,100]}).toBe(true);
  const bounds=await page.evaluate(()=>{
   const rect=id=>document.getElementById(id).getBoundingClientRect();
   return {hud:rect('fighters-hud').bottom,feed:rect('feed').top};
  });
  expect(bounds.feed).toBeGreaterThanOrEqual(bounds.hud);
  const flight=info.outputPath('05-flight.png');
  await page.screenshot({path:flight,timeout:15000});
  await info.attach('05-flight',{path:flight,contentType:'image/png'});
  await expect.poll(async()=>(await report(page,true)).eventCounts.rope??0,{timeout:20000}).toBe(1);
  const r=await healthy(page,log),whips=r.events.filter(e=>e.type==='whip'&&e.slot===0&&e.t>=afterTick);
  expect(whips).toHaveLength(1);expect(whips[0].label).toBe('Irish whip');
  const started=r.receipts.filter(e=>e.slot===0&&e.status==='started'&&e.tick===whips[0].t&&e.act==='grapple');
  expect(started).toHaveLength(1);expect(Number.isSafeInteger(started[0].pressId)).toBe(true);
  const frames=r.frames.flatMap(frame=>{
   const receiver=frame.players.find(p=>p.slot===1&&p.mode==='whipped');
   return receiver&&frame.poseTick>=whips[0].t?[{tick:frame.poseTick,bones:receiver.bones}]:[];
  });
  expect(new Set(frames.map(f=>f.tick)).size).toBeGreaterThanOrEqual(3);
  const first=frames[0].bones.pelvis;
  const travel=Math.max(...frames.map(f=>Math.hypot(...f.bones.pelvis.map((n,i)=>n-first[i]))));
  expect(travel).toBeGreaterThan(1);
  expect(r.latest.players[1].hp).toBe(100);
  await capture(page,info,'05-irish-whip',log,{started:started[0],whip:whips[0],frames:frames.length,travel});
 }catch(error){await capture(page,info,'99-failure',log).catch(()=>{});throw error;}
});
