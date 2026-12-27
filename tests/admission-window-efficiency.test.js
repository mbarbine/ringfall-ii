// tests/admission-window-efficiency.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {AdmissionLedger,admissionLimits} from '../edge/admission.js';

const source=i=>i.toString(16).padStart(64,'0');
function fixture(t){
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const writes=[];
  const storage={sql:{exec(sql,...args){
    if(/^(INSERT|UPDATE).*admission_windows/.test(sql))writes.push({sql,args});
    const rows=db.prepare(sql).all(...args);return {toArray:()=>rows};
  }},transactionSync(fn){db.exec('BEGIN');try{const result=fn();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}}};
  const ledger=new AdmissionLedger(storage);
  return {db,ledger,writes};
}
const consume=(ledger,i,kind,now)=>ledger.apply({action:'consume',source:source(i),kind},now);
const entry=(db,i,kind)=>({...db.prepare('SELECT rowid,* FROM admission_windows WHERE source=? AND kind=?').get(source(i),kind)});

test('same-slot budget hits preserve row identity and avoid secondary-index mutations',t=>{
  const {db,ledger,writes}=fixture(t),now=1000,kind='connect',policy=admissionLimits[kind];
  assert.equal(consume(ledger,1,kind,now).status,200);
  const original=entry(db,1,kind);
  for(let i=1;i<policy.count;i++)assert.equal(consume(ledger,1,kind,now+i).status,200);
  const denied=consume(ledger,1,kind,now+policy.count);
  assert.equal(denied.status,429);assert.equal(denied.headers.get('retry-after'),'59');
  assert.equal(writes.length,policy.count);
  const actual=entry(db,1,kind);
  t.diagnostic(`rowid ${original.rowid} => ${actual.rowid}; ${writes.filter(w=>w.sql.startsWith('UPDATE')).length} in-place updates`);
  assert.deepEqual(actual,{...original,hits:policy.count});
  for(const {sql,args} of writes.slice(1)){
    const opcodes=db.prepare('EXPLAIN '+sql).all(...args).map(row=>row.opcode);
    assert(!opcodes.includes('IdxDelete')&&!opcodes.includes('IdxInsert'),'same-slot writes must not maintain unchanged indexes');
  }
});

test('exact boundaries, source/kind separation, clock rollback and denial headers are preserved',t=>{
  const {db,ledger}=fixture(t),ms=admissionLimits.queue.ms;
  assert.equal(consume(ledger,1,'queue',ms+1).status,200);
  assert.equal(consume(ledger,1,'connect',ms+1).status,200);
  assert.equal(consume(ledger,2,'queue',ms+1).status,200);
  assert.equal(consume(ledger,1,'queue',ms+2).status,200);
  assert.equal(entry(db,1,'queue').hits,2);
  assert.equal(consume(ledger,1,'queue',ms-1).status,200);
  assert.deepEqual({...entry(db,1,'queue'),rowid:0},{rowid:0,source:source(1),kind:'queue',slot:0,hits:1,expires:ms});
  assert.equal(consume(ledger,1,'queue',ms).status,200);
  assert.equal(entry(db,1,'queue').slot,1);assert.equal(entry(db,1,'queue').hits,1);
  assert.equal(entry(db,1,'connect').hits,1);assert.equal(entry(db,2,'queue').hits,1);
  for(let i=1;i<admissionLimits.queue.count;i++)assert.equal(consume(ledger,1,'queue',ms).status,200);
  const denied=consume(ledger,1,'queue',2*ms-1);
  assert.equal(denied.status,429);assert.equal(denied.headers.get('retry-after'),'1');
  assert.equal(denied.headers.get('cache-control'),'no-store');
  assert.equal(consume(ledger,1,'queue',2*ms).status,200);
  assert.equal(entry(db,1,'queue').hits,1);
});

test('existing windows remain usable at capacity and expired rows reopen capacity',t=>{
  const {db,ledger}=fixture(t),now=1000,kind='queue',ms=admissionLimits[kind].ms;
  const insert=db.prepare('INSERT INTO admission_windows VALUES(?,?,?,?,?)');
  for(let i=0;i<admissionLimits.windows;i++)insert.run(source(i),kind,0,1,ms);
  assert.equal(consume(ledger,admissionLimits.windows,kind,now).status,503);
  assert.equal(consume(ledger,0,kind,now).status,200);
  assert.equal(entry(db,0,kind).hits,2);
  assert.equal(consume(ledger,admissionLimits.windows,kind,ms).status,200);
  assert.equal(db.prepare('SELECT count(*) AS n FROM admission_windows').get().n,1);
});
