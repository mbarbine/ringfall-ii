// tests/motion-lab-drill.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {fighters} from '../src/league.js';
import {gripDefense} from '../src/grip-defense.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {meshPolicy} from '../src/climb.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {portableStrikePolicy} from '../src/environment-moves.js';
import {floorStrikePolicy} from '../src/strike-context.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {motionLabOptions,motionLabAttackInput,motionLabCounterInput} from '../src/motion-lab-exchange.js';
import {motionLabLesson,createMotionLabDrill,motionLabPartner,observeMotionLab,motionLabCue} from '../src/motion-lab-drill.js';
import {simulate} from '../tools/dockyard/episode.js';

const gameplayPolicies={equipmentPolicy,traversal:meshPolicy,holdCorner:true,kineticPolicy,
  portableStrikes:portableStrikePolicy,strikeFalls:true,strikeContact:floorStrikePolicy,
  impactPolicy:surfaceImpactPolicy};

function practice({ids=['chad','dale'],seat=1,response='counter',wait=0,compare=null,gameplay=false}={}){
  const match=createMatch({...motionLabOptions({ids,approach:false}),...(gameplay?gameplayPolicies:{})});
  const state=createMotionLabDrill(match,{seat,wait});
  let attempt=null,reversalSeen=false;
  for(let i=0;i<500&&state.recoveredAt===null&&!state.held;i++){
    const cmd=state.gripTick!==null&&match.tick+1===state.gripTick+9
      ?response==='counter'?motionLabCounterInput():response==='grab'?{act:'grapple',pressId:1}:{}:{};
    const partner=motionLabPartner(state,match);
    step(match,{[seat]:cmd,[1-seat]:partner});
    observeMotionLab(state,match,cmd);
    const cue=motionLabCue(state,match);
    if(cmd.act)attempt={tick:match.tick,cue};
    if(state.resolved?.type==='reversal'&&state.recoveredAt===null){
      reversalSeen=true;
      assert.equal(cue.complete,false,'outcome alone cannot complete recovery');
    }
    if(compare)assert.deepEqual(match,compare.frames[match.tick].match,
      'ordinary live lesson and Motion Lab have the same authoritative tick');
  }
  return {match,state,cue:motionLabCue(state,match),attempt,reversalSeen};
}

test('opening and command helpers keep chosen roster data independent',()=>{
  const ids=['mondo','sonny'],designs=[null,{base:'sonny',name:'Practice'}];
  const options=motionLabOptions({ids,designs,approach:false});
  ids[0]='chad';designs[1].name='Changed';
  assert.deepEqual(options.ids,['mondo','sonny']);
  assert.equal(options.designs[1].name,'Practice');
  assert.equal(options.closeStart,true);
  assert.deepEqual(motionLabAttackInput(0),{act:'grapple',pressId:1});
  assert.deepEqual(motionLabAttackInput(2),{act:'slam',pressId:2});
  assert.equal(motionLabAttackInput(1),null);
  for(const invalid of [{ids:null},{ids:['chad']},{approach:1},{designs:[null]}])
    assert.throws(()=>motionLabOptions(invalid),/Invalid Motion Lab/);
});

for(const seat of [0,1])for(const reversal of [false,true]){
  test('live counter drill exactly replays the lab authority, seat '+seat+' / '+reversal,()=>{
    const compare=simulate({seat:1-seat,approach:false,reversal});
    const result=practice({seat,response:reversal?'counter':'none',compare});
    assert.equal(result.state.held,null);
    assert.equal(result.state.resolved.type,reversal?'reversal':'throw');
    assert.equal(result.state.recoveredAt,compare.both);
    assert.equal(result.cue.complete,reversal);
    assert.equal(result.cue.finished,true);
    assert.equal(result.reversalSeen,reversal);
    assert.deepEqual(result.match.options.ids,['chad','dale']);
    assert.ok(result.match.players.every(p=>p.mode==='ready'));
  });
}

test('an accepted grab is not mislabeled as a successful reversal',()=>{
  const result=practice({response:'grab'});
  assert.equal(result.attempt.cue.receipt.status,'started');
  assert.equal(result.attempt.cue.receipt.reason,'struggle');
  assert.equal(result.attempt.cue.outcome,null);
  assert.equal(result.attempt.cue.complete,false);
  assert.equal(result.state.resolved.type,'throw');
  assert.equal(result.cue.complete,false);
});

test('the counter cue uses the current next-tick legality, including both boundary sides',()=>{
  const match=createMatch(motionLabOptions({approach:false}));
  const state=createMotionLabDrill(match,{wait:0});
  let early=false,open=false,late=false;
  while(match.tick<26){
    step(match,{0:motionLabPartner(state,match),1:{}});
    observeMotionLab(state,match);
    if(state.gripTick===null)continue;
    const allowed=!!gripDefense(match,match.players[1]).reverse;
    const cue=motionLabCue(state,match);
    assert.equal(cue.label.startsWith('Counter window open'),allowed);
    if(allowed)open=true;
    else if(open)late=true;
    else early=true;
  }
  assert.ok(early&&open&&late);
});

