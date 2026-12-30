// tests/motion-observer.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {createLocalCombatLearning} from '../src/combat-learning.js';
import {createMotionObserver,resolvedStrikeFamily} from '../src/motion-observer.js';
import {motionLabOptions} from '../src/motion-lab-exchange.js';
import {createMotionLabReplay} from '../src/motion-lab-replay.js';
import {recordMotionLabBout} from './helpers/motion-lab-bout.js';
import {simulate} from '../tools/dockyard/episode.js';
import {rehearsalRate,exchangeTempo} from '../tools/dockyard/replay-tempo.js';
import {studyCards,predictors} from '../tools/dockyard/strike-study.mjs';

for (const actor of [0,1]) for (const act of ['punch','kick']) for (const result of ['hit','block','short']) {
  test('resolved '+act+' · seat '+actor+' · '+result, () => {
    const learning=createLocalCombatLearning(), options=learning.prepare(motionLabOptions({approach:result==='short'}));
    const m=createMatch(options), observer=createMotionObserver(m);
    learning.start(m,{humanSlots:[0]});
    for(let t=0;t<60;t++){
      step(m,{[actor]:t===2?{act}:{}, [1-actor]:{guard:result==='block'}});
      observer.observe(m);
      learning.observe(m);
      learning.observe(m);
    }
    const rows=observer.rows();
    assert.equal(rows.length,1);
    const [r]=rows;
    assert.deepEqual([r.family,r.attacker,r.defender,r.outcome,r.startTick],[act,actor,1-actor,result,3]);
    assert.ok(r.recoveryTick>r.tick);
    assert.equal(r.opening.tick,2);
    assert.equal(r.opening.guarding,result==='block');
    assert.equal(r.opening.family,act);
    assert.equal(learning.status(m).observed,actor===1?1:0);
    assert.deepEqual(learning.prepare(options).cpuLearning.entries,[]);
    r.opening.rangeM=-10;
    assert.ok(observer.rows()[0].opening.rangeM>=0);
  });
}

test('the next local match learns misses and blocks once, with the original v2 prior schema',()=>{
  const learning=createLocalCombatLearning(),opts=learning.prepare({...motionLabOptions(),format:'sprint'});
  const match=createMatch(opts),observer=createMotionObserver(match);
  learning.start(match,{humanSlots:[0]});
  while(!match.result && match.tick<match.limit){
    step(match,match.tick<170?{0:{guard:true},1:match.tick===0?{act:'kick'}:match.tick===90?{act:'punch'}:{x:-1}}:{0:{}});
    observer.observe(match);learning.observe(match);
  }
  assert.ok(match.result);
  const rows=observer.rows().filter(r=>r.attacker===1&&['kick','punch'].includes(r.family));
  assert.ok(rows.some(r=>r.outcome==='short'));
  assert.ok(rows.some(r=>['block','parry'].includes(r.outcome)));
  assert.equal(learning.finish(match).observed,rows.length);
  const next=learning.prepare(opts).cpuLearning.entries[0];
  assert.equal(next.bouts,1);
  assert.ok(next.punch.block>0 && next.kick.miss>0);
  assert.deepEqual(match.options.cpuLearning.entries,[]);
});

test('unrelated or stale misses never borrow a strike action',()=>{
  const miss={type:'miss',attacker:0,defender:1,outcome:'short',t:11,move:'jab'};
  const attack={slot:0,mode:'attack',action:'jab',strikeKey:'P',target:1,actionStartedAt:1};
  assert.equal(resolvedStrikeFamily(miss,attack),'punch');
  for(const patch of [{slot:1},{target:0},{action:'prop'},{mode:'ready'},{actionStartedAt:12},{strikeKey:null}])
    assert.equal(resolvedStrikeFamily(miss,{...attack,...patch}),null);
});

test('scripted Dockyard and the independent observer agree on both phases and both seats',()=>{
  for (const seat of [0,1]) for(const reversal of [false,true]){
    const episode=simulate({seat,reversal});
    const m=createMatch(episode.options),observer=createMotionObserver(m);
    for(const row of episode.frames.slice(1)){
      step(m,structuredClone(row.commands));observer.observe(m);
    }
    const [r]=observer.rows();
    const tempo=exchangeTempo({start:0,end:episode.frames.length-1},[r]);
    for(const {match} of episode.frames)
      assert.equal(rehearsalRate('exchanges',episode.beat,match.tick,false),1/tempo.costs[match.tick]);
    assert.equal(rehearsalRate('exchanges',episode.beat,r.tick,true),1);
    assert.equal(rehearsalRate('.125',episode.beat,r.tick,false,.25),.125);
    assert.equal(r.family,reversal?'reversal':'throw');
    assert.equal(r.startTick,episode.marks.find(mark=>mark.label==='Tie-up').tick);
    assert.equal(r.tick,episode.beat);
    assert.equal(r.recoveryTick,episode.ready[r.attacker]);
    assert.equal(r.defenderReadyTick,episode.ready[r.defender]);
    assert.deepEqual(m,episode.frames.at(-1).match);
  }
});

test('verified review binds pre-roll features, censored recovery and access to the tape deadline',async()=>{
  const {tape,frames}=recordMotionLabBout();
  let at=tape.createdAt;
  const review=createMotionLabReplay(tape,{now:()=>at});
  const clip=await review.prepare(175,{yieldWork:async()=>{}});
  const [row]=clip.exchanges();
  assert.equal(row.tick,202);
  assert.equal(row.startTick,76);
  assert.equal(frames[202].players[row.attacker].mode,'ready');
  assert.equal(row.recoveryTick,202);
  assert.equal(row.defenderReadyTick,null);
  const separation=frame=>Math.hypot(frame.players[0].x-frame.players[1].x,frame.players[0].z-frame.players[1].z);
  assert.equal(row.rangeM,separation(frames[201]));
  assert.equal(row.closingMps,60*(separation(frames[200])-separation(frames[201])));
  row.move='changed';
  assert.equal(clip.exchanges()[0].move,'olympic_slam');
  at=tape.expiresAt;
  assert.throws(()=>clip.exchanges(),/expired/);
});

test('a skipped tick, stale object or missing event fails closed',()=>{
  for(const defect of ['skip','replace','missing']){
    const m=createMatch(motionLabOptions()), o=createMotionObserver(m);
    step(m,[{},{}]);
    if(defect==='skip')step(m,[{},{}]);
    if(defect==='missing')m.serial++;
    assert.throws(()=>o.observe(defect==='replace'?structuredClone(m):m),/Motion Lab/);
  }
});

test('reciprocal cards stay together and features exclude resolution and recovery data',()=>{
  const {development,holdout}=studyCards();
  for(const group of [development,holdout])for(let i=0;i<group.length;i+=2)
    assert.deepEqual(group[i+1],{...group[i],ids:group[i].ids.toReversed()});
  for(const card of holdout)assert.ok(development.every(c=>c.seed!==card.seed&&c.ids.every(id=>!card.ids.includes(id))));
  const sample={family:'kick',rangeM:1.5,closingMps:3,guarding:false};
  assert.deepEqual(predictors({...sample,tick:19,outcome:'short',recoveryTick:99}),[1,.5,.5,0,1]);
  assert.throws(()=>predictors({...sample,closingMps:null}),/Missing/);
});
