// tests/cloth-shell-adjacency.test.js
// Preserve original contact counts, retry order and every Float32 output byte.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {shellContacts} from '../src/cloth-shell.js';
import {shellAdjacencyCases} from './fixtures/cloth-shell-adjacency-cases.mjs';

const reference=JSON.parse(await readFile(new URL('./fixtures/cloth-shell-adjacency-reference.json',import.meta.url),'utf8'));
assert.equal(reference.revision,'103e6f01bd475c9401825e9509c742c6585db7ce');
assert.equal(reference.sourceSha256,'3ae71c55cfa6da9b10f077717da4aae49fd6b5f272bbac7081f41abc74247799');
assert.deepEqual(Object.keys(reference.observations),shellAdjacencyCases.map(item=>item.name));

for(const fixture of shellAdjacencyCases)test('raw shared-vertex pre-stamps preserve the original solve · '+fixture.name,()=>{
  const actual=fixture.run(shellContacts);
  assert.deepEqual(actual,reference.observations[fixture.name]);
  if(fixture.name==='shared-fan-rewind'){
    assert.ok(actual[0].contacts>0,'the independent crossing must still be solved');
    assert.deepEqual(actual[2],actual[0],'rewind must reproduce the complete solve');
  }else if(fixture.name==='raw-distinct-sewn-representative'){
    assert.ok(actual[0].contacts>0,'a welded representative is not a raw shared vertex');
  }else if(fixture.name==='lining-repeated-indices-empty-exterior'){
    assert.deepEqual(actual.at(-1).records.map(record=>record.contacts),[0,0]);
  }else if(fixture.name==='64-and-65-incidence-fallback'){
    for(const fan of actual)assert.ok(fan.records[0].contacts>0,'dense fans retain the original fallback');
  }else{
    assert.ok(actual[0].contacts>0);
    assert.deepEqual(actual[0].retries.map(retry=>retry.args[0]),[5]);
    assert.equal(actual[1].contacts,0);
  }
});
