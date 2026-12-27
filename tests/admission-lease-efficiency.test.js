// tests/admission-lease-efficiency.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {AdmissionLedger,admissionLimits} from '../edge/admission.js';

const source='a'.repeat(64), other='b'.repeat(64);
const room=i=>`00000000-0000-4000-8000-${i.toString(16).padStart(12,'0')}`;
const changed=db=>db.prepare('SELECT total_changes() AS n').get().n;
function fixture(t){
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const storage={sql:{exec(sql,...args){const rows=db.prepare(sql).all(...args);return {toArray:()=>rows};}},
    transactionSync(fn){db.exec('BEGIN');try{const result=fn();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}}};
  return {db,storage,ledger:new AdmissionLedger(storage)};
}

test('identical lease retries do not rewrite SQLite rows; changed expiry keeps identity',async t=>{
  const {db,ledger}=fixture(t),now=1000,expires=10000,id=room(1);
  const reservation={action:'reserve',source,room:id,expires};
  const renewal={action:'renew',room:id,expires};
  assert.equal((await ledger.apply(reservation,now).json()).expires,expires);
  const initial=db.prepare('SELECT rowid,source,expires FROM room_leases WHERE room=?').get(id);
  const before=changed(db);
  for(let i=0;i<1000;i++){
    const reply=ledger.apply(i%2?reservation:renewal,now);
    assert.equal(reply.status,200);assert.equal((await reply.json()).expires,expires);
  }
  const writes=changed(db)-before;
  t.diagnostic(`1000 identical retries: ${writes} SQLite row changes`);
  assert.equal(writes,0);
  assert.equal(ledger.apply({...renewal,expires:expires+1},now).status,200);
  assert.equal(changed(db)-before,1);
  assert.deepEqual({...db.prepare('SELECT rowid,source,expires FROM room_leases WHERE room=?').get(id)},
    {rowid:initial.rowid,source,expires:expires+1});
});

test('source count uses covering index on existing storage and preserves both limits',t=>{
  const {db,storage,ledger}=fixture(t),now=1000,expires=10000;
  // Exercise a reopened object and repeatable index creation.
  new AdmissionLedger(storage);
  const query='SELECT count(*) AS n FROM room_leases WHERE source=?';
  const plan=()=>db.prepare('EXPLAIN QUERY PLAN '+query).all(source).map(x=>x.detail).join(' ');
  const reserve=(s,i)=>ledger.apply({action:'reserve',source:s,room:room(i),expires},now);
  for(let i=0;i<admissionLimits.sourceRooms;i++)assert.equal(reserve(source,i).status,200);
  assert.equal(reserve(source,999).status,429);
  for(let i=admissionLimits.sourceRooms;i<admissionLimits.rooms;i++)
    assert.equal(reserve(i.toString(16).padStart(64,'0'),i).status,200);
  assert.equal(reserve(other,999).status,503);
  assert.equal(db.prepare(query).get(source).n,admissionLimits.sourceRooms);
  const indexed=plan();t.diagnostic(indexed);
  assert.match(indexed,/COVERING INDEX room_leases_source/);
  db.exec('DROP INDEX room_leases_source');
  assert.match(plan(),/SCAN room_leases/);
  new AdmissionLedger(storage);
  assert.match(plan(),/COVERING INDEX room_leases_source/);
  assert.equal(db.prepare(query).get(source).n,admissionLimits.sourceRooms);
});

test('expiry cap, conflict, release, and exact-expiry cleanup are unchanged',async t=>{
  const {db,ledger}=fixture(t),now=1000,id=room(1),max=now+admissionLimits.leaseMs;
  const reserve={action:'reserve',source,room:id,expires:max+100};
  assert.equal((await ledger.apply(reserve,now).json()).expires,max);
  assert.equal(ledger.apply({...reserve,source:other},now).status,409);
  assert.equal(ledger.apply({...reserve,expires:now},now).status,400);
  assert.equal(ledger.apply({action:'renew',room:id,expires:max},max-1).status,200);
  assert.equal(ledger.apply({action:'renew',room:id,expires:max+100},max).status,410);
  assert.equal(db.prepare('SELECT count(*) AS n FROM room_leases').get().n,0);
  assert.equal(ledger.apply({...reserve,source:other,expires:max+100},max).status,200);
  assert.equal(ledger.apply({action:'release',room:id},max).status,200);
  assert.equal(ledger.apply({action:'renew',room:id,expires:max+100},max).status,410);
});
