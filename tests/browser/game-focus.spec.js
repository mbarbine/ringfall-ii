import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/game-focus.spec.js
import {test,expect} from '@playwright/test';
import {pinQuickOpeningSeed} from './quick-opening-booking.mjs';
import {spearFollowup} from './quick-match-reference.mjs';
import {readSourceIdentity} from './source-identity.mjs';

const software=process.env.FRWF_SOFTWARE_COMPOSITOR==='1';
const poll={timeout:software?45000:15000,intervals:[100,250,500]};
const report=(page,compact=true)=>page.evaluate(small=>({
  gameplay:window.frwfGameplayEvidence?.(small)??null,
  visual:window.frwfVisualAudit?.()??null,
}),compact);

function monitor(page){
  const errors=[],assets=[],faults=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('crash',()=>errors.push('Browser page crashed'));
  page.on('console',message=>{
    if(/FRWF runtime fault|shader error|error compiling|validate_status/i.test(message.text()))
      faults.push(message.text());
  });
  page.on('response',response=>{
    if(response.status()>=400&&/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(response.url()))
      assets.push({status:response.status(),url:response.url()});
  });
  page.on('requestfailed',request=>{
    if(/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(request.url()))
      assets.push({error:request.failure()?.errorText,url:request.url()});
  });
  return {errors,assets,faults};
}

async function focusState(page,trace,stage){
  const state=await page.evaluate(()=>{
    const active=document.activeElement,game=document.querySelector('#game');
    const ancestors=[];
    for(let node=active;node;node=node.parentElement)
      ancestors.push(node.tagName.toLowerCase()+(node.id?'#'+node.id:node.classList.contains('mast')?'.mast':''));
    const rect=active?.getBoundingClientRect(),style=active&&getComputedStyle(active);
    const gameplay=window.frwfGameplayEvidence?.(true);
    return {
      focus:{id:active?.id??null,tag:active?.tagName??null,ancestors,
        label:active?.getAttribute('aria-label')??active?.textContent?.trim().slice(0,80)??null,
        inMast:!!active?.closest('.mast'),inGame:!!game?.contains(active),
        browserBoundary:active===document.body||active===document.documentElement,
        visible:!!rect?.width&&!!rect?.height&&style?.visibility==='visible'&&!active?.closest('[hidden]'),
        documentFocused:document.hasFocus()},
      gameVisible:!!game&&!game.hidden,helpOpen:!!document.querySelector('#help')?.open,
      overlay:!document.querySelector('#overlay')?.hidden,
      overlayTitle:document.querySelector('#overlay-title')?.textContent,
      tick:gameplay?.latest?.tick??null,phase:gameplay?.latest?.phase??null,
      livenessActive:gameplay?.liveness?.active??null,
      audio:document.querySelector('#live-audio')?.getAttribute('aria-pressed'),
    };
  });
  trace.push({stage,...state});
  return state;
}

async function capture(page,info,trace,log){
  const evidence={...readSourceIdentity(),
    browser:page.context().browser()?.version(),viewport:page.viewportSize(),
    softwareCompositor:software,input:'ordinary clicks and native keyboard events',
    trace,...log,observers:await report(page,false).catch(error=>({readError:error.message})),
    screenshotError:null};
  try{
    await info.attach('game-focus',{body:await page.screenshot({timeout:software?30000:10000}),contentType:'image/png'});
  }catch(error){evidence.screenshotError=error.message;}
  await info.attach('game-focus-evidence',{body:JSON.stringify(evidence,null,2),contentType:'application/json'});
}

async function journey(page,info,run){
  const log=monitor(page),trace=[];
  try{
    await run(trace);
    const observed=await report(page);
    expect(observed.gameplay?.faults).toEqual([]);
    expect(log.errors).toEqual([]);expect(log.assets).toEqual([]);expect(log.faults).toEqual([]);
  }finally{await capture(page,info,trace,log);}
}

