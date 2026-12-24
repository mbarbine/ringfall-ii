import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/gameplay-evidence.spec.js
import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {sampleDraws} from './continuity-frames.mjs';
import {observedMove} from './observed-move.mjs';
import {strikeBaseline,freshStrike} from './fresh-strike.mjs';
const visualAudit=page=>page.evaluate(()=>window.frwfVisualAudit());
async function awaitFreshStrike(page,baseline,act){
 let row;
 await expect.poll(async()=>{
  row=freshStrike(await visualAudit(page),baseline,act);
  return row?.actionInstance;
 },{intervals:[16,32,50],timeout:15000,message:'Missing fresh rendered '+act}).toBeDefined();
 return row;
}
// Keep video on passing runs for human review. Measure performance separately.
if(process.env.FRWF_RECORD_VIDEO==='1')test.use({video:{mode:'on',size:{width:960,height:540}}});
const revision=()=>process.env.FRWF_EVIDENCE_REVISION??execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report=(page,compact=false)=>page.evaluate(small=>window.frwfGameplayEvidence?.(small)??null,compact);
function monitor(page){
 const errors=[],logs=[],assets=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(['error','warning'].includes(m.type())&&logs.length<250)logs.push({level:m.type(),text:m.text().slice(0,2000)});});
 page.on('response',r=>{if(r.status()>=400&&/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(r.url()))assets.push({status:r.status(),url:r.url()});});
 page.on('requestfailed',r=>{if(/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(r.url()))assets.push({error:r.failure()?.errorText,url:r.url()});});
 return {errors,logs,assets};
}
async function checkpoint(page,info,monitor,name,strike=null){
 const before=await report(page).catch(()=>null);
 let screenshotError=null;
 try{
  const file=info.outputPath(name+'.png');
  await page.screenshot({path:file,timeout:10000});
  await info.attach(name,{path:file,contentType:'image/png'});
 }catch(e){screenshotError=e.message;}
 const after=await report(page).catch(()=>null);
 const payload={revision:revision(),checkpoint:name,strike,status:info.status,beforeTick:before?.latest?.tick??null,
  afterTick:after?.latest?.tick??null,beforePoseTick:before?.frames.at(-1)?.poseTick??null,
  afterPoseTick:after?.frames.at(-1)?.poseTick??null,screenshotError,...monitor,report:before??after};
 const file=info.outputPath(name+'.json');
 await writeFile(file,JSON.stringify(payload,null,2));
 await info.attach(name+'-telemetry',{path:file,contentType:'application/json'});
 return payload;
}
async function start(page,drill,cast=null){
 await page.goto('/?gameplayEvidence=1&visualAudit=1');
 await openDeskSection(page,"custom-match");
 await page.locator('[data-mode=training]').click();
 await page.locator('#venue').selectOption('dome');
 await page.locator('#drill').selectOption(drill);
 if(cast){
  await page.locator('#player').selectOption(cast[0]);
  await page.locator('#opponent').selectOption(cast[1]);
 }else if(drill==='throw')await page.locator('#player').selectOption('chad');
 await page.locator('#controls').click();
 await page.locator('#graphics').selectOption('performance');
 await page.locator('#entrances').uncheck();
 await page.locator('#close-help').click();
 await page.locator('#start').click();
 await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
 await expect.poll(async()=>(await report(page,true))?.totalFrames??0,{timeout:20000}).toBeGreaterThan(0);
}
async function healthy(page,monitor){
 const r=await report(page);
 expect(r.invalid,JSON.stringify(r.issues.slice(-5))).toBe(0);
 expect(r.pairMotion.alerts,"excessive rotation during a settled grip or submission").toBe(0);
 expect(r.faults).toEqual([]);expect(monitor.errors).toEqual([]);expect(monitor.assets).toEqual([]);
 expect(r.impactIntegrity?.duplicates,'duplicate serial within the authority event page').toBe(0);
 expect(r.impactIntegrity?.mutations,'contradictory retained authority event identity or damage').toBe(0);
 expect(r.impactIntegrity?.invalidLoss,'invalid recorded loss').toBe(0);
 expect(r.impactIntegrity?.lossOnMiss,'damage recorded on an explicit miss/evade').toBe(0);
 expect(r.impactIntegrity?.missing,'event stream evidence gap').toBe(0);
 expect(monitor.logs.filter(l=>/FRWF runtime fault|shader error|error compiling|validate_status/i.test(l.text))).toEqual([]);
 expect(r.maxFrameGapMs,'frame pump stalled for five seconds').toBeLessThan(5000);
 expect(r.maxClockStallMs,'authority stalled for five seconds').toBeLessThan(5000);
 for(const name of ['frame','input','authority','render']){
  const channel=r.liveness?.channels?.[name];
  expect(channel?.samples??0,'missing '+name+' heartbeat').toBeGreaterThan(0);
  expect(channel.maxGapMs,name+' heartbeat gap').toBeLessThan(5000);
  if(name==='authority'||name==='render'){
   expect(channel.advances,name+' progress samples').toBeGreaterThan(1);
   expect(channel.maxProgressGapMs,name+' progress stalled').toBeLessThan(5000);
  }
 }
 return r;
}
test('real keyboard strikes render both wrestlers and produce correlated evidence',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page,'timing');
  expect((await checkpoint(page,info,log,'01-ready')).screenshotError).toBeNull();
  await page.keyboard.down('a');
  try{await expect.poll(async()=>parseFloat(await page.locator('#range').innerText()),{timeout:20000}).toBeGreaterThan(3.2);}
  finally{await page.keyboard.up('a');}
  const seen=new Set();
  for(const [key,act] of [['j','punch'],['k','kick'],['j','punch'],['k','kick']]){
   const prior=strikeBaseline(await visualAudit(page));
   await page.keyboard.press(key);
   const strike=await awaitFreshStrike(page,prior,act);
   expect(Number.isSafeInteger(strike.actionInstance)).toBe(true);
   expect(seen.has(strike.actionInstance)).toBe(false);
   seen.add(strike.actionInstance);
   const capture=await checkpoint(page,info,log,'strike-'+seen.size+'-'+act,strike);
   expect(capture.screenshotError).toBeNull();
   await expect.poll(async()=>(await report(page,true)).latest.players[0].mode,{timeout:15000}).toBe('ready');
  }
  const r=await healthy(page,log);
  expect(r.frames.some(f=>f.players.length===2&&f.players.every(p=>p.bones.head))).toBe(true);
  expect((await checkpoint(page,info,log,'02-strike-recovery')).screenshotError).toBeNull();
 }finally{await checkpoint(page,info,log,'99-final');}
});
test('normal climb and dismount exercise the real corner solver without a phantom hit',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page,'timing');
  await page.keyboard.down('d');await page.keyboard.down('s');
  try{
   await expect.poll(async()=>{const p=(await report(page,true)).latest.players[0];return p.x>5.10&&p.z>3.60;},{timeout:35000}).toBe(true);
  }finally{await page.keyboard.up('d');await page.keyboard.up('s');}
  await expect.poll(async()=>(await report(page,true)).latest.players[0].speed,{timeout:10000}).toBeLessThan(.1);
  expect((await checkpoint(page,info,log,'01-corner-approach')).screenshotError).toBeNull();
  const climb=page.locator('#calls').getByRole('button',{name:'Climb corner',exact:true});
  await expect(climb).toBeVisible();
  await climb.click();
  await expect.poll(async()=>(await report(page,true)).eventCounts.climb??0,{timeout:15000}).toBe(1);
  await expect.poll(async()=>{const r=await report(page,true);return (r.fitCounts['cornerSupport:hand']??0)>0&&(r.fitCounts['cornerSupport:boot']??0)>0;},{timeout:15000}).toBe(true);
  expect((await checkpoint(page,info,log,'02-corner-support')).screenshotError).toBeNull();
  expect((await report(page,true)).latest.players[0].mode).toBe('perched');
  await page.keyboard.press('e');
  await expect.poll(async()=>(await report(page,true)).latest.players[0].mode,{timeout:15000}).toBe('ready');
  await expect.poll(async()=>(await report(page,true)).fitCounts['cornerDismount:voluntary']??0,{timeout:15000}).toBeGreaterThan(0);
  const r=await healthy(page,log);expect(r.eventCounts['perch-takedown']??0).toBe(0);
  expect(r.modes).toContain('perched');
  expect((await checkpoint(page,info,log,'03-grounded')).screenshotError).toBeNull();
 }finally{await checkpoint(page,info,log,'99-final');}
});
test('real grapple and advertised slam expose paired poses, impact and health change',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page,'throw');
  const finishDraws=await sampleDraws(page,info,'slam');
  await page.keyboard.down('d');
  try{await expect.poll(async()=>parseFloat(await page.locator('#range').innerText()),{timeout:30000}).toBeLessThan(1.2);}
  finally{await page.keyboard.up('d');}
  await page.keyboard.press('l');
  const slam=page.locator('#calls [data-control=call3]').filter({hasText:'Slam ·'});
  await expect(slam).toContainText('Slam ·',{timeout:15000});
  // Read the advertised button, the fitted pair and the screenshot together.
  // Serial compositor round trips can consume the entire live grip on software GL.
  const [label,tie]=await Promise.all([
   slam.innerText(),
   checkpoint(page,info,log,'01-tie'),
   expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false'),
   expect(slam).toBeVisible(),
   expect.poll(async()=>{
    const r=await report(page,true);
    return r.modes.includes('grip')&&r.modes.includes('held')&&(r.fitCounts['grip:contact']??0)>0;
   },{timeout:15000}).toBe(true)
  ]);
  expect(tie.screenshotError).toBeNull();
  const advertised=label.split('·').at(-1).trim();
  expect(tie.afterTick).toBeGreaterThan(0);
  // One click only. A slow compositor can acknowledge the click after
  // authority has started the move. Require its own receipt and pose.
  await slam.click({timeout:12000});
  const afterTick=tie.afterTick+1;
  const starts=r=>r.receipts.filter(e=>e.slot===0&&e.tick>=afterTick&&e.act==='slam'&&e.status==='started');
  await expect.poll(async()=>starts(await report(page)).length,{timeout:10000}).toBe(1);
  const [receipt]=starts(await report(page));
  const {moves}=await import('../../src/league.js');
  expect(moves[receipt.move]?.displayName.toLowerCase()).toBe(advertised.toLowerCase());
  let visual;
  await expect.poll(async()=>{
   visual=observedMove(await report(page),{slot:0,move:receipt.move,afterTick});
   return visual?.started.pressId===receipt.pressId&&visual.frames>=3&&visual.articulation>.04;
  },{intervals:[16,32,64],timeout:12000}).toBe(true);
  await expect.poll(async()=>{const r=await report(page,true);return r.modes.includes('throw')&&r.modes.includes('thrown');},{timeout:20000}).toBe(true);
  await finishDraws(receipt);
  expect((await checkpoint(page,info,log,'02-throw',visual)).screenshotError).toBeNull();
  await expect.poll(async()=>(await report(page,true)).latest.players[1].hp,{timeout:30000}).toBeLessThan(100);
  const r=await healthy(page,log);
  expect(starts(r)).toHaveLength(1);
  const impacts=r.events.filter(e=>e.type==='throw'&&e.t>=receipt.tick&&e.slot===0);
  expect(impacts).toHaveLength(1);
  expect(impacts[0]).toMatchObject({move:receipt.move,outcome:'hit',defender:1});
  expect(impacts[0].loss).toBeGreaterThan(0);
  expect((await checkpoint(page,info,log,'03-landing')).screenshotError).toBeNull();
 }finally{await checkpoint(page,info,log,'99-final');}
});

