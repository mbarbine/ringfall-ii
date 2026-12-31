import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {checkGuardRecovery,guardContext} from '../combat-guard-reference.mjs';
import {collections,reference} from '../combat-fit-reference.mjs';
import {jointOrder,restoreComparisons,locateChange,diagnoseFit} from '../combat-fit-audit.mjs';

const read=file=>readFileSync(new URL('../../docs/research/combat-atlas/'+file,import.meta.url),'utf8');
const archives=collections.map(c=>read(c.file)),comparison=read('fitted-comparison.js');
const stored=restoreComparisons(comparison,archives);
function move(row,values) {
  const bytes=Buffer.from(row.data,'base64');
  for(const [index,delta] of values)bytes.writeInt16LE(bytes.readInt16LE(index*2)+delta,index*2);
  return {...row,key:createHash('sha256').update(bytes).digest('hex'),data:bytes.toString('base64')};
}

test('reconstruct the fixed reference from its two archives and refuse a changed record',()=>{
  for(const [i,pin] of collections.entries()){
    const report=diagnoseFit(pin,stored[i],stored[i]);
    assert.equal(report.observed,pin.playback);
    assert.equal(report.changedScalars,0);
    assert.deepEqual(report.changes,[]);
    assert.throws(()=>diagnoseFit(pin,stored[i].slice(1),stored[i]),/coverage/);
    assert.throws(()=>diagnoseFit(pin,[...stored[i]].reverse(),stored[i]),/Unverified/);
  }
  assert.throws(()=>restoreComparisons(comparison.replace(reference,'a'.repeat(40)),archives),/wrapper/);
  assert.throws(()=>restoreComparisons(comparison.replace('"index":0','"index":-1'),archives),/reference row/);
  assert.throws(()=>restoreComparisons(comparison.replace(/"peak":\d+/,'"peak":0'),archives),/summary/);
  assert.throws(()=>restoreComparisons(comparison,[archives[0],archives[1]+' ']),/identity/);
  assert.throws(()=>restoreComparisons(comparison+'\n',archives),/wrapper/);
});

test('trace signed axis and body displacements to the actual joint, seat and sampled tick',()=>{
  const rows=stored[1],pin=collections[1];
  for(const seat of [0,1]){
    const index=rows.findIndex(r=>r.seat===seat),row=rows[index];
    const j=jointOrder.indexOf('rightHand'),k=jointOrder.indexOf('leftShin');
    const at=90+45+3*j;
    const other=(row.size-1)*90+3*k;
    const changed=move(row,[[at,-3],[at+1,4],[other+2,-5]]);
    const report=diagnoseFit(pin,rows,rows.with(index,changed));
    assert.notEqual(report.observed,pin.playback);
    assert.equal(report.changedRows,1);
    assert.equal(report.changedSamples,2);
    assert.equal(report.changedScalars,3);
    const [diff]=report.changes;
    assert.deepEqual(diff.joints,[['leftShin'],['rightHand']]);
    assert.deepEqual(diff.peakAxis,{tick:row.ticks.at(-1),seat,joint:'leftShin',axis:'z',mm:5});
    assert.deepEqual(diff.largest,{tick:row.ticks[1],seat:1-seat,joint:'rightHand',squared:25});
    assert.deepEqual(diff.samples[0].changes[0].delta,[-3,4,0]);
    assert.equal(diff.samples[0].changes[0].actor,row.pair[1]);
    assert.equal(diff.samples[1].fromContact,row.ticks.at(-1)-row.contact);
    assert.equal(locateChange(row,row,index),null);
    assert.throws(()=>locateChange(row,{...row,command:'new route'},index),/Command/);
    assert.throws(()=>locateChange(row,{...changed,key:row.key},index),/Invalid fitted/);
  }
});

test('the extra context check excludes only post-contact elbows, preserving hands and earlier poses',()=>{
  const rows=stored[1],base=guardContext(rows);
  for(const seat of [0,1]){
    const i=rows.findIndex(r=>r.seat===seat&&r.ticks[0]<r.contact&&r.ticks.at(-1)>r.contact);
    assert(i>=0);
    const row=rows[i],when=row.ticks.indexOf(row.contact);
    assert(when>0);
    for(const role of [0,45])for(const joint of ['leftForearm','rightForearm','rightHand','leftUpperArm','head']){
      const k=role+3*jointOrder.indexOf(joint);
      const changed=frame=>rows.with(i,move(row,[[frame*90+k+2,1]]));
      assert.notEqual(guardContext(changed(0)),base);
      for(const at of [when,when+1])
        assert.equal(guardContext(changed(at))===base,joint.endsWith('Forearm'));
    }
  }
});

test('a previous engine, wrong collection, changed authority or different anatomy cannot replace the reviewed return',()=>{
  const rows=stored[1],r=rows[0];
  assert.throws(()=>checkGuardRecovery(rows,rows),/Changed coordinates/);
  assert.throws(()=>checkGuardRecovery(rows,stored[0]),/coverage/);
  for(const change of [{tick:r.tick+1},{command:'different'},{seat:1-r.seat},{pair:[...r.pair].reverse()}])
    assert.throws(()=>checkGuardRecovery(rows,rows.with(0,{...r,...change})),/Command, timing or actor/);
  assert.throws(()=>checkGuardRecovery(rows,rows.with(0,move(r,[[0,1]]))),/Unreviewed head/);
  assert.throws(()=>checkGuardRecovery(rows,rows.with(0,move(r,[[3*jointOrder.indexOf('leftForearm'),1]]))),
    /Changed coordinates/);
  assert.throws(()=>checkGuardRecovery(rows,rows.with(0,{...r,key:'1'.repeat(64)})),/Invalid fitted/);
});
