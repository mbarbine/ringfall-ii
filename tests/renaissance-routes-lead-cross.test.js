import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,enableOpenRulesExhibition,step,stepOpenRulesExhibition} from '../src/simulation.js';
import {extensionRecipes,leadCrossVersion,selectLeadCrossBook,comboMayContinue} from '../src/modern-combo-catalog.js';
import {recipesFor,recipesForMatch} from '../src/impact.js';
import {moveAt} from '../src/league.js';
import {matchesButton} from '../src/combat-intent.js';
import {discover,drive,openRoute,optionsFor,scripts} from '../tools/renaissance/routes-input.mjs';
import {leadCrossCard,compareBooks,measureLeadCross,verifyLeadCross} from '../tools/renaissance/routes-lead-cross.mjs';

const version='lead-cross-v1';
test('only the explicit offline book continues a confirmed PPKP with Punch',()=>{
  assert.equal(leadCrossVersion,version);
  const card=leadCrossCard(0,version);
  assert.deepEqual(card.inputs.map(i=>i.act),['punch','punch','kick','punch','punch']);
  assert.equal(Object.keys(extensionRecipes).length,21);
  assert.equal(Object.keys(recipesFor(39)).length,14);
  assert.ok(scripts(0).every(s=>!Object.hasOwn(s,'bookVersion')&&s.expected!=='combo'));
  const parent=recipesForMatch({version:39},true);
  const {m}=openRoute(card),trial=recipesForMatch(m,true);
  assert.equal(recipesForMatch(m),recipesFor(39));
  assert.equal(recipesForMatch(m,true),trial);
  assert.equal(recipesForMatch(JSON.parse(JSON.stringify(m)),true),parent);
  assert.ok(!JSON.stringify(m).includes(version));
  assert.ok(Object.isFrozen(trial)&&Object.isFrozen(trial.PPKPP));
  assert.deepEqual(trial,{...parent,PPKPP:{name:'Lead Cross',move:'combo'}});
  assert.equal(matchesButton(trial.PPKPP.move,'punch'),true);
  assert.equal(comboMayContinue(trial,'PPKP','P'),true);
  assert.equal(comboMayContinue(trial,'PPKP','K'),false);
  assert.equal(comboMayContinue(trial,'PPKPP'),false);
  assert.equal(comboMayContinue(parent,'PPKP','P'),false);
  assert.equal(parent.PPKPP,undefined);
  assert.throws(()=>selectLeadCrossBook(m,version));
  assert.throws(()=>stepOpenRulesExhibition(structuredClone(m),{0:{},1:{}}));
});

test('unknown, missing, nonlocal and late book choices fail closed',()=>{
  const card=leadCrossCard(1,version),options=optionsFor(card);
  for(const value of [null,undefined,0,'','lead-cross-v2',{},true]){
    assert.throws(()=>openRoute({...card,bookVersion:value}));
    assert.throws(()=>compareBooks(0,value,[]));
  }
  for(const kind of ['repeat','recipe','direct'])assert.throws(()=>openRoute({...card,kind}));
  for(const mode of ['online','training'])assert.throws(()=>selectLeadCrossBook(createMatch({...options,mode}),version));
  const plain=enableOpenRulesExhibition(createMatch({...options,bookVersion:version}));
  stepOpenRulesExhibition(plain,{0:{bookVersion:version},1:{}});
  assert.equal(recipesForMatch(plain,true).PPKPP,undefined);
  assert.throws(()=>selectLeadCrossBook(plain,version));
  assert.throws(()=>compareBooks(0,version,[{tick:2,count:1,packet:{0:{},1:{}}}]));
  assert.throws(()=>compareBooks(0,version,[{tick:1,count:1025,packet:{0:{},1:{}}}]));
});

