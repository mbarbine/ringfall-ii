import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/context-follow-through.spec.js
import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {walkTo,settle} from './context-navigation.mjs';
import {observedMove} from './observed-move.mjs';

// These journeys reach every situation through the match desk and real input.
// The only page-side game API reads rendered poses and authority receipts.
test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
const software=process.env.FRWF_SOFTWARE_COMPOSITOR==='1';
const uiTimeout=software?45000:15000;
const poll={timeout:25000,intervals:[32,64,120]};
const report=(page,compact=true)=>page.evaluate(small=>window.frwfGameplayEvidence?.(small)??null,compact);
const actor=r=>r.latest.players[0];
const chair=r=>r.latest.objects.find(o=>o.kind==='chair');
const count=(r,type)=>r.eventCounts[type]??0;
const call=(page,name)=>page.locator('#calls').getByRole('button',{name,exact:true});
const pad=(page,act)=>page.locator('.buttons [data-primary][data-control="'+act+'"]');
const sequence=r=>Math.max(0,...r.receipts.filter(e=>e.slot===0).map(e=>e.seq));
const startedAfter=(r,seq)=>r.receipts.filter(e=>e.slot===0&&e.seq>seq&&e.status==='started');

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
    name,settings:{viewport:page.viewportSize(),
      input:'native touch drag from Guard, focused Space/Enter activation and real movement controls',
      browser:page.context().browser()?.version(),graphics:'performance',softwareCompositor:software,...graphics},
    beforeTick:snapshot?.latest?.tick??null,afterTick:null,screenshotError:null,
    detail,...log,report:snapshot};
  const path=info.outputPath(name+'.json');
  await writeFile(path,JSON.stringify(payload,null,2));
  return {path,payload};
}

async function capture(page,info,name,log,detail){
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

async function start(page,venue,drill){
  await page.goto('/?mode=training&drill='+drill+'&gameplayEvidence=1&visualAudit=1');
  await openDeskSection(page,"custom-match");
  await page.locator('#venue').selectOption(venue);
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
  expect(initial.metadata).toMatchObject({rules:39,mode:'training',drill,venue});
  expect(initial.latest.phase).toBe('live');
  return initial;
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

async function oneStart(page,before,act){
  const seq=sequence(before);
  await expect.poll(async()=>startedAfter(await report(page,false),seq).length,poll).toBe(1);
  const [started]=startedAfter(await report(page,false),seq);
  expect(started.act).toBe(act);
  expect(Number.isSafeInteger(started.pressId)).toBe(true);
  expect(Number.isSafeInteger(started.actionInstance)).toBe(true);
  expect(started.tick).toBeGreaterThan(before.latest.tick);
  return started;
}

async function focusActivate(button,key='Space'){
  await expect(button).toBeVisible({timeout:uiTimeout});
  await expect(button).toBeEnabled();
  await button.focus();
  await button.press(key);
}

async function touchPoint(button){
  await expect(button).toBeVisible({timeout:uiTimeout});
  await expect(button).toBeEnabled();
  const box=await button.boundingBox();
  expect(box).not.toBe(null);
  return {x:box.x+box.width/2,y:box.y+box.height/2,id:1,radiusX:5,radiusY:5,force:1};
}

async function beginGuard(page,cdp){
  const point=await touchPoint(pad(page,'guard'));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
}

async function releaseGuardOnto(page,cdp,name){
  const point=await touchPoint(call(page,name));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}

test('chair placement follows a one-finger Guard slide and accessible focused controls',async({page},info)=>{
  test.setTimeout(software?600000:300000);
  const log=monitor(page),journey=[];
  let cdp;
  try{
    await start(page,'yard','throw');
    for(let approach=0;approach<3&&!await call(page,'Pick up chair').isVisible();approach++){
      const prop=chair(await report(page));
      await walkTo(page,prop.x,prop.z+1.02,.15);
    }
    await expect(call(page,'Pick up chair')).toBeVisible({timeout:uiTimeout});
    await capture(page,info,'01-chair-pickup-ready',log,{journey});
    const beforePickup=await report(page,false);
    await call(page,'Pick up chair').tap({timeout:uiTimeout});
    journey.push({stage:'touch pickup',started:await oneStart(page,beforePickup,'prop')});
    await expect.poll(async()=>chair(await report(page)).owner,poll).toBe(0);
    await expect.poll(async()=>actor(await report(page)).mode,poll).toBe('ready');
    const uses=chair(await report(page)).uses;
    cdp=await page.context().newCDPSession(page);
    const beforeSlide=await report(page,false);
    await beginGuard(page,cdp);
    // The current guarded shortcut shares its label across portable props.
    // Require the chair before and after this choice.
    await releaseGuardOnto(page,cdp,'Set down');
    journey.push({stage:'one-finger guarded placement',started:await oneStart(page,beforeSlide,'prop')});
    await expect.poll(async()=>count(await report(page),'gear-set'),poll).toBe(count(beforeSlide,'gear-set')+1);
    await expect(pad(page,'guard')).toHaveAttribute('aria-pressed','false');
    let r=await report(page);
    expect(chair(r)).toMatchObject({owner:null,braced:true,uses});
    await capture(page,info,'02-chair-guard-slide-placement',log,{journey});

    const beforeKeyboard=await report(page,false);
    await focusActivate(call(page,'Pick up chair'));
    journey.push({stage:'focused Space pickup',started:await oneStart(page,beforeKeyboard,'prop')});
    await expect.poll(async()=>chair(await report(page)).owner,poll).toBe(0);
    await expect.poll(async()=>actor(await report(page)).mode,poll).toBe('ready');
    await focusActivate(pad(page,'guard'));
    await expect(pad(page,'guard')).toHaveAttribute('aria-pressed','true');
    const heldAt=(await report(page)).latest.tick;
    await expect.poll(async()=>(await report(page)).latest.tick,poll).toBeGreaterThan(heldAt+3);
    await expect(pad(page,'guard')).toHaveAttribute('aria-pressed','true');
    await capture(page,info,'03-chair-accessible-guard-choices',log,{journey});
    const beforeSet=await report(page,false);
    await focusActivate(call(page,'Set down'));
    journey.push({stage:'focused Space guarded placement',started:await oneStart(page,beforeSet,'prop')});
    await expect.poll(async()=>count(await report(page),'gear-set'),poll).toBe(count(beforeSet,'gear-set')+1);
    await focusActivate(pad(page,'guard'),'Enter');
    await expect(pad(page,'guard')).toHaveAttribute('aria-pressed','false');
    r=await healthy(page,log);
    expect(chair(r)).toMatchObject({owner:null,braced:true,uses});
    expect(r.receiptTotals[0].started).toBe(4);
    expect(r.receipts.filter(e=>e.slot===0&&e.status==='started'&&e.act!=='prop')).toEqual([]);
    expect(count(r,'gear-set')).toBe(2);expect(count(r,'pickup')).toBe(2);
    expect(count(r,'takeoff')).toBe(0);expect(count(r,'jump')).toBe(0);
    expect(new Set(journey.map(e=>e.started.pressId)).size).toBe(4);
    await capture(page,info,'04-chair-keyboard-placement-recovery',log,{journey});
  }catch(error){
    await capture(page,info,'99-chair-follow-through-failure',log,{journey,error:error.message}).catch(()=>{});
    throw error;
  }finally{
    if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]}).catch(()=>{});
    const saved=await evidence(page,info,'chair-follow-through',log,{journey});
    await info.attach('chair-follow-through-telemetry',{path:saved.path,contentType:'application/json'});
  }
});

