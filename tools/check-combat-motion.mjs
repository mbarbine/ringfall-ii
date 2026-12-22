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
  assert.equal(await b.locator('.restriction').innerText(),'');
  assert.match(await b.locator('.sample').innerText(),/Thrust · env_chair_thrust/);
  assert.match(await b.locator('svg title').textContent(),/^env_chair_thrust /);
  await b.locator('.track').selectOption({index:1});
  assert.match(await b.locator('svg').textContent(),/P2 RUN/);
  await a.locator('.track').selectOption('archive');
  assert.equal(await a.locator('.events button').count(),0);
  assert.match(await a.locator('.sample').innerText(),/suplex/);
  for(const [queue,count] of [['fitted',113],['ringside',79],['gaps',61],['no-preset-piece',24],['not-portable',16],
      ['break-only',4],['surface-comparison',14],['observed-held',2],['observed-mat',3],['nearby',21],['blocked',40],['unclear',32],['shared',93]]){
    await page.selectOption('#queue',queue);
    assert.equal(await page.innerText('#count'),count+' / 539 entries');
  }
  await page.selectOption('#queue','gaps');
  const selector=a.locator('select').first();
  const gaps=await selector.locator('option').evaluateAll(items=>items.map(item=>item.value));
  assert.equal(new Set(gaps).size,61);
  let comparisons=0;
  for(const id of gaps){
    await selector.selectOption(id);
    assert.ok((await a.locator('.restriction').innerText()).includes('catalog ID '+id+'.'));
    assert.equal(await a.locator('.track').isDisabled(),false,id);
    const labels=await a.locator('.track option').allTextContents();
    assert.ok(labels.at(-1).startsWith('Archive'));
    for(const seat of [1,2]){
      const name=labels[seat-1];
      assert.ok(name.startsWith('Ringside · P'+seat+' · '+id+' · '),name);
      await a.locator('.track').selectOption({label:name});
      assert.ok((await a.locator('.sample').innerText()).endsWith('recorded '+id),id);
      const buttons=await a.locator('.events button').allTextContents();
      assert.equal(buttons.length,2,id);
      assert.match(buttons[0],/^(Hit|Surface|Grip|Squeeze) · [0-9]+$/);
      assert.match(buttons[1],/^Ready · [0-9]+$/);
    }
    const other=labels.slice(2,-1);
    if(other.length){
      assert.ok(other.length>=2 && other.every(s=>
        s.startsWith('Comparison · ')&&!s.includes(' · '+id+' · ')),id);
      comparisons++;
    }
    assert.doesNotMatch(await a.locator('svg').evaluate(el=>el.outerHTML),/Infinity|undefined|NaN/);
  }
  assert.equal(comparisons,21);
  await page.selectOption('#queue','shared');
  await page.fill('#search','exploder_suplex');
  await page.click('#compare');
  assert.equal(await page.innerText('#notice'),'Identical displayed coordinates');
  await page.click('#reset');
  for(const [id,source,button] of [['slam','dockyard_powerslam','Hit · 73'],
    ['clutch','event:pressure','Hold · 55'],['leg_drag','event:drag','Drag · 26'],
    ['leg_drag','pull_out','Hit · 60']]){
    await a.locator('select').first().selectOption(id);
    assert.ok((await a.locator('.restriction').innerText()).includes('catalog ID '+id+'.'));
    const choices=await a.locator('.track option').allTextContents();
    for(const seat of [1,2]){
      const label=choices.find(name=>name.includes('P'+seat+' · '+source+' · '));
      assert.ok(label,source);
      await a.locator('.track').selectOption({label});
      assert.ok((await a.locator('.sample').innerText()).endsWith('recorded '+source));
      await jump(a,button);
      assert.ok((await text(a)).endsWith('tick '+button.split(' ').at(-1)));
    }
  }
  // Check direct and comparison tracks independently, including the original
  // elbow, plunge and stomp recordings in their own registry entries.
  for(const move of ['ground','ground_punch','ground_head_bop','standing_stomp','elbow_drop','head_plunge']){
    await selector.selectOption(move);
    const track=a.locator('.track');
    const options=await track.locator('option').allTextContents();
    for(const seat of [1,2])for(const [command,input,result] of [
      ['Hold Guard','Guard','Blocked'],['Roll away','Roll','Evaded']
    ]){
      const label=options.find(s=>s.startsWith('P'+seat+' · '+move+' · ')&&s.endsWith(command));
      assert.ok(label,move+' '+command);
      await track.selectOption({label});
      assert.equal(await a.locator('.restriction').innerText(),'');
      const buttons=await a.locator('.events button').allTextContents();
      assert.equal(buttons.length,3);
      assert.equal(buttons[0],input+' · '+(move.startsWith('ground')?3:7));
      assert.ok(buttons[1].startsWith(result+' · '));
      assert.ok(buttons[2].startsWith('Ready · '));
      for(const button of buttons){
        await jump(a,button);
        assert.ok((await text(a)).endsWith('tick '+button.split(' ').at(-1)));
      }
    }
  }
  for(const width of [1366,390]){
    await page.setViewportSize({width,height:844});
    for(const id of ['env_table_crash','env_ladder_leap','ground_head_bop','env_speaker_crash']){
      await page.fill('#search',id);
      await a.locator('select').first().selectOption(id);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,id);
      assert.equal(await a.locator('.track').isDisabled(),false,id);
      for(const view of ['side','reverse','oblique','top','front']){
        await page.selectOption('#angle',view);
        assert.doesNotMatch(await a.locator('svg').evaluate(el=>el.outerHTML),/Infinity|undefined|NaN/);
      }
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Paired review passed in Chromium '+browser.version()+' at 1366 and 390 px');
}finally{await browser.close()}
