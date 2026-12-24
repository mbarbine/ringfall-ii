import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/object-context-actions.spec.js
import {test,expect} from '@playwright/test';
import {readSourceIdentity} from './source-identity.mjs';
import {writeFile} from 'node:fs/promises';
import {observedMove} from './observed-move.mjs';
import {walkTo} from './context-navigation.mjs';

// Use real movement and touch edges. The page API only reads evidence.
test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
const report=(page,compact=true)=>page.evaluate(small=>window.frwfGameplayEvidence?.(small)??null,compact);
const prop=(r,kind)=>r.latest.objects.find(o=>o.kind===kind);
const call=(page,name)=>page.locator('#calls').getByRole('button',{name,exact:true});
const actor=r=>r.latest.players[0];
const count=(r,type)=>r.eventCounts[type]??0;
const poll={timeout:25000,intervals:[32,64,120]};
// Software rendering slows automation round trips, not the native action
// windows or the liveness/one-contact limits asserted below.
const software=process.env.FRWF_SOFTWARE_COMPOSITOR==='1';
const uiTimeout=software?45000:15000;

function monitor(page){
  const errors=[],assets=[],logs=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('crash',()=>errors.push('Browser page crashed'));
  page.on('console',message=>{
    if(['error','warning'].includes(message.type())&&logs.length<250)
      logs.push({level:message.type(),text:message.text().slice(0,2000)});
  });
  page.on('response',response=>{
    if(response.status()>=400&&/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(response.url()))
      assets.push({status:response.status(),url:response.url()});
  });
  page.on('requestfailed',request=>{
    if(/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(request.url()))
      assets.push({error:request.failure()?.errorText,url:request.url()});
  });
  return {errors,assets,logs};
}