test('sprint, ordinary dodge, renewed movement and explicit strikes retain independent ownership',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page,'timing');
  await page.keyboard.down('Shift');await page.keyboard.down('a');
  try{await expect.poll(async()=>(await report(page,true)).latest.players[0].speed,{timeout:15000}).toBeGreaterThan(2.75);}
  finally{await page.keyboard.up('a');await page.keyboard.up('Shift');}
  const prior=(await report(page,true)).startedCount;
  await page.keyboard.press('q');
  await expect.poll(async()=>(await report(page,true)).fitCounts['defense:backstep']??0,{timeout:15000}).toBeGreaterThan(0);
  expect((await checkpoint(page,info,log,'01-backstep')).screenshotError).toBeNull();
  await expect.poll(async()=>(await report(page,true)).latest.players[0].mode,{timeout:15000}).toBe('ready');
  await page.keyboard.down('Shift');await page.keyboard.down('d');
  try{await expect.poll(async()=>(await report(page,true)).latest.players[0].speed,{timeout:15000}).toBeGreaterThan(2.75);}
  finally{await page.keyboard.up('d');await page.keyboard.up('Shift');}
  const seen=new Set();
  for(const [key,act] of [['j','punch'],['k','kick']]){
   const before=strikeBaseline(await visualAudit(page));
   await page.keyboard.press(key);
   const strike=await awaitFreshStrike(page,before,act);
   expect(seen.has(strike.actionInstance)).toBe(false);
   seen.add(strike.actionInstance);
   await expect.poll(async()=>(await report(page,true)).latest.players[0].mode,{timeout:15000}).toBe('ready');
  }
  expect(seen.size).toBe(2);
  const r=await healthy(page,log);
  expect(r.modes).toContain('dodge');expect((await report(page,true)).startedCount).toBeGreaterThan(prior);
  expect((await checkpoint(page,info,log,'02-renewed-strikes')).screenshotError).toBeNull();
 }finally{await checkpoint(page,info,log,'99-final');}
});

