// tests/impact-tempo.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {motionLabOptions,motionLabAttackInput} from '../src/motion-lab-exchange.js';
import {createImpactTempo,allowImpactTempo} from '../src/impact-tempo.js';
import {combatCredit,maximumCombatCredit} from '../src/combat-clock.js';
import {cycle,rates} from '../src/director.js';
import {normalizeTuning} from '../src/ultra.js';
import {replayState} from '../src/replay-tape.js';

test('manual pace overrides impact easing and cycles back to normal',()=>{
  const match=createMatch(motionLabOptions()), settings={impactSlowMotion:true}, tuning=normalizeTuning();
  const allowed=(...args)=>allowImpactTempo(match,settings,tuning,...args);
  assert.equal(allowed(1,false,false,false),true);
  assert.equal(allowImpactTempo(match,{},tuning,1),false);
  for(const flags of [[true,false,false],[false,true,false],[false,false,true]])
    assert.equal(allowed(1,...flags),false);
  for(const changes of [{speed:.95},{hands:.85},{hold:.3},{slam:1}])
    assert.equal(allowImpactTempo(match,settings,{...tuning,...changes},1),false);
  for(const mode of ['training','online','tag'])
    assert.equal(allowImpactTempo({...match,options:{mode}},settings,tuning,1),false);
  let pace=1;
  for(const next of [.85,.7,.5,.25,1]){
    pace=cycle(rates,pace);
    assert.equal(pace,next);
    assert.equal(allowed(pace),pace===1);
  }
  settings.reduced=true;
  assert.equal(allowed(1),false);
});

test('only confirmed, distinct, emphatic local hits trigger a bounded accent',()=>{
  const tempo=createImpactTempo(),m=createMatch(motionLabOptions());
  const frame=patch=>{
    m.tick++;
    m.events=[{t:m.tick,type:'punch',outcome:'hit',pressure:2,...patch}];
    return tempo.observe(m);
  };
  for(const patch of [{outcome:'block'},{outcome:'evade'},{outcome:'short'},{pressure:1},{t:0}])
    assert.equal(frame(patch),1);
  assert.equal(frame({}),.55);
  let prior=.55;
  for(let age=1;age<=8;age++){
    const rate=frame({type:'kick',impulse:.9});
    assert.ok(rate>=prior && rate<=1);prior=rate;
  }
  assert.equal(prior,1);
  assert.equal(frame({type:'throw'}),1);
  m.tick+=45;
  assert.equal(frame({type:'throw'}),.35);
  assert.equal(tempo.rate(createMatch(motionLabOptions())),1);
  tempo.reset();
  assert.equal(tempo.rate(m),1);
});

test('ordinary slam matches at every tick across 30, 60 and 120 Hz with a finite slowdown',()=>{
  const reference=createMatch(motionLabOptions({approach:false}));
  const commands=t=>[motionLabAttackInput(t)??{},{}], states=[];
  while(reference.tick<250){
    step(reference,commands(reference.tick));
    states.push(replayState(reference));
  }
  for(const hz of [30,60,120]){
    const m=createMatch(motionLabOptions({approach:false})), tempo=createImpactTempo();
    let credit=0,frames=0,slow=0;
    while(m.tick<states.length && frames<6*hz){
      frames++;
      let rate=tempo.rate(m);
      credit=combatCredit(credit,1000/hz,rate);
      while(credit>=1/60 && m.tick<states.length){
        credit-=1/60;
        step(m,commands(m.tick));
        const next=tempo.observe(m);
        if(next<1)slow++;
        credit=Math.min(maximumCombatCredit,credit*next/rate);
        rate=next;
        assert.equal(replayState(m),states[m.tick-1]);
      }
    }
    assert.equal(m.tick,states.length);
    assert.equal(slow,12);
    const extra=frames/hz-states.length/60;
    assert.ok(extra>.12 && extra<.24,String(extra));
  }
});