test('a one-finger Guard slide starts the named flip elbow and one landing',async({page},info)=>{
  test.setTimeout(software?420000:240000);
  const log=monitor(page),journey=[];
  let cdp;
  try{
    await start(page,'dome','timing');
    await page.keyboard.down('d');await page.keyboard.down('s');
    try{
      await expect.poll(async()=>{
        const f=actor(await report(page));return f.x>5.1&&f.z>3.6;
      },{...poll,timeout:60000}).toBe(true);
    }finally{await page.keyboard.up('d');await page.keyboard.up('s');}
    await settle(page);
    await expect(call(page,'Climb corner')).toBeVisible({timeout:uiTimeout});
    await capture(page,info,'01-corner-before-guard-climb',log,{journey});
    cdp=await page.context().newCDPSession(page);
    const before=await report(page,false);
    // Prepare the held touch before the unchanged 210-tick perch window.
    await beginGuard(page,cdp);
    await page.keyboard.press('Digit1');
    await releaseGuardOnto(page,cdp,'Flip elbow');
    let visual;
    await expect.poll(async()=>{
      visual=observedMove(await report(page,false),{slot:0,move:'aerial_elbow',afterTick:before.latest.tick});
      return !!visual&&visual.frames>=3&&visual.travel>.15&&visual.articulation>.04;
    },{...poll,message:'No articulated flip elbow for the single-finger Guard release'}).toBe(true);
    const {started}=visual;
    expect(started.act).toBe('punch');expect(Number.isSafeInteger(started.pressId)).toBe(true);
    journey.push({stage:'guard-slide flip elbow',...visual});
    await capture(page,info,'02-guard-slide-flip-elbow',log,{journey});
    await expect.poll(async()=>['ready','stun'].includes(actor(await report(page)).mode),poll).toBe(true);
    await expect(pad(page,'guard')).toHaveAttribute('aria-pressed','false');
    const r=await healthy(page,log);
    expect(r.receipts.filter(e=>e.slot===0&&e.pressId===started.pressId&&e.status==='started')).toHaveLength(1);
    expect(r.events.filter(e=>e.type==='takeoff'&&e.slot===0&&e.t>=before.latest.tick&&/Somersault/.test(e.label))).toHaveLength(1);
    const outcomes=r.events.filter(e=>e.slot===0&&e.t>=started.tick&&e.contact?.kind==='aerial');
    expect(outcomes).toHaveLength(1);expect(outcomes[0].type).toMatch(/^dive-(hit|miss)$/);
    if(outcomes[0].type==='dive-miss')expect(r.latest.players[1].hp).toBe(before.latest.players[1].hp);
    expect(r.receiptTotals[0].started).toBe(2);
    expect(count(r,'climb')).toBe(1);expect(count(r,'jump')).toBe(0);
    journey.push({stage:'landing recovery',outcome:outcomes[0]});
    await capture(page,info,'03-flip-elbow-recovery',log,{journey});
  }catch(error){
    await capture(page,info,'99-flip-follow-through-failure',log,{journey,error:error.message}).catch(()=>{});
    throw error;
  }finally{
    if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]}).catch(()=>{});
    const saved=await evidence(page,info,'flip-follow-through',log,{journey});
    await info.attach('flip-follow-through-telemetry',{path:saved.path,contentType:'application/json'});
  }
});