test('deliberate sprint strike sequences retain a distinct visible action for each press',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page,'timing');
  const seen=new Set();
  for(const [direction,key,act] of [['a','k','kick'],['d','j','punch'],['a','k','kick']]){
   await expect.poll(async()=>(await report(page,true)).latest.players[0].mode,{timeout:15000}).toBe('ready');
   await page.keyboard.down('Shift');await page.keyboard.down(direction);
   let prior;
   try{
    await expect.poll(async()=>(await report(page,true)).latest.players[0].speed,{timeout:15000}).toBeGreaterThan(2.75);
    prior=strikeBaseline(await visualAudit(page));
    await page.keyboard.press(key);
   }finally{await page.keyboard.up(direction);await page.keyboard.up('Shift');}
   const row=await awaitFreshStrike(page,prior,act);
   expect(seen.has(row.actionInstance)).toBe(false);seen.add(row.actionInstance);
   expect((await checkpoint(page,info,log,'running-'+seen.size+'-'+act)).screenshotError).toBeNull();
  }
  expect(seen.size).toBe(3);await healthy(page,log);
 }finally{await checkpoint(page,info,log,'99-final');}
});

for(const [key,move] of [['j','rebound'],['k','jumping_knee'],['l','spear']])
test('close sprint into '+move+' lands once from real movement',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page,'runway',['chad','dale']);
  const afterTick=(await report(page,true)).latest.tick;
  await page.keyboard.down('Shift');await page.keyboard.down('d');
  try{
   await expect.poll(async()=>{
    const [a,b]=(await report(page,true)).latest.players;
    return a.speed>2.75&&Math.hypot(a.x-b.x,a.z-b.z)<1.58;
   },{intervals:[16,32,50],timeout:12000}).toBe(true);
   await page.keyboard.press(key);
  }finally{await page.keyboard.up('d');await page.keyboard.up('Shift');}
  let visual;
  await expect.poll(async()=>{
   visual=observedMove(await report(page),{slot:0,move,afterTick});
   return !!visual&&visual.frames>=3&&visual.articulation>.04;
  },{intervals:[16,32,64],timeout:15000}).toBe(true);
  await expect.poll(async()=>(await report(page,true)).latest.players[0].mode,{timeout:18000}).toBe('ready');
  const r=await healthy(page,log);
  const hits=r.events.filter(e=>e.slot===0&&e.outcome&&e.t>visual.started.tick);
  expect(hits).toHaveLength(1);
  expect(hits[0].move).toBe(move);
  expect(hits[0].outcome).toBe('hit');
  expect(hits[0].loss).toBeGreaterThan(0);
  const frame=await checkpoint(page,info,log,'sprint-'+move,{...visual,resolution:hits[0]});
  expect(frame.screenshotError).toBeNull();
 }finally{await checkpoint(page,info,log,'99-final');}
});