async function openQuick(page,seed,duringOpening){
  await page.goto('/?gameplayEvidence=1&visualAudit=1');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('performance');
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
  await openDeskSection(page,"custom-match");
  await page.locator('#player').selectOption('chad');
  await page.locator('#opponent').selectOption('dale');
  await page.evaluate(pinQuickOpeningSeed,seed);
  // Arm a time-sensitive native press before the match clock starts.
  // A desk assertion can otherwise consume the entire knockdown.
  await Promise.all([duringOpening?.(),page.locator('#quick').click()]);
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect(page.locator('#intro')).toBeHidden();
  await expect(page.locator('#pace')).toHaveText('1×');
}

async function startQuick(page,trace){
  // The opponent can legally knock us down before the first input. Keep
  // the UI tests on a reproducible card and test that rejection below.
  await openQuick(page,17);
  await page.keyboard.press('j');
  await expect.poll(async()=>{
    const r=await report(page);
    return r.gameplay?.metadata?.seed===17&&r.gameplay.latest?.tick>0&&r.gameplay.totalFrames>0&&
      r.visual?.rows.some(row=>row.act==='punch'&&row.status==='started')===true;
  },poll).toBe(true);
  await focusState(page,trace,'Quick Match opening Punch');
}

test('live keyboard navigation never reaches the covered match-desk mast',async({page},info)=>{
  await journey(page,info,async trace=>{
    await startQuick(page,trace);
    await page.locator('#live-audio').click();
    const origin=await focusState(page,trace,'click visible Match sound');
    expect(origin.focus.id).toBe('live-audio');
    const reverse=[];
    for(let index=1;index<=3;index++){
      await page.keyboard.press('Shift+Tab');
      reverse.push(await focusState(page,trace,'Shift+Tab '+index));
    }
    // Preserve the ordinary user-visible consequence on a failing baseline;
    // the covered-focus assertion below remains mandatory in either case.
    if(reverse.at(-1).focus.inMast&&reverse.at(-1).focus.id==='controls'){
      await page.keyboard.press('Space');
      const opened=await focusState(page,trace,'covered Controls activated with native Space');
      if(opened.helpOpen&&Number.isSafeInteger(opened.tick)){
        try{
          await expect.poll(async()=>(await report(page)).gameplay.latest.tick,
            {timeout:15000,intervals:[250,500,1000]}).toBeGreaterThan(opened.tick+1);
        }catch(error){trace.push({stage:'covered Controls clock progress unavailable',error:error.message});}
        await focusState(page,trace,'covered Controls clock after observation');
      }
    }
    // Native tab navigation may cross the browser boundary; it must not enter
    // visually covered page controls or require a new focus trap to be safe.
    expect(reverse.filter(state=>state.focus.inMast),JSON.stringify(trace)).toEqual([]);
    for(const state of reverse){
      expect(state.gameVisible).toBe(true);
      expect(state.focus.browserBoundary||(state.focus.inGame&&state.focus.visible),JSON.stringify(state)).toBe(true);
      expect(state.helpOpen).toBe(false);
    }
    await expect(page.locator('#overlay')).toBeHidden();
  });
});

test('visible Match sound keeps native Space and Enter without a combat Jump',async({page},info)=>{
  await journey(page,info,async trace=>{
    await startQuick(page,trace);
    const button=page.locator('#live-audio');
    await button.click();
    const origin=await focusState(page,trace,'click visible Match sound');
    expect(origin.focus.id).toBe('live-audio');
    expect(['true','false']).toContain(origin.audio);
    const before=await report(page,false);
    const lastReceipt=Math.max(0,...before.gameplay.receipts.filter(row=>row.slot===0).map(row=>row.seq));
    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-pressed',String(origin.audio!=='true'));
    expect((await focusState(page,trace,'native Space toggles sound')).focus.id).toBe('live-audio');
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-pressed',origin.audio);
    expect((await focusState(page,trace,'native Enter toggles sound')).focus.id).toBe('live-audio');
    await expect.poll(async()=>(await report(page)).gameplay.latest.tick,poll).toBeGreaterThan(before.gameplay.latest.tick+6);
    const after=await report(page,false);
    expect(after.gameplay.receipts.filter(row=>row.slot===0&&row.seq>lastReceipt&&row.act==='jump')).toEqual([]);
    expect(after.gameplay.latest.phase).toBe('live');
    await expect(page.locator('#help')).not.toBeVisible();
    await expect(page.locator('#overlay')).toBeHidden();
  });
});

