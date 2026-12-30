// tests/highlight-share-card-admission.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exhibitionLink,readSharedHighlight} from '../src/highlight-desk.js';

const cue={start:44,tick:134,end:188};
const card='a=chad&b=dale&format=standard&venue=dome&seed=87&rules=39&strategy=counter';
const shared=`live=0&${card}&highlight=44-134-188`;
for(const [key,value] of Object.entries({a:'atlas',b:'atlas',format:'other',venue:'gym',seed:'88',rules:'38',strategy:'pressure'})){
  test(`rejects ambiguous recorded card field ${key}`,()=>{
    assert.equal(readSharedHighlight(new URLSearchParams(`${shared}&${key}=${value}`)),null);
  });
}
test('rejects equivalent duplicate card fields after query decoding',()=>{
  assert.equal(readSharedHighlight(new URLSearchParams(`${shared}&%73eed=87`)),null);
});
test('rejects a simultaneous tick-only replay instruction',()=>{
  assert.equal(readSharedHighlight(new URLSearchParams(`${shared}&tick=134`)),null);
});
test('unambiguous public card and legacy trim remain readable',()=>{
  assert.deepEqual(readSharedHighlight(new URLSearchParams(shared)),cue);
  assert.deepEqual(readSharedHighlight(new URLSearchParams('live=0&highlight=44-134-188')),cue);
  const link=exhibitionLink(`https://frwf.example/exhibition.html?${card}&tick=1&live=1#old`,90,cue);
  assert.deepEqual(readSharedHighlight(link.searchParams),cue);
  assert.equal(link.searchParams.has('tick'),false);
});