async function evidence(page,info,name,log,detail){
  const snapshot=await report(page,false).catch(()=>null);
  const graphics=await page.evaluate(()=>{
    const canvas=document.querySelector('#arena'),gl=canvas?.getContext('webgl2');
    const debug=gl?.getExtension('WEBGL_debug_renderer_info');
    return {renderer:gl?.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER)??null,
      vendor:gl?.getParameter(debug?debug.UNMASKED_VENDOR_WEBGL:gl.VENDOR)??null,
      canvasWidth:canvas?.width,canvasHeight:canvas?.height,devicePixelRatio:window.devicePixelRatio};
  }).catch(error=>({error:error.message}));
  const {sourceRevision:revision,gitHead:localHead,dirty,sourceManifest}=readSourceIdentity();
  if(!revision)throw Error('Set FRWF_EVIDENCE_REVISION when testing an exported source tree');
  const payload={revision,localHead,dirty,sourceManifest,
    name,settings:{viewport:page.viewportSize(),input:'touch shortcuts, keyboard controls and pointer-driven analog stick corrections',
      browser:page.context().browser()?.version(),graphics:'performance',
      softwareCompositor:process.env.FRWF_SOFTWARE_COMPOSITOR==='1',...graphics},
    beforeTick:snapshot?.latest?.tick??null,afterTick:null,screenshotError:null,
    detail,...log,report:snapshot};
  const path=info.outputPath(name+'.json');
  await writeFile(path,JSON.stringify(payload,null,2));
  return {path,payload};
}
async function capture(page,info,name,log,detail){
  // Persist gameplay before the compositor is asked for an image.
  const saved=await evidence(page,info,name,log,detail);
  try{
    const path=info.outputPath(name+'.png');
    await page.screenshot({path,timeout:software?30000:10000});
    await info.attach(name,{path,contentType:'image/png'});
  }catch(error){saved.payload.screenshotError=error.message;throw error;}
  finally{
    saved.payload.afterTick=(await report(page).catch(()=>null))?.latest?.tick??null;
    await writeFile(saved.path,JSON.stringify(saved.payload,null,2));
    await info.attach(name+'-evidence',{path:saved.path,contentType:'application/json'});
  }
}
async function start(page){
  // This drill ends on a cover, not on either of the object contacts below.
  await page.goto('/?mode=training&drill=throw&gameplayEvidence=1&visualAudit=1');
  await openDeskSection(page,"custom-match");
  await page.locator('#venue').selectOption('yard');
  await page.locator('#player').selectOption('chad');
  await page.locator('#opponent').selectOption('dale');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('performance');
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
  await page.locator('#start').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect.poll(async()=>(await report(page))?.totalFrames??0,poll).toBeGreaterThan(0);
  const initial=await report(page);
  expect(initial.metadata).toMatchObject({rules:39,mode:'training',drill:'throw',venue:'yard'});
  expect(initial.latest.phase).toBe('live');
  return initial;
}
async function tapCall(page,name,act,move,button=call(page,name),key=null){
  await expect(button).toBeVisible({timeout:uiTimeout});
  await expect(button).toBeEnabled();
  await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
  const before=await report(page,false),seq=Math.max(0,...before.receipts.filter(r=>r.slot===0).map(r=>r.seq));
  if(key)await page.keyboard.press(key);
  else await button.tap({timeout:uiTimeout});
  const starts=r=>r.receipts.filter(e=>e.slot===0&&e.seq>seq&&e.status==='started');
  await expect.poll(async()=>starts(await report(page,false)).length,poll).toBe(1);
  const [started]=starts(await report(page,false));
  expect(started.act).toBe(act);
  if(move)expect(started.move).toBe(move);
  expect(Number.isSafeInteger(started.pressId)).toBe(true);
  expect(Number.isSafeInteger(started.actionInstance)).toBe(true);
  expect(started.tick).toBeGreaterThan(before.latest.tick);
  return {before,started};
}
async function acquire(page,kind,journey){
  const pick=call(page,'Pick up '+kind);
  // A freshly dropped or braced prop is already in reach; avoid walking
  // through it while its native settling trajectory is still completing.
  for(let approach=0;approach<3&&!await pick.isVisible();approach++){
    const object=prop(await report(page),kind);
    expect(object.owner).toBe(null);expect(object.brokenAt).toBe(null);
    // Stop inside reach without walking through the prop and nudging it away.
    // Re-read its actual position before another approach if it has moved.
    await walkTo(page,object.x,object.z+1.02,.15);
  }
  const atPickup=await report(page),object=prop(atPickup,kind),f=actor(atPickup);
  expect(Math.hypot(f.x-object.x,f.z-object.z),'Actual portable-object pickup range').toBeLessThan(1.25);
  const {before,started}=await tapCall(page,'Pick up '+kind,'prop');
  await expect.poll(async()=>prop(await report(page),kind).owner,poll).toBe(0);
  await expect.poll(async()=>actor(await report(page)).mode,poll).toBe('ready');
  const after=await report(page);
  expect(count(after,'pickup')).toBe(count(before,'pickup')+1);
  expect(prop(after,kind).pickupSlot).toBe(null);
  journey.push({stage:'pickup',kind,started,tick:after.latest.tick});
}
async function visualMove(page,move,started){
  let visual;
  await expect.poll(async()=>{
    visual=observedMove(await report(page,false),{slot:0,move,afterTick:started.tick});
    return !!visual&&visual.started.actionInstance===started.actionInstance&&
      visual.frames>=3&&visual.articulation>.04;
  },{...poll,message:'No articulated '+move+' for the touch receipt'}).toBe(true);
  return visual;
}
async function healthy(page,log){
  const r=await report(page,false);
  expect(r.latest.phase).toBe('live');
  expect(r.invalid,JSON.stringify(r.issues.slice(-5))).toBe(0);
  expect(r.faults).toEqual([]);expect(log.errors).toEqual([]);expect(log.assets).toEqual([]);
  expect(log.logs.filter(l=>/FRWF runtime fault|shader error|error compiling|validate_status/i.test(l.text))).toEqual([]);
  expect(r.impactIntegrity.duplicates).toBe(0);expect(r.impactIntegrity.missing).toBe(0);
  expect(r.impactIntegrity.mutations,"an observed equipment event changed after presentation").toBe(0);
  expect(r.impactIntegrity.invalidLoss).toBe(0);expect(r.impactIntegrity.lossOnMiss).toBe(0);
  expect(r.maxFrameGapMs).toBeLessThan(5000);expect(r.maxClockStallMs).toBeLessThan(5000);
  await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('#overlay')).toBeHidden();
  return r;
}

