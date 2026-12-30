// tests/room-input-readout.test.js
// Verify per-seat diagnostics through the same capture and frame projection APIs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';
import {createMatch,step,currentRules} from '../src/simulation.js';
import {publicFrame} from '../src/broadcast.js';
import {roomReceiptView,roomReceiptLimit} from '../src/room-input-readout.js';

const capture=(pressId,act,status='dispatched')=>({pressId,act,status,at:10});
const inputWith=(...captureHistory)=>Object.assign(Object.create(Input.prototype),{captureHistory});
const frame=(viewer,rows)=>({version:currentRules,viewer,tick:100,
  players:rows.map((inputReceipts,slot)=>({slot,inputReceipts}))});

test('host and guest may reuse a press ID without matching the other seat decision',()=>{
  const match=createMatch({rules:currentRules,mode:'online',ids:['chad','dale'],seed:17});
  step(match,{0:{act:'punch',pressId:1},1:{act:'kick',pressId:1}});
  for(const [seat,act] of [[0,'punch'],[1,'kick']]){
    const projection=publicFrame(match,seat);
    const view=roomReceiptView(projection,seat);
    assert.ok(view.inputReceipts.length);
    assert.ok(view.inputReceipts.every(row=>row.pressId===1&&row.act===act));
    const input=inputWith(capture(1,act));
    assert.equal(input.recentCaptures(view)[0].authority.act,act);
    assert.equal(roomReceiptView(projection,1-seat),undefined);
  }
});

test('unobserved or mismatched ownership never inspects another fighter',()=>{
  const receipt={pressId:1,status:'started',tick:7,act:'punch',move:'jab'};
  const players=[{slot:0,inputReceipts:[receipt]}];
  Object.defineProperty(players,1,{get(){throw Error('opponent receipt inspected');}});
  const own={version:currentRules,viewer:0,tick:7,players};
  assert.deepEqual(roomReceiptView(own,0).inputReceipts,[receipt]);
  for(const value of [null,undefined,{}, {...own,viewer:null},{...own,viewer:1},
    {...own,version:currentRules-1},{...own,version:currentRules+1},
    {...own,players:[{slot:1,inputReceipts:[receipt]}]}])
    assert.equal(roomReceiptView(value,0),undefined);
  for(const seat of [-1,.5,NaN,undefined,'0',2])assert.equal(roomReceiptView(own,seat),undefined);
});

test('queued and terminal server decisions enrich only a dispatched local capture',()=>{
  const input=inputWith(capture(7,'punch'),capture(8,'kick','captured'));
  const queued=frame(0,[[{pressId:7,status:'queued',tick:4,act:'punch',reason:'continuation'},
    {pressId:8,status:'started',tick:5,act:'kick',move:'low_kick'}],[]]);
  const pending=input.recentCaptures(roomReceiptView(queued,0));
  assert.equal(pending[0].authority.status,'queued');
  assert.equal(pending[1].authority,undefined);
  assert.equal(input.captureHistory[0].authority,undefined);
  const started=frame(0,[[{pressId:7,status:'started',tick:12,act:'punch',move:'jab'}],[]]);
  assert.deepEqual(input.recentCaptures(roomReceiptView(started,0))[0].authority,
    {status:'started',reason:undefined,tick:12,act:'punch',move:'jab'});
  assert.equal(input.recentCaptures(roomReceiptView(frame(0,[[],[]]),0))[0].authority.move,'jab');
  const wrong=frame(1,[[],[{pressId:7,status:'rejected',tick:13,act:'kick',reason:'busy'}]]);
  assert.equal(input.recentCaptures(roomReceiptView(wrong,0))[0].authority.move,'jab');
});

test('receipt projection is bounded, allowlisted, and detached from frame objects',()=>{
  const rows=Array.from({length:roomReceiptLimit+9},(_,i)=>Object.freeze({
    pressId:i+1,status:'queued',tick:i+1,act:'punch',reason:'continuation',
    command:{act:'secret-command'},target:1,privateQueue:['hidden'],seq:i+1,
  }));
  const source=frame(0,[Object.freeze(rows),[]]);
  const view=roomReceiptView(source,0);
  assert.equal(view.inputReceipts.length,roomReceiptLimit);
  assert.equal(view.inputReceipts[0].pressId,10);
  assert.equal(view.inputReceipts.at(-1).pressId,roomReceiptLimit+9);
  assert.deepEqual(Object.keys(view.inputReceipts[0]).sort(),['act','pressId','reason','status','tick']);
  view.inputReceipts[0].status='rejected';
  assert.equal(rows[9].status,'queued');
  assert.equal(JSON.stringify(view).includes('secret-command'),false);
});

test('invalid identities and statuses are excluded and non-scalar labels are omitted',()=>{
  const valid={pressId:1,status:'started',tick:1,act:'punch',move:'jab'};
  const rows=[null,{...valid,pressId:-1},{...valid,pressId:1.5},
    {...valid,pressId:Number.MAX_SAFE_INTEGER+1},{...valid,tick:NaN},
    {...valid,tick:-1},{...valid,status:'dispatched'},
    {...valid,act:{private:'value'},reason:['private'],move:{private:'value'}}];
  assert.deepEqual(roomReceiptView(frame(0,[rows,[]]),0).inputReceipts,
    [{pressId:1,status:'started',tick:1}]);
});
