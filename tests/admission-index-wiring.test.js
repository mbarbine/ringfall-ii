// tests/admission-index-wiring.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { AdmissionLedger, admissionLimits } from '../edge/admission.js';

test('live admission constructor upgrades existing storage without changing limits or lease identity', async t => {
  const db = new DatabaseSync(':memory:'); t.after(() => db.close());
  db.exec('CREATE TABLE admission_windows(source TEXT,kind TEXT,slot INTEGER,hits INTEGER,expires INTEGER,PRIMARY KEY(source,kind)); CREATE TABLE room_leases(room TEXT PRIMARY KEY,source TEXT,expires INTEGER)');
  const source='a'.repeat(64),other='b'.repeat(64),room='11111111-2222-3333-4444-555555555555';
  db.prepare('INSERT INTO admission_windows VALUES(?,?,?,?,?)').run(source,'telemetry',0,admissionLimits.telemetry.count,admissionLimits.telemetry.ms);
  // Execute SQL on invocation, as the Durable Object storage interface does.
  const storage={sql:{exec(sql,...args){const rows=db.prepare(sql).all(...args);return {toArray:()=>rows};}},transactionSync(fn){db.exec('BEGIN');try{const value=fn();db.exec('COMMIT');return value;}catch(error){db.exec('ROLLBACK');throw error;}}};
  const ledger=new AdmissionLedger(storage);
  assert.match(db.prepare('EXPLAIN QUERY PLAN DELETE FROM admission_windows WHERE expires<=?').all(10).map(r=>r.detail).join(' '),/admission_windows_expiry/);
  const consume={action:'consume',kind:'telemetry',source};
  const denied=ledger.apply(consume,1);assert.equal(denied.status,429);assert.equal(denied.headers.get('cache-control'),'no-store');
  assert.equal(ledger.apply(consume,admissionLimits.telemetry.ms).status,200);
  const now=admissionLimits.telemetry.ms;
  const reserve=ledger.apply({action:'reserve',source,room,expires:now+1000},now);
  assert.equal(reserve.status,200);assert.equal((await reserve.json()).expires,now+1000);
  assert.equal(ledger.apply({action:'reserve',source:other,room,expires:now+2000},now+1).status,409);
  assert.equal(ledger.apply({action:'renew',room,expires:now+3000},now+2).status,200);
  assert.deepEqual(db.prepare('SELECT source,expires FROM room_leases WHERE room=?').get(room),Object.assign(Object.create(null),{source,expires:now+3000}));
  new AdmissionLedger(storage);
  assert.equal(ledger.apply({action:'release',room},now+3).status,200);
  assert.equal(ledger.apply({action:'renew',room,expires:now+4000},now+4).status,410);
});