test('pause Controls preserves the stopped clock and desk/archive restore mast keyboard access',async({page},info)=>{
  await journey(page,info,async trace=>{
    await startQuick(page,trace);
    await page.locator('#pause').click();
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    const paused=await focusState(page,trace,'Pause');
    expect(paused.livenessActive).toBe(false);
    const pauseControls=page.locator('#overlay-actions').getByRole('button',{name:'Controls',exact:true});
    await pauseControls.click();
    await expect(page.locator('#help')).toBeVisible();
    await page.waitForTimeout(750);
    const help=await focusState(page,trace,'Controls while paused');
    expect(help.tick).toBe(paused.tick);
    expect(help.livenessActive).toBe(false);
    await page.locator('#close-help').click();
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    await expect(page.locator('#overlay')).toBeVisible();
    await page.waitForTimeout(350);
    expect((await focusState(page,trace,'Back returns to Pause')).tick).toBe(paused.tick);
    await pauseControls.click();
    await expect(page.locator('#help')).toBeVisible();
    await focusState(page,trace,'reopen paused Controls before Escape');
    await page.keyboard.press('Escape');
    await expect(page.locator('#help')).not.toBeVisible();
    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    await expect(pauseControls).toBeFocused();
    await page.waitForTimeout(350);
    const escaped=await focusState(page,trace,'native Escape returns to Pause');
    expect(escaped.tick).toBe(paused.tick);
    expect(escaped.livenessActive).toBe(false);
    await page.locator('#overlay-actions').getByRole('button',{name:'Resume',exact:true}).click();
    await expect(page.locator('#overlay')).toBeHidden();
    await page.keyboard.press('k');
    await expect.poll(async()=>(await report(page)).gameplay.latest.tick,poll).toBeGreaterThan(paused.tick);
    await focusState(page,trace,'Resume and Kick');
    await page.locator('#pause').click();
    await page.locator('#overlay-actions').getByRole('button',{name:'Match desk',exact:true}).click();
    await expect(page.locator('#desk')).toBeVisible();
    await expect(page.locator('#game')).toBeHidden();
    await page.locator('#audio').click();
    await focusState(page,trace,'click desk Sound');
    await page.keyboard.press('Shift+Tab');
    await focusState(page,trace,'desk Shift+Tab to Theme');
    await page.keyboard.press('Shift+Tab');
    const controls=await focusState(page,trace,'desk Shift+Tab to Controls');
    expect(controls.focus.id).toBe('controls');
    expect(controls.focus.inMast).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.locator('#help')).toBeVisible();
    await focusState(page,trace,'desk native Enter opens Controls');
    await page.keyboard.press('Escape');
    await expect(page.locator('#help')).not.toBeVisible();
    await expect(page.locator('#desk')).toBeVisible();
    await page.locator('[data-page="archive"]').click();
    await expect(page.locator('#archive')).toBeVisible();
    await expect(page.locator('#game')).toBeHidden();
    await focusState(page,trace,'click Archive navigation');
    await page.keyboard.press('Tab');
    const archiveControls=await focusState(page,trace,'Archive Tab to Controls');
    expect(archiveControls.focus.id).toBe('controls');
    expect(archiveControls.focus.inMast).toBe(true);
    await page.keyboard.press('Space');
    await expect(page.locator('#help')).toBeVisible();
    await focusState(page,trace,'Archive native Space opens Controls');
    await page.keyboard.press('Escape');
    await expect(page.locator('#help')).not.toBeVisible();
    await expect(page.locator('#archive')).toBeVisible();
    await expect(page.locator('#controls')).toBeFocused();
  });
});