for(const [key,move] of [['j','vault_high_cross'],['k','switch_air_kick'],['l','flying_clinch']])
test('jump into '+move+' links a real key to a rendered flight and one resolution',async({page},info)=>{
 const log=monitor(page),catching=move==='flying_clinch';
 try{
  await start(page,catching?'skycatch':'airborne',['chad','dale']);
  const afterTick=(await report(page,true)).latest.tick;
  await page.keyboard.press('Space');
  await expect.poll(async()=>(await report(page,true)).latest.players[0].mode,{intervals:[16,32,64],timeout:10000}).toBe('jump');
  await page.keyboard.press(key);
  let visual;
  await expect.poll(async()=>{
   visual=observedMove(await report(page),{slot:0,move,afterTick});
   return !!visual&&visual.frames>=2&&visual.articulation>.04;
  },{intervals:[16,32,64],timeout:12000}).toBe(true);
  const receipt=visual.started;
  expect(receipt.pressId).toBeTruthy();
  expect(receipt.act).toBe(catching?'grapple':key==='j'?'punch':'kick');
  const results=r=>r.events.filter(e=>e.slot===0&&e.t>receipt.tick&&e.outcome);
  await expect.poll(async()=>results(await report(page)).length,{timeout:20000}).toBe(1);
  const r=await healthy(page,log),[resolution]=results(r);
  expect(resolution.move).toBe(catching?'bell_cutter':move);
  expect(resolution.outcome).toBe('hit');
  expect(resolution.loss).toBeGreaterThan(0);
  if(catching)expect(r.events.filter(e=>e.type==='lift'&&e.t>receipt.tick)).toHaveLength(1);
  const frame=await checkpoint(page,info,log,'jump-'+move,{...visual,resolution});
  expect(frame.screenshotError).toBeNull();
 }finally{await checkpoint(page,info,log,'99-final');}
});