for(const [kind,verb] of [['chair','sweep'],['bin','overhead'],['bin','sweep'],['chair','thrust'],['bin','thrust']])
test(kind+' '+verb+' pickup, drop, placement, strike and throw remain discoverable with More closed',async({page},info)=>{
  test.setTimeout(software?600000:300000);
  const log=monitor(page),journey=[];
  try{
    const initial=await start(page);await acquire(page,kind,journey);
    await expect(page.locator('#game')).toHaveClass(/armed/);
    await expect(page.locator('.buttons [data-control=grapple]:visible')).toHaveCount(0);
    await expect(page.locator('#rough')).toBeHidden();
    if(kind==='chair' && verb==='sweep'){
      for(const [key,act] of [['l','grapple'],['n','slam']]){
        await page.keyboard.press(key);
        await expect.poll(async()=>(await report(page,false)).receipts.some(r=>
          r.slot===0 && r.act===act && r.status==='rejected' && r.reason==='hands-full'),poll).toBe(true);
      }
      expect(prop(await report(page),kind).owner).toBe(0);
      expect(actor(await report(page)).mode).toBe('ready');
    }
    await expect(page.locator('#calls button:visible')).toHaveCount(4);
    await expect(page.locator('.buttons [data-primary][data-control=kick]')).toHaveText('Throw');
    await capture(page,info,'01-'+kind+'-choices',log,{journey});
    const uses=prop(await report(page),kind).uses;
    const dropped=await tapCall(page,'Drop','prop');
    await expect.poll(async()=>prop(await report(page),kind).owner,poll).toBe(null);
    expect(prop(await report(page),kind).uses).toBe(uses);
    expect(count(await report(page),'gear-drop')).toBe(count(dropped.before,'gear-drop')+1);
    journey.push({stage:'drop',started:dropped.started});
    await acquire(page,kind,journey);
    await page.keyboard.down('i');
    let placed;
    try{placed=await tapCall(page,'Set down','prop');}
    finally{await page.keyboard.up('i');}
    await expect.poll(async()=>prop(await report(page),kind).braced,poll).toBe(true);
    expect(prop(await report(page),kind).owner).toBe(null);
    expect(prop(await report(page),kind).uses).toBe(uses);
    expect(count(await report(page),'gear-set')).toBe(count(placed.before,'gear-set')+1);
    journey.push({stage:'placement',started:placed.started});
    await capture(page,info,'02-'+kind+'-placement',log,{journey});
    await acquire(page,kind,journey);

    const target=(await report(page)).latest.players[1];
    await walkTo(page,target.x-1.28,target.z,.15);
    // Braking after an overshoot can displace the partner. Reacquire the
    // actual target using movement input before testing a close contact.
    if(verb==='thrust'){
      const distance=([a,b])=>Math.hypot(a.x-b.x,a.z-b.z);
      for(let i=0;i<3;i++){
        const pair=(await report(page)).latest.players;
        if(distance(pair)<=1.45)break;
        await walkTo(page,pair[1].x-1.24,pair[1].z,.15);
      }
      expect(distance((await report(page)).latest.players)).toBeLessThanOrEqual(1.45);
    }
    const move='env_'+kind+'_'+verb;
    let strike;
    if(verb==='thrust'){
      const primary=page.locator('#hardline');
      await expect(primary).toHaveText('Shove');
      await expect(page.locator('#moves-tray [data-control=headbutt]')).toHaveText('Shove');
      strike=await tapCall(page,'Shove','headbutt',move,primary,kind==='chair'?'h':null);
    }else if(verb==='overhead'){
      await page.keyboard.down('i');
      try{strike=await tapCall(page,'Overhead swing','punch',move);}
      finally{await page.keyboard.up('i');}
    }else strike=await tapCall(page,'Swing','punch',move);
    const strikeVisual=await visualMove(page,move,strike.started);
    await expect.poll(async()=>count(await report(page),'gear-hit'),poll).toBe(count(strike.before,'gear-hit')+1);
    await expect.poll(async()=>actor(await report(page)).mode,poll).toBe('ready');
    await expect.poll(async()=>(await report(page)).latest.players[1].mode,poll).toBe('ready');
    const struck=await healthy(page,log);
    expect(struck.events.filter(e=>e.type==='gear-hit'&&e.slot===0&&e.move===move&&e.t>=strike.started.tick)).toHaveLength(1);
    expect(struck.latest.players[1].hp).toBeLessThan(strike.before.latest.players[1].hp);
    expect(prop(struck,kind).uses).toBe(uses-1);
    journey.push({stage:'strike',...strikeVisual});
    await capture(page,info,'03-'+kind+'-strike-recovery',log,{journey});

    const rival=(await report(page)).latest.players[1];
    await walkTo(page,rival.x-3.1,rival.z,.2);
    const thrown=await tapCall(page,'Throw','throw','prop_throw');
    const throwVisual=await visualMove(page,'prop_throw',thrown.started);
    await expect.poll(async()=>count(await report(page),'gear-throw'),poll).toBe(count(thrown.before,'gear-throw')+1);
    await expect.poll(async()=>count(await report(page),'gear-hit'),poll).toBe(count(thrown.before,'gear-hit')+1);
    await expect.poll(async()=>prop(await report(page),kind).airborne,poll).toBe(false);
    await expect.poll(async()=>actor(await report(page)).mode,poll).toBe('ready');
    const r=await healthy(page,log);
    const contacts=r.events.filter(e=>e.type==='gear-hit'&&e.t>=thrown.started.tick&&e.prop===kind);
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({move:'prop_throw',moveId:'env_'+kind+'_hurl',attacker:0,defender:1,outcome:'hit'});
    expect(contacts[0].loss).toBeGreaterThan(0);
    expect(r.receipts.filter(e=>e.slot===0&&e.pressId===thrown.started.pressId&&e.status==='started')).toHaveLength(1);
    expect(r.latest.players[1].hp).toBeLessThan(thrown.before.latest.players[1].hp);
    expect(prop(r,kind).owner).toBe(null);expect(prop(r,kind).uses).toBe(uses-2);
    await expect(page.locator('#hardline')).not.toHaveText('Shove');
    expect(r.metadata.seed).toBe(initial.metadata.seed);
    expect(count(r,'cover')).toBe(0);expect(count(r,'round')).toBe(0);
    expect(r.receiptTotals[0].started).toBe(7);
    journey.push({stage:'throw',...throwVisual,contact:contacts[0]});
    await capture(page,info,'04-'+kind+'-throw-recovery',log,{journey});
  }catch(error){
    await capture(page,info,'99-'+kind+'-failure',log,{journey,error:error.message}).catch(()=>{});
    throw error;
  }finally{
    const saved=await evidence(page,info,kind+'-context',log,{journey});
    await info.attach(kind+'-telemetry',{path:saved.path,contentType:'application/json'});
  }
});

