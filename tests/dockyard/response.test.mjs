import test from 'node:test';
import assert from 'node:assert/strict';
import {feelBaseline} from '../../tools/dockyard/response.mjs';

test('fresh counterfactual bouts preserve asymmetric defense, cancellation and first fitted response',async()=>{
  const d=await feelBaseline();
  assert.equal(d.exchanges.length,8);
  assert.equal(d.defense.length,4);
  assert.equal(d.training_eligible,false);
  for(const r of d.defense){
    assert.equal(r.trials.length,29);
    assert.deepEqual(r.openings,Array.from({length:17},(_,i)=>4+r.seat+i));
    const counter=r.trials[9];
    assert.equal(counter.outcome,'reversal');
    assert.equal(counter.lift,false);
    assert.equal(counter.tick,r.start+9);
  }
  for(const {seat,approach,reversal,actions,receiptTotals} of d.exchanges){
    const [entry,slam,counter]=actions;
    assert.equal(receiptTotals[seat].missing,0);
    assert.deepEqual(entry.first.map(x=>x.delayTicks),[0,0]);
    assert.equal(slam.pressed,entry.pressed+2);
    if(reversal){
      assert.deepEqual(slam.status,['queued','canceled']);
      assert.equal(slam.reason,'interrupted');
      assert.equal(slam.startDelayTicks,null);
      assert.deepEqual(slam.first,[null,null]);
      assert.equal(counter.slot,1-seat);
      assert.equal(counter.startDelayTicks,0);
      assert.deepEqual(counter.first.map(x=>x.delayTicks),[0,0]);
    }else{
      assert.deepEqual(slam.status,['queued','started']);
      assert.equal(slam.startDelayTicks,21);
      assert.equal(slam.first[seat].delayTicks,approach?21:22);
      assert.equal(slam.first[1-seat].delayTicks,21);
    }
  }
});
