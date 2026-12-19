// tests/strike-chain-policy.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {replacesStrikeTail} from '../src/strike-chain-policy.js';
test('explicit strike families append instead of canceling preceding deliberate beats',()=>{
 for(const act of ['punch','kick','headbutt','kung','smack','fly','grapple','throw']){
   assert.equal(replacesStrikeTail({act}),false);
 }
 for(const act of ['slam','drag'])assert.equal(replacesStrikeTail({act}),true);
 assert.equal(replacesStrikeTail({act:'kung',requestedAct:'kick'}),false);
 assert.equal(replacesStrikeTail({act:'grapple',requestedAct:'slam'}),true);
});