for(const seat of [0,1])for(const respond of [false,true]){
  test('the host paints legal counter transitions and can act on the displayed cue: seat '+seat+' / '+respond,()=>{
    const match=createMatch(motionLabOptions());
    const state=createMotionLabDrill(match,{seat});
    const published=[];
    let painted=null,pressed=false,sawOpen=false,sawClosed=false;
    const paint=()=>{painted=motionLabCue(state,match);published.push({tick:match.tick,label:painted.label});};
    paint();
    assert.equal(motionLabLesson.waitForPlayer,true);
    assert.match(painted.label,/Hold Guard to begin/);
    assert.equal(observeMotionLab(state,match),false,'an unchanged opening does not need another paint');
    while(match.tick<400&&state.recoveredAt===null&&!state.held){
      const command=respond&&!pressed&&painted.label.startsWith('Counter window open')?
        motionLabCounterInput():{guard:true};
      if(command.act)pressed=true;
      step(match,{[seat]:command,[1-seat]:motionLabPartner(state,match)});
      // This is the host's actual observer contract: it never polls the cue
      // again unless the guide announces a presentation change.
      if(observeMotionLab(state,match))paint();
      if(match.tick===state.readyAt)
        assert.match(painted.label,/Watch the approach/,'leaving the lead-in publishes the approach cue');
      const legal=state.gripTick!==null&&!state.resolved&&!!gripDefense(match,match.players[seat]).reverse;
      assert.equal(painted.label.startsWith('Counter window open'),legal,
        'the displayed invitation must track the next ordinary command tick at '+match.tick);
      if(legal)sawOpen=true;
      else if(sawOpen)sawClosed=true;
    }
    assert.ok(sawOpen&&sawClosed);
    assert.ok(published.some(row=>row.label.startsWith('Read the tie-up')));
    assert.equal(pressed,respond);
    assert.equal(state.resolved?.type,respond?'reversal':'throw');
    assert.equal(painted.complete,respond);
    assert.equal(painted.finished,true);
  });
}

test('advice and partner policy never write match state or consume its random stream',()=>{
  const match=createMatch(motionLabOptions({approach:false}));
  const state=createMotionLabDrill(match,{wait:0});
  const before=structuredClone(match);
  motionLabPartner(state,match);
  observeMotionLab(state,match);
  const cue=motionLabCue(state,match);
  cue.outcome={type:'reversal',tick:0};
  assert.deepEqual(match,before);
  assert.equal(state.resolved,null);
  assert.equal(motionLabCue(state,match).complete,false);
});

test('a different match or a restarted clock cannot inherit the previous counter credit',()=>{
  const {match,state}=practice();
  const other=createMatch(motionLabOptions({approach:false}));
  assert.deepEqual(motionLabPartner(state,other),{});
  assert.equal(observeMotionLab(state,other),false);
  assert.equal(motionLabCue(state,other).complete,false);
  match.tick=0;
  assert.equal(observeMotionLab(state,match),true);
  assert.equal(motionLabCue(state,match).complete,false);
  const clean=createMotionLabDrill(other);
  assert.equal(motionLabCue(clean,other).complete,false);
  assert.equal(clean.resolved,null);
});

test('the lead-in runs on match ticks and a missed grab earns no completion',()=>{
  const match=createMatch(motionLabOptions({approach:false}));
  const state=createMotionLabDrill(match);
  for(let i=0;i<60;i++){
    const partner=motionLabPartner(state,match);
    assert.deepEqual(partner,{});
    step(match,{0:partner,1:{}});observeMotionLab(state,match);
  }
  assert.equal(state.entryTick,null);
  assert.equal(motionLabPartner(state,match).act,'grapple');
  // The ordinary command was not delivered to step. No event is fabricated.
  for(let i=0;i<32;i++){
    step(match,{0:{},1:{}});observeMotionLab(state,match);
  }
  assert.equal(state.gripTick,null);
  assert.match(state.held,/did not connect/);
  assert.equal(motionLabCue(state,match).complete,false);
});

for(const id of Object.keys(fighters))for(const seat of [0,1])for(const gameplay of [false,true]){
  test('chosen roster counter and both recoveries: '+id+' / seat '+seat+' / '+(gameplay?'live policies':'lab policies'),()=>{
    const ids=seat===0?[id,id==='dale'?'chad':'dale']:[id==='chad'?'dale':'chad',id];
    const result=practice({ids,seat,wait:60,gameplay});
    assert.equal(result.state.held,null);
    assert.equal(result.state.resolved?.type,'reversal');
    assert.equal(result.cue.complete,true);
    assert.deepEqual(result.match.options.ids,ids);
    assert.ok(result.match.players.every(p=>p.mode==='ready'&&p.hp>0));
  });
}