for(const [key,move] of [['j','aerial_elbow'],['k','aerial_kick'],['l','frog_splash'],['Space','aerial']])
test('corner aerial '+move+' reaches the screen through its own key',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page,'timing',['chad','dale']);
  await page.keyboard.down('Shift');await page.keyboard.down('d');await page.keyboard.down('s');
  try{
   // Release Run well before the boundary; otherwise the actual rope
   // rebound takes the wrestler away before the Climb button is pressed.
   await expect.poll(async()=>{const p=(await report(page,true)).latest.players[0];return p.x>2.25||p.z>1.75;},{timeout:60000}).toBe(true);
   await page.keyboard.up('Shift');
   await expect.poll(async()=>{const p=(await report(page,true)).latest.players[0];return p.x>5.10&&p.z>3.60;},{timeout:60000}).toBe(true);
  }finally{await page.keyboard.up('Shift');await page.keyboard.up('d');await page.keyboard.up('s');}
  await expect.poll(async()=>(await report(page,true)).latest.players[0].speed,{timeout:10000}).toBeLessThan(.1);
  await page.keyboard.press('e');
  await expect.poll(async()=>{const r=await report(page,true);return r.latest.players[0].mode==='perched'&&(r.fitCounts['cornerSupport:boot']??0)>0;},{timeout:12000}).toBe(true);
  // Do not spend the finite perch window waiting for a screenshot.
  const perch=await report(page,true);
  expect(perch.latest.players[0].mode).toBe('perched');
  const afterTick=perch.latest.tick;
  await page.keyboard.press(key);
  const option={slot:0,move,afterTick};
  let visual;
  await expect.poll(async()=>{
   visual=observedMove(await report(page),option);
   return !!visual&&visual.frames>=3&&visual.travel>.15&&visual.articulation>.04;
  },{intervals:[32,64,120],timeout:15000,message:'No articulated frames for '+move}).toBe(true);
  await expect.poll(async()=>(await report(page,true)).latest.players[0].mode,{timeout:15000}).toBe('ready');
  const r=await healthy(page,log);
  const resolutions=r.events.filter(e=>e.slot===0&&e.t>=afterTick&&e.contact?.kind==='aerial');
  expect(resolutions.map(e=>e.type)).toEqual([expect.stringMatching(/^dive-(hit|miss)$/)]);
  if(resolutions[0].type==='dive-miss')expect(r.latest.players[1].hp).toBe(perch.latest.players[1].hp);
  await expect(page.locator('#arena')).toBeVisible();
  expect((await checkpoint(page,info,log,'03-recovered',{...visual,resolution:resolutions[0]})).screenshotError).toBeNull();
 }catch(e){await checkpoint(page,info,log,'99-final');throw e;}
});


