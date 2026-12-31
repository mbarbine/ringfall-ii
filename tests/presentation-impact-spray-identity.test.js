// tests/presentation-impact-spray-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {cinematicSpray,compactSprayStride,sprayAccent,standingContactCue} from '../src/impact-spray.js';
const hit={type:'punch',move:'uppercut',outcome:'hit'};
const nonnumeric=n=>[String(n),[n],{valueOf:()=>n},BigInt(n),Symbol('invalid'),{valueOf:()=>{throw Error('coercion');}},null,undefined,NaN,Infinity,-Infinity];
test('invalid version cannot enable a new ruleset or abort presentation',()=>{
 for(const version of [...nonnumeric(39),39.5,Number.MAX_SAFE_INTEGER+1]){
  assert.equal(cinematicSpray(version),false);
  assert.equal(compactSprayStride(version,true,25),1);
  assert.equal(sprayAccent(version,true,false,false,3,0),0);
  assert.equal(standingContactCue(version,hit,false),null);
 }
});
test('invalid count cannot thin the authored particle set',()=>{
 for(const count of [...nonnumeric(25),25.5,Number.MAX_SAFE_INTEGER+1])assert.equal(compactSprayStride(39,true,count),1);
});
test('malformed particle indices cannot emit accents or interrupt a frame',()=>{
 for(const i of [...nonnumeric(3),Number.MAX_SAFE_INTEGER+1,3.5,-6])assert.equal(sprayAccent(39,true,false,false,i,0),0);
});
test('integer versions, stride boundaries, and valid indexed accents remain authored',()=>{
 for(const version of [0,38,39,40,Number.MAX_SAFE_INTEGER]){
  assert.equal(cinematicSpray(version),version>=39);
  for(const count of [0,24,25,144])assert.equal(compactSprayStride(version,true,count),version>=39&&count>24?3:1);
  for(let i=0;i<144;i++)assert.equal(sprayAccent(version,true,false,false,i,.18),version>=39&&i%9===3?.25:0);
 }
 assert.equal(standingContactCue(39,hit,false).height,1.32);
});
