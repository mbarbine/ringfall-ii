// tests/replay-tape-dense-admission.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReplayTape,makeReplayTape,attachReplayHighlights,captureReplayOrigin,REPLAY_RETENTION_MS} from '../src/replay-tape.js';

const now=100000,options={ids:['a','b'],seed:42,rules:39};
const mark={start:0,tick:1,end:2,serial:1,kind:'Strike',label:'Kick'};
function fixture(){
  const match={version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0},{id:'b',slot:1}],result:null};
  const origin=captureReplayOrigin(options,match);
  match.tick=2;match.phase='result';match.result={winner:0,method:'Time',tick:2};
  return {id:'dense',origin,changes:[[0,{}]],match,marks:[mark],now};
}
const modern=()=>makeReplayTape(fixture());
const legacy=()=>({v:39,options:{...options,ids:[...options.ids]},changes:[[0,{}]]});
const inherited=(value)=>{const a=new Array(1);Object.setPrototypeOf(a,Object.assign(Object.create(Array.prototype),{0:value}));return a;};
for(const [name,make] of [['legacy',legacy],['command',modern]]){
  test(`${name} rejects missing fighter slots after structured cloning`,()=>{
    const tape=make();delete tape.options.ids[0];
    assert.throws(()=>validateReplayTape(structuredClone(tape)),/Invalid replay header/);
  });
  test(`${name} rejects inherited fighter slots`,()=>{
    const tape=make();const ids=inherited('a');ids[1]='b';tape.options.ids=ids;
    assert.throws(()=>validateReplayTape(tape),/Invalid replay header/);
  });
}
test('persisted command replay rejects sparse highlight slots',()=>{
  const tape=modern();tape.highlights=new Array(1);
  assert.throws(()=>validateReplayTape(structuredClone(tape)),/Invalid replay checkpoint/);
});
test('persisted command replay rejects inherited highlight slots',()=>{
  const tape=modern();tape.highlights=inherited(mark);
  assert.throws(()=>validateReplayTape(tape),/Invalid replay checkpoint/);
});
test('direct tape construction cannot certify a missing highlight slot',()=>{
  assert.throws(()=>makeReplayTape({...fixture(),marks:new Array(1)}),/Invalid replay checkpoint/);
});
test('dense modern and legacy cards remain valid with the original deadline',()=>{
  const tape=modern();assert.equal(validateReplayTape(tape),tape);
  assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);
  assert.equal(tape.highlights.length,1);
  assert.deepEqual(validateReplayTape(legacy()).options.ids,['a','b']);
});
test('optional capture metadata still skips holes without discarding the certified tape',()=>{
  const tape=makeReplayTape({...fixture(),marks:[]});
  const marks=[,mark];const attached=attachReplayHighlights(tape,marks);
  assert.deepEqual(attached.highlights,[mark]);assert.equal(attached.expiresAt,tape.expiresAt);
  assert.equal(attached.terminal,tape.terminal);
});
