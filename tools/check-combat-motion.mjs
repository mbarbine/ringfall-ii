// tools/check-combat-motion.mjs
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
  const page=await browser.newPage({viewport:{width:1366,height:910}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('requestfailed',request=>errors.push(request.url()));
  page.setDefaultTimeout(5000);
  const viewer=new URL('../docs/research/combat-atlas/motion.html',import.meta.url);
  await page.goto(viewer.href+'#env_table_crash,env_chair_thrust');
  const [a,b]=await page.locator('#cards article').all();
  const text=card=>card.locator('small').innerText();
  const jump=(card,name)=>card.getByRole('button',{name,exact:true}).click();
  await jump(a,'Surface · 97');
  assert.match(await text(a),/tick 97$/);
  await jump(a,'Landing · 111');
  assert.match(await text(a),/tick 111$/);
  await page.click('#back');
  assert.match(await text(a),/tick 110$/);
  await page.click('#next');
  assert.match(await text(a),/tick 111$/);
  assert.match(await b.locator('.restriction').innerText(),/No verified command/);
  assert.match(await b.locator('.sample').innerText(),/Chair overhead/);
  assert.match(await b.locator('svg title').textContent(),/^env_chair_overhead /);
  await b.locator('.track').selectOption({index:1});
  assert.match(await b.locator('svg').textContent(),/P2 RUN/);
  await a.locator('.track').selectOption('archive');
  assert.equal(await a.locator('.events button').count(),0);
  assert.match(await a.locator('.sample').innerText(),/suplex/);
  for(const [queue,count] of [['fitted',45],['nearby',19],['blocked',13],['unclear',32],['shared',93]]){
    await page.selectOption('#queue',queue);
    assert.equal(await page.innerText('#count'),count+' / 539 entries');
  }
  await page.fill('#search','exploder_suplex');
  await page.click('#compare');
  assert.equal(await page.innerText('#notice'),'Identical displayed coordinates');
  await page.click('#reset');
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:844});
    for(const id of ['env_table_crash','env_ladder_leap','ground_head_bop','env_speaker_crash']){
      await page.fill('#search',id);
      await a.locator('select').first().selectOption(id);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,id);
      assert.equal(await a.locator('.track').isDisabled(),id==='env_ladder_leap');
      for(const view of ['side','reverse','oblique','top','front']){
        await page.selectOption('#angle',view);
        assert.doesNotMatch(await a.locator('svg').evaluate(el=>el.outerHTML),/Infinity|undefined|NaN/);
      }
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Paired review passed in Chromium '+browser.version()+' at 1366 and 390 px');
}finally{await browser.close()}