for(const [key,move] of [['j','return_high_cross'],['k','return_sweep_kick']])
test('timed guard answers with '+move+' from the keyboard',async({page},info)=>{
 const log=monitor(page);
 try{
  await start(page,'parry',['chad','dale']);
  const finishDraws=move==='return_sweep_kick'?await sampleDraws(page,info,'sweep'):null;
  // Respond to the same eight-tick cue the player sees. Transferring a
  // report on every poll could deliver the key after the catch had closed.
  await page.waitForFunction(()=>document.getElementById('game')?.dataset.parry==='catch',
    undefined,{polling:'raf',timeout:24000});
  await page.keyboard.down('i');
  try{await expect(page.locator('#game')).toHaveAttribute('data-parry','reply',{timeout:10000})}
  finally{await page.keyboard.up('i')}
  const catchEvent=(await report(page)).events.findLast(e=>e.type==='parry'&&e.slot===0);
  expect(catchEvent?.loss).toBe(0);
  await page.keyboard.press(key);
  let visual;
  await expect.poll(async()=>{
   visual=observedMove(await report(page),{slot:0,move,afterTick:catchEvent.t});
   return !!visual&&visual.frames>=3&&visual.articulation>.04;
  },{intervals:[16,32,64],timeout:13000}).toBe(true);
  // This drill ends on the return's scoring tick. Singles recovery is
  // checked separately in exchange-review through the first neutral frame.
  await expect.poll(async()=>(await report(page,true)).latest.phase,{timeout:16000}).toBe('result');
  if(finishDraws)await finishDraws(visual.started);
  const frame=await checkpoint(page,info,log,move,visual);
  expect(frame.screenshotError).toBeNull();
  const r=await healthy(page,log);
  const hits=r.events.filter(e=>e.attacker===0&&e.outcome&&e.t>catchEvent.t);
  expect(hits).toHaveLength(1);
  expect(hits[0].move).toBe(move);
  expect(hits[0].outcome).toBe('hit');
  expect(hits[0].loss).toBeGreaterThan(0);
 }finally{await checkpoint(page,info,log,'99-final')}
});

test.describe('defense feedback',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 test('a tap, hold and release of Guard paint real defense on both seats',async({page},info)=>{
  const log=monitor(page);
  await start(page,'ten',['chad','dale']);
  const guard=page.locator('.buttons [data-control=guard]');
  const badges=page.locator('#fighters-hud .defense-badge');
  await expect(badges.nth(1)).toHaveText('Guard up',{timeout:15000});
  await expect(badges.nth(1)).toBeVisible();
  const before=(await report(page,true)).latest.tick;
  await guard.tap();
  await expect.poll(async()=>(await report(page)).frames.some(row=>
    row.tick>before&&row.players[0].guard),{timeout:15000}).toBe(true);
  await expect.poll(async()=>(await report(page,true)).latest.players[0].guard,{timeout:15000}).toBe(false);
  const rect=await guard.boundingBox();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.down();
  try{
   await expect(guard).toHaveClass(/guard-active/,{timeout:15000});
   await expect(badges.first()).toBeVisible();
   const held=(await report(page,true)).latest.tick;
   await expect.poll(async()=>(await report(page,true)).latest.tick,{timeout:20000}).toBeGreaterThan(held+15);
   expect((await report(page,true)).latest.players.every(p=>p.guard)).toBe(true);
   await page.screenshot({path:info.outputPath('both-guards.png')});
  }finally{await page.mouse.up();}
  await expect(badges.first()).toBeHidden({timeout:15000});
  await expect(guard).toHaveAttribute('aria-pressed','false');
  await page.locator('.buttons [data-control=punch]').tap();
  await expect.poll(async()=>(await report(page)).events.some(e=>e.attacker===0&&e.outcome==='block'),
    {timeout:20000}).toBe(true);
  await healthy(page,log);
 });
});
