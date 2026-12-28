// tests/gameplay-receipt-closure.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {inputReceipt} from '../src/command-queue.js';

const press=(id,act='kick')=>({pressId:id,act,pressedAt:2});
for(const status of ['started','rejected','canceled','expired'])test(`current rules: a delayed queue decision cannot reopen a ${status} receipt`,()=>{
 const f={rules:39};const cmd=press(3);
 inputReceipt(f,3,cmd,'queued','recovery');
 const closed=inputReceipt(f,8,cmd,status,'disposition');
 const page=f.inputReceipts,seq=f.inputReceiptSeq;
 assert.strictEqual(inputReceipt(f,9,cmd,'queued','continuation'),closed);
 assert.strictEqual(f.inputReceipts,page);
 assert.strictEqual(f.inputFeedback,closed);
 assert.equal(f.inputReceiptSeq,seq);
});
test('repeated late queue reports cannot evict their own terminal outcome or change another seat',()=>{
 const host={rules:39},guest={rules:39};const cmd=press(1);
 const closed=inputReceipt(host,4,cmd,'started',undefined,{move:'kick'});
 const other=inputReceipt(guest,4,cmd,'queued','recovery');
 for(let i=0;i<24;i++)inputReceipt(host,5+i,cmd,'queued','continuation');
 assert.deepEqual(host.inputReceipts,[closed]);
 assert.strictEqual(host.inputFeedback,closed);
 assert.strictEqual(guest.inputFeedback,other);
 assert.equal(guest.inputReceiptSeq,1);
});
test('another physical press and legitimate queued-to-started transition remain independent',()=>{
 const f={rules:39},first=press(1),second=press(2,'punch');
 const closed=inputReceipt(f,4,first,'started',undefined,{move:'kick'});
 const queued=inputReceipt(f,5,second,'queued','recovery');
 assert.strictEqual(inputReceipt(f,6,first,'queued','late'),closed);
 assert.strictEqual(f.inputFeedback,queued);
 const started=inputReceipt(f,7,second,'started');
 assert.equal(started.seq,3);
 assert.strictEqual(f.inputFeedback,started);
});
test('legacy and unnumbered decisions retain their existing behavior; CPU does not emit receipts',()=>{
 const legacy={rules:38},current={rules:39};const cmd=press(2);
 inputReceipt(legacy,4,cmd,'started');
 assert.equal(inputReceipt(legacy,5,cmd,'queued').status,'queued');
 inputReceipt(current,4,{act:'kick'},'started');
 assert.equal(inputReceipt(current,5,{act:'kick'},'queued').status,'queued');
 assert.equal(inputReceipt(current,6,{...cmd,cpu:true},'started'),null);
 assert.equal(current.inputReceiptSeq,2);
});
