// tests/gameplay-room-receipt-frame-tick.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {currentRules} from '../src/league.js';
import {roomReceiptView,roomReceiptLimit} from '../src/room-input-readout.js';

const decision=(pressId,tick,status='started',act='punch')=>({pressId,tick,status,act});
const snapshot=(seat,tick,rows)=>({version:currentRules,viewer:seat,tick,
  players:[0,1].map(slot=>({slot,inputReceipts:slot===seat?rows:[decision(1,tick,'started','kick')]}))});

for(const seat of [0,1]){
  test(`seat ${seat}: future terminal and queued decisions cannot enrich a current capture`,()=>{
    const valid=[decision(1,20,'queued'),decision(1,21,'started')];
    const future=[decision(2,22),decision(3,25,'rejected'),decision(4,26,'queued'),decision(5,30,'expired'),decision(6,35,'canceled')];
    assert.deepEqual(roomReceiptView(snapshot(seat,21,[...valid,...future]),seat).inputReceipts,valid);
  });
  test(`seat ${seat}: same-tick terminal decisions remain visible`,()=>{
    const rows=[decision(1,0,'queued'),decision(1,0,'started'),decision(2,0,'rejected','kick')];
    assert.deepEqual(roomReceiptView(snapshot(seat,0,rows),seat).inputReceipts,rows);
  });
  test(`seat ${seat}: malformed or absent frame tick has no authority view`,()=>{
    for(const bad of [undefined,null,-1,0.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'4']){
      const frame=snapshot(seat,bad,[decision(1,0)]);
      if(bad===undefined)delete frame.tick;
      assert.equal(roomReceiptView(frame,seat),undefined);
    }
  });
  test(`seat ${seat}: bounded history retains only eligible own-seat rows`,()=>{
    const rows=Array.from({length:roomReceiptLimit+3},(_,i)=>decision(i,i));
    const frame=snapshot(seat,roomReceiptLimit+1,rows);
    assert.deepEqual(roomReceiptView(frame,seat).inputReceipts,rows.slice(3,-1));
    assert.equal(roomReceiptView(frame,1-seat),undefined);
  });
}
