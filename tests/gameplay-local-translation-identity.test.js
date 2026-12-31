// tests/gameplay-local-translation-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {noteLocalReservation,noteLocalTranslation} from '../src/local-reservation-receipt.js';
const capture=(act='kick',pressId=1)=>({pressId,act,status:'dispatched',at:123});
const translate=(history,from,to,pressId=1)=>noteLocalTranslation(history,{pressId,act:from},{pressId,act:to});

test('same ID with inconsistent physical action cannot rewrite the capture',()=>{
 const row=capture(),history=[row];
 translate(history,'punch','smack');
 assert.deepEqual(row,capture());
});
test('non-action output is not a translated physical action',()=>{
 for(const act of [null,undefined,'',false,42,{}]){
  const row=capture();translate([row],'kick',act);
  assert.deepEqual(row,capture());
 }
});
test('conflicting second translation cannot rewrite the first admitted action',()=>{
 const row=capture();translate([row],'kick','kung');
 translate([row],'kick','smack');
 assert.equal(row.sentAct,'kung');
});
test('unchanged and valid direct translations preserve ID, action and timestamp',()=>{
 const first=capture(),second=capture('punch',2);const history=[first,second];
 translate(history,'kick','kick');assert.deepEqual(first,capture());
 translate(history,'kick','kung');translate(history,'punch','smack',2);
 assert.deepEqual(first,{...capture(),sentAct:'kung'});
 assert.deepEqual(second,{...capture('punch',2),sentAct:'smack'});
});
test('reserved edge translates only after dispatch, preserving lifecycle',()=>{
 const row=capture(),history=[row],cmd={pressId:1,act:'kick'};
 noteLocalReservation(history,cmd,'queued','rope-crossing');
 translate(history,'kick','kung');assert.equal(row.sentAct,undefined);
 noteLocalReservation(history,cmd,'dispatched');
 translate(history,'kick','kung');assert.deepEqual(row,{...capture(),sentAct:'kung'});
});
test('authority and terminal local receipt remain immutable',()=>{
 const first={...capture(),authority:{status:'started',tick:12}},second={...capture('kick',2),status:'canceled'};
 const before=structuredClone([first,second]);
 translate([first,second],'kick','kung');translate([first,second],'kick','kung',2);
 assert.deepEqual([first,second],before);
});
test('different press IDs do not cross-attribute a receipt',()=>{
 const a=capture(),b=capture('punch',2);
 noteLocalTranslation([a,b],{pressId:1,act:'kick'},{pressId:2,act:'smack'});
 assert.deepEqual([a,b],[capture(),capture('punch',2)]);
});