test('the Yard table offers a touch climb, a real launch choice and a safe descent',async({page},info)=>{
  test.setTimeout(software?360000:180000);
  const log=monitor(page);
  await start(page);
  await walkTo(page,0,-2.55,.22);
  // Read the complete pad in one browser round trip. The 168-tick
  // automatic descent keeps running during software screenshots.
  await call(page,'Climb table').tap({timeout:uiTimeout});
  const button=await page.waitForFunction(()=>{
    const pad=[...document.querySelectorAll('#calls button')].filter(b=>!b.disabled&&b.offsetWidth);
    const down=pad.find(b=>b.getAttribute('aria-label')==='Climb down');
    if(!down||!pad.some(b=>b.getAttribute('aria-label')==='Splash'))return null;
    const {left,top,width,height}=down.getBoundingClientRect();
    return {x:left+width/2,y:top+height/2,mode:window.frwfGameplayEvidence(true).latest.players[0].mode,
      extra:!!document.querySelector('#rough').offsetWidth};
  },null,{timeout:uiTimeout});
  const point=await button.jsonValue();
  expect(point.mode).toBe('scaling');
  expect(point.extra).toBe(false);
  await page.screenshot({path:info.outputPath('tabletop.png')});
  await page.touchscreen.tap(point.x,point.y);
  await expect.poll(async()=>actor(await report(page)).mode,poll).toBe('ready');
  const end=await report(page,false);
  expect(count(end,'climb')).toBe(1);
  expect(count(end,'climb-down')).toBe(1);
  expect(end.receipts.some(r=>r.slot===0&&r.act==='action'&&r.status==='started')).toBe(true);
  expect(count(end,'takeoff')).toBe(0);
  expect(log.errors).toEqual([]);
  expect(end.faults).toEqual([]);
});

