// tests/sql-indexes.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { ensureSqlIndexes } from '../edge/sql-indexes.js';
function db(t, schema, seed) {
  const d = new DatabaseSync(':memory:'); t.after(() => d.close()); d.exec(schema); seed(d); return d;
}
function compare(t, d, scope, sql, args, index) {
  const plan = () => d.prepare('EXPLAIN QUERY PLAN ' + sql).all(...args).map(x => x.detail).join(' | ');
  const rows = d.prepare(sql).all(...args); const before = plan();
  ensureSqlIndexes(d, scope); ensureSqlIndexes(d, scope);
  const after = plan(); assert.deepEqual(d.prepare(sql).all(...args), rows);
  assert.match(after, new RegExp(index)); t.diagnostic(before + ' => ' + after);
}
test('admission expiry lookup uses an index and preserves expiry boundaries', t => {
  const d = db(t, 'CREATE TABLE admission_windows(source TEXT,kind TEXT,slot INTEGER,hits INTEGER,expires INTEGER,PRIMARY KEY(source,kind))', d => {
    const insert = d.prepare('INSERT INTO admission_windows VALUES(?,?,?,?,?)');
    for (let i = 0; i < 4096; i++) insert.run(String(i), 'queue', 0, 1, i);
  });
  compare(t,d,'admission','SELECT source FROM admission_windows WHERE expires<=? ORDER BY expires',[200],'admission_windows_expiry');
  d.prepare('DELETE FROM admission_windows WHERE expires<=?').run(200);
  assert.equal(d.prepare('SELECT min(expires) AS n FROM admission_windows').get().n,201);
});
test('leaderboard preserves tie ordering using the partial ranking index', t => {
  const d = db(t, 'CREATE TABLE standings(player TEXT PRIMARY KEY,rating INTEGER DEFAULT 1000,played INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,wrestler TEXT); CREATE TABLE entrants(player TEXT PRIMARY KEY,wrestler TEXT,expires INTEGER,room TEXT,pass TEXT,seat INTEGER,rules INTEGER)', d => {
    const insert=d.prepare('INSERT INTO standings VALUES(?,?,?,?,?)');
    for(let i=0;i<20000;i++) insert.run(String(i).padStart(6,'0'),1000+i%17,i%4, i%7,'chad');
  });
  compare(t,d,'ladder','SELECT wrestler,rating,played,wins,substr(player,1,6) AS badge FROM standings WHERE played>0 ORDER BY rating DESC,wins DESC,player LIMIT 10',[],'standings_ranked_order');
});
test('room result and queued-opponent queries retain existing selection', t => {
  const d = db(t, 'CREATE TABLE standings(player TEXT PRIMARY KEY,rating INTEGER DEFAULT 1000,played INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,wrestler TEXT); CREATE TABLE entrants(player TEXT PRIMARY KEY,wrestler TEXT,expires INTEGER,room TEXT,pass TEXT,seat INTEGER,rules INTEGER); CREATE INDEX entrants_age ON entrants(expires)', d => {
    const insert=d.prepare('INSERT INTO entrants VALUES(?,?,?,?,?,?,?)');
    for(let i=0;i<20000;i++) insert.run(String(i),'chad',i,i%3===0?null:'r'+Math.floor(i/2),'pass',i%2, i%2===0?39:38);
  });
  const room='SELECT * FROM entrants WHERE room=? ORDER BY seat';
  compare(t,d,'ladder',room,['r8'],'entrants_room_seat');
  d.exec('DROP INDEX entrants_unassigned_order');
  const queue='SELECT * FROM entrants WHERE room IS NULL AND player<>? AND rules=? ORDER BY expires LIMIT 1';
  compare(t,d,'ladder',queue,['0',39],'entrants_unassigned_order');
});
test('registry expiry cleanup preserves current-window rows',t=>{
  const d=db(t,'CREATE TABLE publish_limits(source TEXT PRIMARY KEY,window INTEGER NOT NULL,tally INTEGER NOT NULL)',d=>{
    const insert=d.prepare('INSERT INTO publish_limits VALUES(?,?,?)');for(let i=0;i<20000;i++)insert.run(String(i),i%5,1);
  });
  compare(t,d,'registry','SELECT source FROM publish_limits WHERE window<? ORDER BY window,source',[2],'publish_limits_window');
  d.prepare('DELETE FROM publish_limits WHERE window<?').run(2);
  assert.equal(d.prepare('SELECT count(*) AS n FROM publish_limits').get().n,12000);
  assert.throws(()=>ensureSqlIndexes(d,'unknown'),/Unknown/);
});
