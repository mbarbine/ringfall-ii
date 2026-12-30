import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {collections,compareCollection,fitDelta,readRuns,reference,serializeRuns,sidecar} from '../combat-fit-reference.mjs';

const read=file=>readFileSync(new URL('../../docs/research/combat-atlas/'+file,import.meta.url),'utf8');
const decode=runInNewContext(read('fit-decoder.js')+'\ncomparisonFit',{atob,btoa});
const source=read('fitted-comparison.js');
const replay=JSON.parse(runInNewContext(source+'\nJSON.stringify(fittedComparison)'));

test('the browser reconstructs both full engine recordings and leaves every historical byte intact',()=>{
  assert.equal(replay.revision,reference);
  assert.equal(replay.groups.length,2);
  const checked=collections.map((pin,i)=>{
    const file=read(pin.file),archive=readRuns(file,pin.key),{changes}=replay.groups[i];
    assert.deepEqual([changes.length,changes.reduce((n,x)=>n+x.changes,0),Math.max(...changes.map(x=>x.peak))],
      i?[150,20362,733]:[108,18204,909]);
    const offsets=new Map(changes.map(c=>[c.index,c]));
    const rows=archive.map((record,index)=>({...decode(record,offsets.get(index))}));
    assert.equal(serializeRuns(pin.key,archive),file);
    return compareCollection(pin,file,rows);
  });
  assert.equal(sidecar(checked),source);
});

test('a changed command, participant, timestamp or coordinate cannot slip through as a comparison',()=>{
  const pin=collections[0],file=read(pin.file),rows=readRuns(file,pin.key);
  const change=replay.groups[0].changes[0],record=rows[change.index];
  for(const edit of [{tick:record.tick+1},{command:'other'},{seat:1-record.seat},{pair:[...record.pair].reverse()},
                      {ticks:record.ticks.slice(1)}])
    assert.throws(()=>fitDelta(record,{...record,...edit},0),/Command, timing or actor/);
  assert.throws(()=>fitDelta(record,{...record,key:change.key},0),/Invalid fitted coordinates/);
  assert.throws(()=>compareCollection(pin,file+' ',rows),/Historical identity/);
  assert.throws(()=>compareCollection(pin,file,rows.slice(1)),/coverage drift/);
  assert.throws(()=>compareCollection(pin,file,rows),/Fitted motion drift/);
  assert.throws(()=>sidecar(replay.groups.slice(1)),/Missing fitted collection/);
});

test('malformed or misapplied coordinate changes fail before the viewer can draw them',()=>{
  const pin=collections[0],rows=readRuns(read(pin.file),pin.key);
  const change=replay.groups[0].changes.find(c=>c.changes>=2),record=rows[change.index];
  assert.throws(()=>decode(record,{...change,oldKey:change.key}),/Wrong fit/);
  assert.throws(()=>decode(record,{...change,changes:1}),/Wrong fit/);
  assert.throws(()=>decode(record,{...change,peak:0}),/Inconsistent fit/);
  for(const index of [65535,Buffer.from(change.patch,'base64').readUInt16LE(0)]){
    const patch=Buffer.from(change.patch,'base64');
    patch.writeUInt16LE(index,4);
    assert.throws(()=>decode(record,{...change,patch:patch.toString('base64')}),/Unordered fit/);
  }
});