test('the Yard table touch hop transfers to the pallet without attacking',async({page},info)=>{
  test.setTimeout(software?360000:180000);
  const log=monitor(page);
  await start(page);
  await walkTo(page,0,-2.55,.22);
  await call(page,'Climb table').tap({timeout:uiTimeout});
  await expect(call(page,'Splash')).toBeVisible({timeout:uiTimeout});
  await call(page,'Hop Pallet').tap({timeout:uiTimeout});
  await expect.poll(async()=>count(await report(page),'land-support'),{...poll,timeout:uiTimeout}).toBe(1);
  const landing=await report(page,false);
  expect(actor(landing).climb).toMatchObject({kind:'pallet',top:true,airborne:false,chain:1});
  expect(count(landing,'transfer')).toBe(1);
  expect(count(landing,'takeoff')).toBe(0);
  expect(landing.receipts.filter(r=>r.slot===0&&r.act==='jump'&&r.status==='started')).toHaveLength(1);
  await page.screenshot({path:info.outputPath('pallet.png')});
  await call(page,'Climb down').tap({timeout:uiTimeout});
  await expect.poll(async()=>actor(await report(page)).mode,poll).toBe('ready');
  expect(log.errors).toEqual([]);
  expect(landing.faults).toEqual([]);
});

test('the Yard table keyboard route hangs on Guard and aims Space onto the pallet',async({page},info)=>{
  test.setTimeout(software?360000:180000);
  const log=monitor(page);
  await start(page);
  await walkTo(page,0,-2.55,.22);
  await expect(call(page,'Climb table')).toBeVisible({timeout:uiTimeout});
  await page.keyboard.down('i');
  await page.keyboard.press('r');
  await expect.poll(async()=>actor(await report(page)).climb?.kind,poll).toBe('table');
  const held=await report(page);
  await expect.poll(async()=>(await report(page)).latest.tick,poll).toBeGreaterThan(held.latest.tick+6);
  expect(actor(await report(page)).climb.progress).toBe(actor(held).climb.progress);
  await page.keyboard.up('i');
  await page.keyboard.down('w');
  await expect.poll(async()=>actor(await report(page)).climb?.top,poll).toBe(true);
  await page.keyboard.up('w');
  await page.keyboard.down('a');
  await page.keyboard.press('Space');
  await page.keyboard.up('a');
  await expect.poll(async()=>count(await report(page),'land-support'),{...poll,timeout:uiTimeout}).toBe(1);
  const landed=await report(page,false);
  expect(actor(landed).climb).toMatchObject({kind:'pallet',top:true,chain:1});
  expect(count(landed,'takeoff')).toBe(0);
  expect(log.errors).toEqual([]);
  expect(landed.faults).toEqual([]);
  await page.screenshot({path:info.outputPath('keyboard.png')});
});


