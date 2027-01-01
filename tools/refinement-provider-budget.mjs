// tools/refinement-provider-budget.mjs — Transactional admission for remote synthetic evaluation only.
import { createHash } from 'node:crypto';

const money = v => Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000_000_000;
const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const providerId = v => typeof v === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(v);
const tokenId = v => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const int = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
const hash = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');

// Use one dedicated private database for all authorized remote jobs in a budget scope.
// Unresolved calls retain both their reservation and concurrency slot indefinitely.
// Provider-side hard limits and independently verified terminal receipts are prerequisites.
export function createProviderBudget(db, { ceilingMicros, maxInFlight, providers } = {}) {
  if (!money(ceilingMicros) || !int(maxInFlight, 1, 8) || !Array.isArray(providers) ||
      !int(providers.length, 1, 8) || !providers.every(providerId) || new Set(providers).size !== providers.length) {
    throw Error('Explicit provider budget policy required');
  }
  const allowed = new Set(providers);
  const policy = JSON.stringify({ ceilingMicros, maxInFlight, providers: [...allowed].sort() });
  const tx = (action, initialize = false) => {
    const checked = () => { if (!initialize) assertPolicy(); return action(); };
    // The scheduled bridge may own the enclosing immediate transaction.
    if (db.isTransaction === true) {
      db.exec('SAVEPOINT provider_budget');
      try { const result = checked(); db.exec('RELEASE provider_budget'); return result; }
      catch (error) { db.exec('ROLLBACK TO provider_budget; RELEASE provider_budget'); throw error; }
    }
    db.exec('BEGIN IMMEDIATE');
    try { const result = checked(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS provider_budget_policy (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS provider_budget_job (
      key TEXT PRIMARY KEY, plan TEXT NOT NULL, start INTEGER NOT NULL, count INTEGER NOT NULL,
      attempt INTEGER NOT NULL, token TEXT NOT NULL UNIQUE, provider TEXT NOT NULL, reserved INTEGER NOT NULL,
      outcome TEXT, actual INTEGER, receipt TEXT, submission TEXT,
      UNIQUE(plan,start,attempt)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS provider_budget_command (
      key TEXT PRIMARY KEY REFERENCES provider_budget_job(key), body TEXT NOT NULL
    ) STRICT;`);
  const persistedPolicy = db.prepare('SELECT body FROM provider_budget_policy WHERE id=1');
  function assertPolicy() {
    if (persistedPolicy.get()?.body !== policy) throw Error('Persisted provider budget policy missing or differs');
  }
  tx(() => {
    // Never adopt a replacement budget over existing reservation or command history.
    if (!persistedPolicy.get()) {
      if (db.prepare('SELECT 1 FROM provider_budget_job LIMIT 1').get() ||
          db.prepare('SELECT 1 FROM provider_budget_command LIMIT 1').get()) {
        throw Error('Persisted provider budget policy missing with existing history');
      }
      db.prepare('INSERT INTO provider_budget_policy VALUES(1,?)').run(policy);
    }
    assertPolicy();
  }, true);
  const byKey = db.prepare('SELECT * FROM provider_budget_job WHERE key=?');
  const prior = db.prepare('SELECT * FROM provider_budget_job WHERE plan=? AND start=? ORDER BY attempt DESC LIMIT 1');
  const token = db.prepare('SELECT key FROM provider_budget_job WHERE token=?');
  const totals = db.prepare(`SELECT coalesce(sum(CASE WHEN outcome IS NULL THEN reserved ELSE 0 END),0) AS reserved,
    coalesce(sum(actual),0) AS spent, coalesce(sum(CASE WHEN outcome IS NULL THEN 1 ELSE 0 END),0) AS inFlight,
    coalesce(sum(CASE WHEN actual > reserved THEN 1 ELSE 0 END),0) AS overruns FROM provider_budget_job`);
  function status() {
    assertPolicy();
    const { reserved, spent, inFlight, overruns } = totals.get();
    const remainingMicros = Math.max(0, ceilingMicros - reserved - spent);
    return { ceilingMicros, maxInFlight, reservedMicros: reserved, spentMicros: spent, remainingMicros, inFlight,
      halted: overruns > 0 || reserved + spent > ceilingMicros, promotionAuthorized: false };
  }
  function reserve(job, provider, maxCostMicros, makeCommand) {
      const {plan, start, count, attempt, token: lease} = job ?? {};
      if (!digest(plan) || !int(start, 0, 1379) || start % 8 !== 0 || count !== Math.min(8, 1380 - start) ||
          !int(attempt, 1, 3) || !tokenId(lease) || !allowed.has(provider) || !money(maxCostMicros)) {
        throw Error('Invalid synthetic shard reservation');
      }
      const key = hash(['frwf2.proxy-provider.v1', plan, start, count, attempt, lease, provider]);
      return tx(() => {
        const existing = byKey.get(key);
        if (existing) {
          if (existing.reserved !== maxCostMicros) throw Error('Conflicting cost reservation');
          return { key, dispatch: false, reason: 'already-recorded' };
        }
        if (token.get(lease)) throw Error('Lease already bound');
        const previous = prior.get(plan, start);
        if (previous && (previous.count !== count || previous.attempt >= attempt)) throw Error('Conflicting shard identity');
        if ((!previous && attempt !== 1) || (previous && (attempt !== previous.attempt + 1 ||
            !['failed', 'not-submitted'].includes(previous.outcome)))) {
          return { key, dispatch: false, reason: 'prior-attempt-not-cleared' };
        }
        const current = status();
        if (current.halted || maxCostMicros > current.remainingMicros) return { key, dispatch: false, reason: 'budget' };
        if (current.inFlight >= maxInFlight) return { key, dispatch: false, reason: 'capacity' };
        db.prepare('INSERT INTO provider_budget_job(key,plan,start,count,attempt,token,provider,reserved) VALUES(?,?,?,?,?,?,?,?)')
          .run(key,plan,start,count,attempt,lease,provider,maxCostMicros);
        if (makeCommand) {
          const command = makeCommand(key), body = JSON.stringify(command);
          if (command?.payload?.key !== key || typeof body !== 'string' || Buffer.byteLength(body) > 16384) throw Error('Invalid command journal');
          db.prepare('INSERT INTO provider_budget_command VALUES(?,?)').run(key,body);
          return { key, dispatch: true, reason: 'reserved', command };
        }
        return { key, dispatch: true, reason: 'reserved' };
      });
  }
  return {
    status,
    usesDatabase: connection => connection === db,
    inTransaction: () => db.isTransaction,
    reserve(job, provider, maxCostMicros) { return reserve(job,provider,maxCostMicros); },
    // Trusted signer only: reservation and exact signed envelope become visible together.
    reserveCommand(job, provider, maxCostMicros, makeCommand) {
      if (typeof makeCommand !== 'function') throw Error('Trusted command signer required');
      return reserve(job,provider,maxCostMicros,makeCommand);
    },
    commandForToken(lease) {
      if (!tokenId(lease)) throw Error('Invalid lease identity');
      assertPolicy();
      const row=db.prepare('SELECT c.body FROM provider_budget_command c JOIN provider_budget_job j ON j.key=c.key WHERE j.token=?').get(lease);
      return row ? JSON.parse(row.body) : null;
    },
    // Record only the digest of a trusted submission receipt, never provider credentials or raw player data.
    // Delayed authenticated submissions may follow passed/failed terminal receipts without reopening them.
    submitted(key, receiptSha256) {
      if (!digest(key) || !digest(receiptSha256)) throw Error('Invalid submission identity');
      return tx(() => {
        const row = byKey.get(key);
        if (!row || row.outcome === 'not-submitted' || (row.submission && row.submission !== receiptSha256)) throw Error('Invalid submission transition');
        if (row.submission) return false;
        db.prepare('UPDATE provider_budget_job SET submission=? WHERE key=?').run(receiptSha256,key);
        return true;
      });
    },
    // No timeout-based release. Only the trusted adapter may settle an independently verified terminal receipt.
    settle(key, {outcome, actualMicros, receiptSha256} = {}) {
      if (!digest(key) || !['passed','failed','not-submitted'].includes(outcome) || !money(actualMicros) ||
          !digest(receiptSha256) || (outcome === 'not-submitted' && actualMicros !== 0)) throw Error('Invalid terminal receipt');
      return tx(() => {
        const row = byKey.get(key);
        if (!row || (outcome === 'not-submitted' && row.submission)) throw Error('Invalid terminal transition');
        if (row.outcome) {
          if (row.outcome !== outcome || row.actual !== actualMicros || row.receipt !== receiptSha256) throw Error('Conflicting terminal receipt');
          return false;
        }
        db.prepare('UPDATE provider_budget_job SET outcome=?,actual=?,receipt=? WHERE key=?').run(outcome,actualMicros,receiptSha256,key);
        return true;
      });
    },
  };
}
