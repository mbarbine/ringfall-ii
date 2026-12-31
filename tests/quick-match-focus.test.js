import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {inputCaption} from '../src/input-feedback.js';
import {openingCard} from './browser/quick-opening-booking.mjs';
import {quickMatchOptions} from '../src/quick-match.js';
import {adrenalineDefaults} from '../src/adrenaline.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {meshPolicy} from '../src/climb.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {portableStrikePolicy} from '../src/environment-moves.js';
import {guardPolicy} from '../src/guard-response.js';
import {groundStrikePolicy} from '../src/ground-strikes.js';
import {ringsidePolicy} from '../src/ringside-kit.js';
import {floorStrikePolicy} from '../src/strike-context.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {gripPolicy} from '../src/grip-policy.js';

function quick(seed,fighter='chad'){
  return createMatch({...quickMatchOptions({...openingCard,ids:[fighter,'dale'],seed,adrenaline:adrenalineDefaults}),
    equipmentPolicy,traversal:meshPolicy,holdCorner:true,kineticPolicy,portableStrikes:portableStrikePolicy,
    guardPolicy,groundStrikes:groundStrikePolicy,ringside:ringsidePolicy,strikeFalls:true,
    strikeContact:floorStrikePolicy,impactPolicy:surfaceImpactPolicy,spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy});
}
const idle={act:null,guard:false,x:0,z:0,run:false};
const punch=pressId=>({...idle,act:'punch',pressId});

test('the real opening Spear rejects a late Punch once, recovers and admits a fresh press',()=>{
  // Recorded in the program run at 987ceb3. There is no opening freeze.
  function play(){
    const m=quick(1292722793),f=m.players[0];
    for(let tick=1;tick<=218;tick++){
      step(m,{0:tick===39?punch(1):tick===218?punch(2):idle});
      assert.equal(m.tick,tick);
      if(tick===27){
        assert.ok(m.events.some(e=>e.t===27&&e.move==='spear'&&e.slot===1&&e.outcome==='hit'));
        assert.equal(f.mode,'down');
      }
      if(tick===39){
        assert.equal(f.mode,'down');
        assert.deepEqual(f.inputReceipts,[{seq:1,tick:39,pressedAt:39,pressId:1,act:'punch',
          status:'rejected',reason:'busy'}]);
        assert.equal(inputCaption(f,m.tick,m.events.at(-1)?.t),'Recovering');
      }
      if(tick>39&&tick<=217){
        assert.equal(f.inputReceipts.length,1);
        assert.notEqual(f.actionPressId,1);
      }
      if(tick===217)assert.equal(f.mode,'ready');
    }
    assert.equal(f.mode,'attack');
    assert.equal(f.actionPressId,2);
    assert.equal(f.inputReceipts.length,2);
    const fresh=f.inputReceipts.at(-1);
    assert.deepEqual([fresh.act,fresh.tick,fresh.pressId,fresh.status,fresh.move],
      ['punch',218,2,'started','meteor_high_punch']);
    return m;
  }
  assert.deepEqual(play(),play());
});

test('the focus booking starts a real Punch at every opening tick through 147 without stopping the CPU',()=>{
  const m=quick(17);
  for(let tick=1;tick<=147;tick++){
    const trial=structuredClone(m);
    step(trial,{0:punch(1)});
    const f=trial.players[0],r=f.inputReceipts.at(-1);
    assert.deepEqual([trial.tick,r?.pressId,r?.act,r?.status,f.mode],[tick,1,'punch','started','attack']);
    step(m,{0:idle});
  }
  step(m,{0:idle});
  assert.ok(m.events.some(e=>e.t===148&&e.slot===1&&e.outcome==='hit'));
});

test('the live learning card cancels a recovery press once when the next grip takes ownership',()=>{
  const m=quick(1736210956),f=m.players[0];
  for(let i=1;i<=155;i++){
    step(m,{0:i===33?punch(1):idle});
    if(i===30){
      assert.ok(m.events.some(e=>e.t===30&&e.slot===1&&e.move==='curb_low_kick'&&e.outcome==='hit'));
      assert.equal(f.mode,'stun');
    }
    if(i===33){
      assert.equal(inputCaption(f,i,m.events.at(-1)?.t),'Punch queued');
      assert.equal(f.pendingPresses.length,1);
    }
    if(i===35){
      assert.ok(m.events.some(e=>e.t===35&&e.slot===1&&e.type==='grip'));
      assert.equal(f.mode,'held');
      assert.equal(f.pendingPresses.length,0);
    }
    if(i>35)assert.notEqual(f.actionPressId,1);
  }
  assert.deepEqual(f.inputReceipts.map(e=>[e.pressId,e.act,e.pressedAt,e.tick,e.status,e.reason]),[
    [1,'punch',33,33,'queued','recovery'],
    [1,'punch',33,35,'canceled','interrupted']
  ]);
});

test('both learning cards keep the original strike instance long enough for a visual check',()=>{
  for(const fighter of ['chad','holly_claw']){
    const m=quick(17,fighter);
    for(let i=1;i<=120;i++){
      const trial=structuredClone(m),f=trial.players[0];
      step(trial,{0:punch(1)});
      const instance=f.actionInstance;
      assert.equal(f.inputReceipts[0]?.status,'started');
      for(let tick=0;tick<6;tick++){
        step(trial,{0:idle});
        assert.equal(f.mode,'attack');
        assert.equal(f.actionInstance,instance);
      }
      step(m,{0:idle});
    }
  }
});
