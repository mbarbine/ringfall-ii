// tests/dockyard/replay-tempo.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceReview,exchangeChapters,exchangeTempo} from '../../tools/dockyard/replay-tempo.js';
import {createMotionLabReplay} from '../../src/motion-lab-replay.js';
import {recordMotionLabBout} from '../helpers/motion-lab-bout.js';

const window={start:50,end:110};
const pace=exchangeTempo(window,[{tick:72}]);

test('manual speeds stay constant across a resolution and reduced motion suppresses automatic retiming',()=>{
  for(const ratio of [1,.5,.25,.125])for(const reduced of [false,true]){
    let state={tick:68,credit:0};
    for(let n=0;n<8;n++)state=advanceReview(pace,state.tick,state.credit,1000/60,String(ratio),reduced);
    assert.deepEqual(state,{tick:68+8*ratio,credit:0,rate:ratio});
  }
  assert.deepEqual(advanceReview(pace,72,0,50,'exchanges',true),{tick:75,credit:0,rate:1});
  assert.deepEqual(advanceReview(pace,72,0,50,'unknown',false),{tick:75,credit:0,rate:1});
});

test('overlapping exchange ramps stay within the quarter-speed floor and the current window',()=>{
  const overlap=exchangeTempo(window,[{tick:72},{tick:75},{tick:72},{tick:49},{tick:115}]);
  assert.equal(overlap.costs.length,61);
  assert.ok(overlap.costs.every(cost=>cost>=1&&cost<=4));
  for(const at of [50,62,85,110])assert.equal(overlap.costs[at-window.start],1);
  for(let at=69;at<=78;at++)assert.equal(overlap.costs[at-window.start],4);
  for(let at=63;at<=69;at++)assert.ok(overlap.costs[at-window.start]>overlap.costs[at-window.start-1]);
  assert.deepEqual(exchangeTempo(window,[]).costs,new Float64Array(61).fill(1));
});

test('elapsed time is bounded, priced per tick and cannot carry past the last frame',()=>{
  assert.deepEqual(advanceReview(pace,50,0,5000,'exchanges',false),{tick:53,credit:0,rate:1});
  for(const elapsed of [-1,NaN,Infinity])assert.equal(advanceReview(pace,50,0,elapsed,'1',false).tick,50);
  const ramp=advanceReview(pace,62,0,50,'exchanges',false);
  assert.equal(ramp.tick,64);
  assert.ok(Math.abs(ramp.credit-(2-pace.costs[13]))<1e-10);
  assert.deepEqual(advanceReview(pace,72,0,50,'exchanges',false),{tick:72,credit:3,rate:.25});
  assert.deepEqual(advanceReview(pace,109,.9,50,'exchanges',false),{tick:110,credit:0,rate:1});
});

test('chapter buttons expose only observed ticks within the window, including distinct recoveries',()=>{
  const row={attacker:1,defender:0,startTick:50,tick:72,recoveryTick:110,defenderReadyTick:99};
  assert.deepEqual(exchangeChapters(row,window),[['Start',50],['Resolved',72],['P1 ready',99],['P2 ready',110]]);
  assert.deepEqual(exchangeChapters({...row,startTick:49,recoveryTick:111,defenderReadyTick:null},window),[['Resolved',72]]);
  assert.deepEqual(exchangeChapters({...row,recoveryTick:72,defenderReadyTick:72},window),
    [['Start',50],['Resolved + P2 ready + P1 ready',72]]);
});

test('slow review lands on the exact throw frame from an ordinary completed recording even on slow paints',async()=>{
  const {tape,frames,events}=recordMotionLabBout();
  const review=createMotionLabReplay(tape,{now:()=>tape.createdAt});
  try{
    const clip=await review.prepare(0,{yieldWork:async()=>{}});
    const landing=events.find(e=>e.type==='throw'&&e.outcome==='hit');
    const rows=clip.exchanges();
    assert.ok(rows.some(row=>row.serial===landing.n&&row.tick===landing.t));
    const tempo=exchangeTempo(clip,rows);
    for(const elapsed of [1000/120,1000/60,1000/30,50]){
      let state={tick:clip.start,credit:0},seen=false;
      for(let n=0;n<4000&&state.tick<clip.end;n++){
        state=advanceReview(tempo,state.tick,state.credit,elapsed,'exchanges',false);
        if(state.tick===landing.t){
          assert.equal(state.rate,.25);
          assert.deepEqual(clip.frame(state.tick),frames[landing.t]);
          seen=true;
        }
      }
      assert.equal(state.tick,clip.end);
      assert.ok(seen);
    }
  }finally{review.close();}
});
