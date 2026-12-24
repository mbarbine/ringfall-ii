import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/arena-life.spec.js
import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';

const game=page=>page.evaluate(()=>window.frwfGameplayEvidence?.(false));
const house=page=>page.evaluate(()=>window.frwfArenaEvidence?.());
const poll={timeout:30000,intervals:[50,100,150]};

for(const mobile of [false,true])test.describe(mobile?'phone training arena life':'desktop training arena life',()=>{
  test.use({viewport:mobile?{width:390,height:844}:{width:960,height:600},hasTouch:mobile,isMobile:mobile});
  test('first Kick, real grapple and slam keep event-linked arena presentation live',async({page},info)=>{
    test.setTimeout(300000);
    const errors=[],assets=[],captures=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400&&/\.(glb|gltf|webp|wasm)(?:[?#]|$)/.test(r.url()))assets.push({url:r.url(),status:r.status()});});
    async function capture(name){
      const before=await house(page),file=info.outputPath(name+'.png');
      await page.screenshot({path:file,timeout:30000});
      captures.push({name,before,after:await house(page)});
      await info.attach(name,{path:file,contentType:'image/png'});
    }
    try {
      await page.goto('/?mode=training&drill=throw&gameplayEvidence=1&visualAudit=1');
      await openDeskSection(page,"custom-match");
      await page.locator('#venue').selectOption('dome');
      await page.locator('#player').selectOption('chad');
      await page.locator('#opponent').selectOption('dale');
      await page.locator('#controls').click();
      await page.locator('#graphics').selectOption('performance');
      await page.locator('#entrances').uncheck();
      await page.locator('#close-help').click();
      await page.locator('#start').click();
      await expect(page.locator('#overlay')).toBeHidden({timeout:90000});
      await expect.poll(async()=>(await game(page))?.totalFrames??0,poll).toBeGreaterThan(0);
      await expect.poll(async()=>(await house(page))?.gallery?.activeInstances??0,poll).toBeGreaterThan(0);
      // Sample only the read-only review hook. No match state is injected.
      await page.evaluate(()=>{
        window.arenaLifeSamples=[];
        const collect=()=>{
          const r=window.frwfArenaEvidence();
          if(r && (!window.arenaLifeSamples.length || r.tick!==window.arenaLifeSamples.at(-1).tick)){
            window.arenaLifeSamples.push(r);
            if(window.arenaLifeSamples.length>360)window.arenaLifeSamples.shift();
          }
          window.arenaLifeFrame=requestAnimationFrame(collect);
        };collect();
      });
      if(mobile)await page.locator('.buttons [data-primary][data-control="kick"]').tap();
      else await page.keyboard.press('k');
      await expect.poll(async()=>(await game(page)).receipts.filter(r=>r.slot===0&&r.act==='kick'&&r.status==='started').length,poll).toBe(1);
      await expect.poll(async()=>(await game(page)).latest.players[0].mode,poll).toBe('ready');
      await capture('01-first-kick-recovery');
      await page.keyboard.down('d');
      try{await expect.poll(async()=>parseFloat(await page.locator('#range').innerText()),poll).toBeLessThan(1.2);}
      finally{await page.keyboard.up('d');}
      if(mobile)await page.locator('.buttons [data-primary][data-control="grapple"]').tap();
      else await page.keyboard.press('l');
      const slam=page.locator('#calls [data-control=call3]').filter({hasText:'Slam ·'});
      await expect(slam).toBeVisible({timeout:30000});
      await slam.click();
      await expect.poll(async()=>(await game(page)).events.filter(e=>e.type==='throw'&&e.outcome==='hit').length,poll).toBeGreaterThan(0);
      await expect.poll(async()=>{
        const rows=await page.evaluate(()=>window.arenaLifeSamples);
        return rows.some(r=>['throw','break','near-fall','counter'].includes(r.board?.kind));
      },poll).toBe(true);
      await capture('02-slam-arena');
      const report=await game(page),rows=await page.evaluate(()=>window.arenaLifeSamples);
      expect(report.faults).toEqual([]);expect(errors).toEqual([]);expect(assets).toEqual([]);
      expect(report.impactIntegrity.duplicates).toBe(0);
      expect(report.impactIntegrity.lossOnMiss).toBe(0);
      // The ordinary throw drill keeps the official out of practice. A
      // separate Quick Match journey checks his live ringside tracking.
      expect(rows.every(r=>r.official?.visible===false)).toBe(true);
      expect(rows.some(r=>r.frontRow.some(f=>f.strength>.05))).toBe(true);
      expect(rows.some(r=>r.gallery.reacting>0)).toBe(true);
      for(const r of rows){
        expect(r.rules).toBe(39);
        // The portrait camera pulls back to fit both bodies after a slam.
        // The action must stay in front of the fog after that adjustment.
        expect(r.fog.near).toBeGreaterThan(r.fog.targetDistance);
        expect(r.fog.far-r.fog.near).toBeCloseTo(13);
        for(const line of Object.values(r.boardLines??{}))expect(line.width).toBeLessThanOrEqual(803);
        expect(r.signs).toHaveLength(5);
        expect(r.frame.seed).toBe(r.seed);
      }
    }finally{
      await page.evaluate(()=>cancelAnimationFrame(window.arenaLifeFrame)).catch(()=>{});
      const payload={base:process.env.FRWF_EVIDENCE_REVISION??'record source manifest alongside run',browser:page.context().browser()?.version(),
        viewport:page.viewportSize(),mobile,errors,assets,captures,report:await game(page).catch(()=>null),
        arena:await house(page).catch(()=>null),samples:await page.evaluate(()=>window.arenaLifeSamples??[]).catch(()=>[])};
      const file=info.outputPath('arena-life.json');await writeFile(file,JSON.stringify(payload,null,2));
      await info.attach('arena-life',{path:file,contentType:'application/json'});
    }
  });
});