test('held Escape owns one pause transition and never resumes after closing Controls',async({page},info)=>{
  await journey(page,info,async trace=>{
    await startQuick(page,trace);
    const overlay=page.locator('#overlay');
    const title=page.locator('#overlay-title');
    const help=page.locator('#help');
    await page.keyboard.down('Escape');
    let paused;
    try{
      await expect(overlay).toBeVisible();
      await expect(title).toHaveText('Paused');
      paused=await focusState(page,trace,'initial Escape down');
      expect(paused.livenessActive).toBe(false);
      for(let i=0;i<3;i++){
        await page.keyboard.down('Escape');
        await expect(overlay).toBeVisible();
        await expect(title).toHaveText('Paused');
        const repeat=await focusState(page,trace,'held Escape repeat '+i);
        expect(repeat.tick).toBe(paused.tick);
        expect(repeat.livenessActive).toBe(false);
      }
    }finally{await page.keyboard.up('Escape');}
    await page.locator('#overlay-actions').getByRole('button',{name:'Controls',exact:true}).click();
    await expect(help).toBeVisible();
    await page.keyboard.down('Escape');
    try{
      await expect(help).not.toBeVisible();
      await page.keyboard.down('Escape');
      await expect(overlay).toBeVisible();
      await expect(title).toHaveText('Paused');
      const closed=await focusState(page,trace,'held Escape after native dialog close');
      expect(closed.tick).toBe(paused.tick);
      expect(closed.livenessActive).toBe(false);
    }finally{await page.keyboard.up('Escape');}
    await page.keyboard.press('Escape');
    await expect(overlay).toBeHidden();
    await expect.poll(async()=>(await report(page)).gameplay.latest.tick,poll).toBeGreaterThan(paused.tick);
    await focusState(page,trace,'new Escape press resumes');
  });
});

test('an opening Spear reports recovery on a busy Punch and allows a fresh keyboard press',async({page},info)=>{
  await journey(page,info,async trace=>{
    await openQuick(page,1292722793,async()=>{
      await page.waitForFunction(()=>{
        const g=window.frwfGameplayEvidence?.('poll');
        return g?.metadata?.seed===1292722793&&g.latest?.tick>=32&&g.latest.players[0].mode==='down'&&
          g.events.some(e=>e.t===27&&e.slot===1&&e.move==='spear'&&e.outcome==='hit');
      },null,{timeout:poll.timeout});
      await page.keyboard.press('j');
      await expect(page.locator('#feed')).toHaveText('Recovering');
    });
    const first=await report(page,false);
    const inputs=g=>g.receipts.filter(r=>r.slot===0);
    const rejected=inputs(first.gameplay);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({act:'punch',pressId:1,status:'rejected',reason:'busy'});
    expect(rejected[0].tick).toBeGreaterThan(27);
    expect(rejected[0].pressedAt).toBe(rejected[0].tick);
    expect(first.visual.rows).toContainEqual(expect.objectContaining({pressId:1,status:'rejected',frames:0}));
    await focusState(page,trace,'opening Spear refusal');
    await page.waitForFunction(()=>{
      const m=window.frwfGameplayEvidence(true).latest;
      return m?.tick>=217&&m.players[0].mode==='ready';
    },null,{timeout:poll.timeout});
    await page.keyboard.press('j');
    await expect.poll(async()=>(await report(page)).visual.rows.some(r=>
      r.act==='punch'&&r.pressId===2&&r.status==='started'&&r.frames>0),poll).toBe(true);
    const end=await report(page,false);
    const received=inputs(end.gameplay);
    expect(received).toHaveLength(2);
    const fresh=received[1];
    expect(fresh).toMatchObject({pressId:2,act:'punch',status:'started',pressedAt:fresh.tick});
    expect(fresh.tick).toBeGreaterThan(217);
    // The CPU keeps moving while the native key travels. Reproduce both
    // actual input ticks and require the exact resulting move and instance.
    const expected=spearFollowup(rejected[0].tick,fresh.tick);
    expect(expected).toHaveLength(2);
    expect(expected[1]).toMatchObject({pressId:2,act:'punch',status:'started'});
    expect(received).toEqual([rejected[0],expect.objectContaining({
      move:expected[1].move,actionInstance:expected[1].actionInstance})]);
    expect(end.visual.rows).toContainEqual(expect.objectContaining({
      pressId:2,move:fresh.move,actionInstance:fresh.actionInstance,status:'started'}));
    await focusState(page,trace,'fresh Punch after recovery');
  });
});