test('the Yard table touch hop lands on the loading ramp and can descend',async({page},info)=>{
  test.setTimeout(software?360000:180000);
  const log=monitor(page);
  await start(page);
  await walkTo(page,0,-2.55,.22);
  await call(page,'Climb table').tap({timeout:uiTimeout});
  await expect(call(page,'Hop Pallet')).toBeVisible({timeout:uiTimeout});
  await call(page,'Hop Ramp').tap({timeout:uiTimeout});
  await expect.poll(async()=>count(await report(page),'land-support'),{...poll,timeout:uiTimeout}).toBe(1);
  const landing=await report(page,false);
  expect(actor(landing).climb).toMatchObject({kind:'ramp',top:true,airborne:false,chain:1});
  expect(count(landing,'transfer')).toBe(1);
  expect(count(landing,'takeoff')).toBe(0);
  await page.screenshot({path:info.outputPath('ramp.png')});
  await call(page,'Climb down').tap({timeout:uiTimeout});
  await expect.poll(async()=>actor(await report(page)).mode,poll).toBe('ready');
  expect(log.errors).toEqual([]);
  expect((await report(page,false)).faults).toEqual([]);
});

test('Yard touring cases offer a touch transfer to the pallet',async({page},info)=>{
  test.setTimeout(software?420000:180000);
  const log=monitor(page);
  await start(page);
  await walkTo(page,-4.62,-.68,.28);
  await call(page,'Climb cases').tap({timeout:uiTimeout});
  await expect.poll(async()=>actor(await report(page)).climb?.top,{...poll,timeout:uiTimeout}).toBe(true);
  expect(actor(await report(page)).climb.kind).toBe('cases');
  await expect(call(page,'Hop Pallet')).toBeVisible({timeout:uiTimeout});
  await page.screenshot({path:info.outputPath('cases.png')});
  await call(page,'Hop Pallet').tap({timeout:uiTimeout});
  await expect.poll(async()=>count(await report(page),'land-support'),{...poll,timeout:uiTimeout}).toBe(1);
  const landing=await report(page,false);
  expect(actor(landing).climb).toMatchObject({kind:'pallet',top:true,airborne:false,chain:1});
  expect(count(landing,'transfer')).toBe(1);
  expect(count(landing,'takeoff')).toBe(0);
  await call(page,'Climb down').tap({timeout:uiTimeout});
  await expect.poll(async()=>actor(await report(page)).mode,{...poll,timeout:uiTimeout}).toBe('ready');
  expect(log.errors).toEqual([]);
  expect((await report(page,false)).faults).toEqual([]);
});

test('the Yard wall can be climbed from the visible touch row without More',async({page},info)=>{
  test.setTimeout(software?360000:180000);
  const log=monitor(page);
  await start(page);
  await walkTo(page,4.77,-5.81,.31);
  await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
  const up=call(page,'Climb wall');
  await expect(up).toBeVisible({timeout:uiTimeout});
  await page.screenshot({path:info.outputPath('wall-approach.png')});
  await up.tap({timeout:uiTimeout});
  await expect.poll(async()=>actor(await report(page)).climb?.kind,poll).toBe('wall');
  await expect.poll(async()=>actor(await report(page)).climb?.top,{...poll,timeout:uiTimeout}).toBe(true);
  await call(page,'Climb down').tap({timeout:uiTimeout});
  await expect.poll(async()=>actor(await report(page)).mode,poll).toBe('ready');
  expect(log.errors).toEqual([]);
  expect((await report(page)).invalid).toBe(0);
});
