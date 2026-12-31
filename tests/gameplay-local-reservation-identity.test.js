// tests/gameplay-local-reservation-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {noteLocalReservation, noteLocalTranslation} from '../src/local-reservation-receipt.js';
const capture=()=>({pressId:1,act:'kick',at:123,status:'dispatched'});
const cmd=act=>({pressId:1,act});
const note=(row,act,status,reason)=>noteLocalReservation([row],cmd(act),status,reason);
test('conflicting action cannot reserve or reject a dispatched physical edge',()=>{
 for(const status of ['queued','rejected']){
  const row=capture();note(row,'punch',status,'wrong-action');assert.deepEqual(row,capture());
 }
});
test('conflicting action cannot dispatch, cancel or expire a held physical edge',()=>{
 for(const status of ['dispatched','canceled','expired']){
  const row={...capture(),status:'queued',reason:'rope-crossing'};
  const before={...row};note(row,'punch',status,'wrong-action');assert.deepEqual(row,before);
 }
});
test('invalid explicit action cannot change lifecycle',()=>{
 for(const act of [null,'',false,42,{}]){
  const row=capture();note(row,act,'queued','wrong-action');assert.deepEqual(row,capture());
 }
});
test('late rope callback cannot close a translated landing reservation',()=>{
 const row=capture();noteLocalTranslation([row],cmd('kick'),cmd('kung'));
 note(row,'kung','queued','throw-landing');const before={...row};
 note(row,'kick','canceled','input-reset');assert.deepEqual(row,before);
 note(row,'kung','dispatched');assert.deepEqual(row,{...capture(),sentAct:'kung'});
});
test('normal rope to translated landing lifecycle keeps the original press and time',()=>{
 const row=capture();note(row,'kick','queued','rope-crossing');assert.equal(row.status,'queued');
 note(row,'kick','dispatched');noteLocalTranslation([row],cmd('kick'),cmd('kung'));
 note(row,'kung','queued','throw-landing');assert.equal(row.status,'queued');
 note(row,'kung','expired','landing-expired');
 assert.deepEqual(row,{...capture(),sentAct:'kung',status:'expired',reason:'landing-expired'});
});
test('ID-only legacy callbacks preserve established lifecycle and terminal authority',()=>{
 const row=capture();noteLocalReservation([row],{pressId:1},'queued','rope');
 noteLocalReservation([row],{pressId:1},'dispatched');assert.deepEqual(row,capture());
 row.authority={status:'started',tick:99};const before=structuredClone(row);
 note(row,'kick','queued','rope');assert.deepEqual(row,before);
});