test('a blocked or expired fourth strike cannot earn the fifth recipe',()=>{
  const card=leadCrossCard(0,version),pick=discover(card).visits[3];
  assert.equal(pick.move,'rail_cross');
  const blocked=drive(card,{pick,guard:true});
  assert.equal(blocked.selected.outcome,'block');
  assert.ok(blocked.next.owned);
  assert.notEqual(blocked.next.move,'combo');
  const confirmed=drive(card,{pick}),{m,advance}=openRoute(card);
  for(const {tick,count,packet} of confirmed.tape){
    if(tick===confirmed.next.tick)break;
    for(let i=0;i<count;i++)advance(m,structuredClone(packet));
  }
  const f=m.players[0];
  assert.equal(f.combo.code,'PPKP');
  const deadline=f.combo.until;
  assert.ok(deadline>m.tick&&deadline<=m.tick+96);
  while(m.tick<=deadline)advance(m,{0:{},1:{}});
  advance(m,structuredClone(confirmed.tape.at(-1).packet));
  assert.equal(f.actionPressId,confirmed.next.pressId);
  assert.notEqual(f.action,'combo');
});

for(const seat of [0,1])test('fresh PPKPP earns a physical Lead Cross and replays both outcomes in seat '+seat,async t=>{
  const sample=await measureLeadCross(seat,version);
  assert.deepEqual(sample.issues,[]);
  assert.equal(sample.pick.beat,4);
  assert.equal(sample.card.bookVersion,version);
  const saved=JSON.parse(JSON.stringify(sample));
  verifyLeadCross(saved,seat,version);
  assert.throws(()=>verifyLeadCross(saved,seat,'lead-cross-v2'));
  assert.throws(()=>verifyLeadCross(saved,1-seat,version));
  const packet=saved.hit.tape.find(row=>row.packet[seat].pressId===5).packet;
  packet[seat].move='combo';
  assert.throws(()=>verifyLeadCross(saved,seat,version),/Unexpected Lead Cross press/);
  delete packet[seat].move;
  saved.hit.comparison.trial.authority='changed';
  assert.throws(()=>verifyLeadCross(saved,seat,version),/replay differs/);
  for(const [i,r] of [sample.hit,sample.guard].entries()){
    t.diagnostic([seat,r.selected.outcome,r.selected.tick,r.selected.contact,r.skin.from,r.skin.to,r.skin.gapM].join(' '));
    assert.deepEqual(r.issues,[]);
    assert.equal(r.selected.move,'combo');
    assert.equal(r.selected.prefix,'PPKP');
    assert.ok(r.visits.slice(0,4).every(v=>v.owned&&v.outcome==='hit'&&v.events===1));
    assert.equal(r.visits[3].move,'rail_cross');
    assert.ok(Math.abs(r.selected.spent-moveAt('combo',39).staminaCost)<1e-7);
    assert.equal(r.selected.outcome,i?'block':'hit');
    assert.equal(r.selected.combo,!i);
    assert.equal(r.skin.tick,r.selected.contact);
    assert.match(r.skin.from,/Hand$/);
    assert.ok(r.skin.gapM<=.1);
    assert.ok(r.tape.every(row=>Object.values(row.packet).every(c=>!('move' in c)&&!('bookVersion' in c))));
    assert.deepEqual(r.tape.filter(row=>row.packet[seat].act).map(row=>row.packet[seat].act),
      ['punch','punch','kick','punch','punch','punch']);
    assert.equal(r.comparison.trial.authority,r.authority);
    assert.equal(r.comparison.trial.starts[4].move,'combo');
    assert.equal(r.comparison.exhibition.starts[3].move,'rail_cross');
    for(const control of [r.comparison.standard,r.comparison.exhibition]){
      assert.equal(control.ticks,r.ticks);
      assert.ok(!control.starts.some(s=>s.move==='combo'));
      assert.notEqual(control.authority,r.authority);
    }
    // Even an experiment-enrolled identity must use standard rules if
    // the normal authority entry is called. No experimental packet exists.
    const {m}=openRoute(sample.card),plain=createMatch(sample.options);
    for(const {count,packet} of r.tape)for(let n=0;n<count;n++){
      step(m,structuredClone(packet));
      step(plain,structuredClone(packet));
      assert.equal(JSON.stringify(m),JSON.stringify(plain));
    }
  }
});
