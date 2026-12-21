// tests/browser/object-context-actions.spec.js
import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {observedMove} from './observed-move.mjs';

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
  const localHead=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const dirty=Boolean(execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim());
  const payload={revision:process.env.FRWF_EVIDENCE_REVISION??localHead+(dirty?'+dirty':''),
    localHead,dirty,sourceManifest:process.env.FRWF_EVIDENCE_SOURCE_MANIFEST??null,
    name,settings:{viewport:page.viewportSize(),input:'touch shortcuts, keyboard movement and pointer-driven analog stick corrections',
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
async function settle(page){
  await expect.poll(async()=>actor(await report(page)).speed,poll).toBeLessThan(.1);
}
async function moveAxis(page,axis,goal,tolerance){
  // A slow renderer can advance several movement ticks between observations.
  // Recheck the settled position and use the visible analog stick to correct
  // overshoot; merely crossing the target does not establish pickup range.
  for(let attempt=0;attempt<8;attempt++){
    const before=actor(await report(page))[axis];
    if(Math.abs(goal-before)<=tolerance)return;
    const sign=Math.sign(goal-before),key=axis==='x'?(sign>0?'d':'a'):(sign>0?'s':'w');
    const precise=attempt>0||Math.abs(goal-before)<1.25;
    if(precise){
      const bounds=await page.locator('#stick').boundingBox();
      expect(bounds).not.toBe(null);
      // Small real deflections retain useful precision when several native
      // ticks elapse before the next browser observation or pointer release.
      const magnitude=Math.min(.18,Math.max(.06,tolerance*.45));
      const radiusFraction=.14+.65*magnitude;
      await page.mouse.move(bounds.x+bounds.width/2+(axis==='x'?sign*bounds.width/2*radiusFraction:0),
        bounds.y+bounds.height/2+(axis==='z'?sign*bounds.height/2*radiusFraction:0));
      await page.mouse.down();
    }else await page.keyboard.down(key);
    try{
      await expect.poll(async()=>sign*(goal-actor(await report(page))[axis]),
        {...poll,timeout:35000,message:'Walking '+axis+' toward '+goal}).toBeLessThan(tolerance);
    }finally{
      if(precise)await page.mouse.up();
      else await page.keyboard.up(key);
    }
    await settle(page);
  }
  expect(Math.abs(goal-actor(await report(page))[axis]),'Settled '+axis+' position').toBeLessThanOrEqual(tolerance);
}
async function walkTo(page,x,z,tolerance=.36){
  const current=(await report(page)).latest,f=current.players[0],p=current.players[1];
  // The bin starts behind the partner along the horizontal approach. Walk
  // through the open yard aisle instead of pushing the partner out of the way.
  const between=p.x>=Math.min(f.x,x)-.95&&p.x<=Math.max(f.x,x)+.95;
  if(Math.abs(x-f.x)>tolerance&&between&&Math.abs(f.z-p.z)<1.05)
    await moveAxis(page,'z',Math.max(f.z,z,p.z+1.3),.2);
  await moveAxis(page,'x',x,tolerance);
  await moveAxis(page,'z',z,tolerance);
  await settle(page);
}
async function tapCall(page,name,act,move){
  const button=call(page,name);
  await expect(button).toBeVisible({timeout:uiTimeout});
  await expect(button).toBeEnabled();
  await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
  const before=await report(page,false),seq=Math.max(0,...before.receipts.filter(r=>r.slot===0).map(r=>r.seq));
  await button.tap({timeout:uiTimeout});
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
  expect(r.impactIntegrity.invalidLoss).toBe(0);expect(r.impactIntegrity.lossOnMiss).toBe(0);
  expect(r.maxFrameGapMs).toBeLessThan(5000);expect(r.maxClockStallMs).toBeLessThan(5000);
  await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('#overlay')).toBeHidden();
  return r;
}

for(const kind of ['chair','bin'])test(kind+' pickup, drop, placement, strike and throw remain discoverable with More closed',async({page},info)=>{
  test.setTimeout(software?600000:300000);
  const log=monitor(page),journey=[];
  try{
    const initial=await start(page);await acquire(page,kind,journey);
    const name=kind==='chair'?'Chair':'Bin';
    await expect(page.locator('#calls button:visible')).toHaveCount(4);
    await expect(page.locator('.buttons [data-primary][data-control=kick]')).toHaveText('Throw '+kind);
    await capture(page,info,'01-'+kind+'-choices',log,{journey});
    const uses=prop(await report(page),kind).uses;
    const dropped=await tapCall(page,'Drop '+kind,'prop');
    await expect.poll(async()=>prop(await report(page),kind).owner,poll).toBe(null);
    expect(prop(await report(page),kind).uses).toBe(uses);
    expect(count(await report(page),'gear-drop')).toBe(count(dropped.before,'gear-drop')+1);
    journey.push({stage:'drop',started:dropped.started});
    await acquire(page,kind,journey);
    await page.keyboard.down('i');
    let placed;
    try{placed=await tapCall(page,'Set '+kind,'prop');}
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
    const move='env_'+kind+'_'+(kind==='chair'?'sweep':'overhead');
    const strike=await tapCall(page,name+(kind==='chair'?' sweep':' overhead'),'punch',move);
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
    const thrown=await tapCall(page,'Throw '+kind,'throw','prop_throw');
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
