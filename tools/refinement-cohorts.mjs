// tools/refinement-cohorts.mjs — Offline, bounded player-informed evidence analysis.
import { DIFFICULTY_TABLES, validateDifficultyTable } from '../src/cpu-difficulty-table.js';
import { proposeTable } from '../src/telemetry-analysis.js';

const tiers = ['rookie', 'normal', 'hard'];
const splits = ['development', 'holdout'];
const roles = ['human', 'cpu', 'proxy'];
const rosterId = value => typeof value === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(value);
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const count = (n, max = 36000) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const choice = (value, options) => options.includes(value) ? value : 'unknown';
const axes = {
  input: ['keyboard', 'touch', 'gamepad', 'mixed'],
  device: ['desktop', 'phone', 'tablet'],
  venue: ['dome', 'turkey_dome', 'yard', 'backstage', 'underground'],
  mode: ['singles', 'tag', 'royale', 'training', 'brawl', 'circuit', 'gauntlet', 'season', 'showground', 'room', 'online', 'ranked'],
  motion: ['standard', 'reduced'],
  network: ['local', 'low', 'medium', 'high'],
  skill: ['new', 'returning', 'experienced'],
  region: ['africa', 'asia', 'europe', 'north-america', 'oceania', 'south-america'],
  accessibility: ['standard', 'adapted', 'unknown'],
};
const blank = () => ({ matches: 0, seats: 0, unfinished: 0, wins: 0, losses: 0, draws: 0, attempts: 0 });
const proxyCell = () => ({ wins: 0, losses: 0, draws: 0 });
const sum = x => x.wins + x.losses + x.draws;

function normalize(row, dataset) {
  if (!object(row) || !sha(row.sampleId) || !splits.includes(row.split) || !['player', 'scheduled-proxy'].includes(row.source)) throw Error('Invalid evidence envelope');
  const r = row.record;
  if (!object(r) || r.schema !== 'frwf2.match-telemetry' || r.v !== 1 || r.rules !== dataset.rules || !tiers.includes(r.difficulty) || !count(r.lengthTicks) || !Array.isArray(r.fighters) || r.fighters.length < 2 || r.fighters.length > 4) throw Error('Invalid match record');
  const slots = new Set();
  const fighters = r.fighters.map(f => {
    if (!object(f) || !count(f.slot, r.fighters.length - 1) || slots.has(f.slot) || !roles.includes(f.control) || !object(f.stats?.attempts)) throw Error('Invalid fighter evidence');
    slots.add(f.slot);
    const attempts = Object.entries(f.stats.attempts);
    if (attempts.length > 240 || attempts.some(([k,v]) => !/^[a-z][a-z0-9_]{0,95}$/.test(k) || ['constructor','prototype'].includes(k) || !count(v))) throw Error('Invalid attempt counters');
    if (row.source === 'scheduled-proxy' && !rosterId(f.id)) throw Error('Proxy fighter identity required');
    return { slot: f.slot, control: f.control, ...(row.source === 'scheduled-proxy' ? { id: f.id } : {}), attempts: attempts.reduce((n, [,v]) => n + v, 0) };
  }).sort((a,b) => a.slot-b.slot);
  if (r.result !== null && (!object(r.result) || (r.result.winner !== null && !slots.has(r.result.winner)))) throw Error('Invalid outcome');
  const human = fighters.filter(f => f.control === 'human'), proxy = fighters.filter(f => f.control === 'proxy');
  if (row.source === 'player' && (!human.length || proxy.length)) throw Error('Player evidence must contain human seats and no proxy seats');
  if (row.source === 'scheduled-proxy' && (human.length || proxy.length !== 1 || fighters.length !== 2 || r.result === null || r.mode !== 'singles' || !axes.venue.includes(r.venue) || r.cpuPolicy !== 'brain-v1' || r.difficultyTable !== dataset.tableVersion || !count(r.seed, 0xffffffff))) throw Error('Proxy evidence requires a completed pinned-table singles fixture');
  return { source: row.source, split: row.split, tier: r.difficulty, seed: row.source === 'scheduled-proxy' ? r.seed : null,
    fighters, winner: r.result?.winner ?? null, finished: r.result !== null,
    axes: Object.fromEntries(Object.entries(axes).map(([k, options]) => [k, choice(k === 'venue' || k === 'mode' ? r[k] : row.context?.[k], options)])) };
}

function addPlayer(cell, row) {
  const human = row.fighters.filter(f => f.control === 'human');
  cell.matches++; cell.seats += human.length; cell.unfinished += Number(!row.finished);
  cell.attempts += human.reduce((n,f) => n+f.attempts,0);
  // A winner slot is not sufficient to infer team outcomes. Keep group play descriptive.
  if (row.finished && row.fighters.length === 2) for (const f of human) {
    if (row.winner === null) cell.draws++;
    else if (row.winner === f.slot) cell.wins++;
    else cell.losses++;
  }
}
const project = (cell, minimum) => cell.matches < minimum ? { suppressed: true } : { ...cell, suppressed: false };
const rate = cell => cell.wins + cell.losses ? cell.wins / (cell.wins + cell.losses) : null;

// A uniform Beta(1,1) prior and a 95% per-seat posterior gate limit
// noisy offline hypotheses. This is conditional on the Bernoulli model,
// not proof that seeded bouts are independent or that holdout passed.
const MIN_POSTERIOR_SUPPORT = .95;
function posteriorBelowParity(wins, losses) {
  // I_.45(wins+1,losses+1) = P(Bin(wins+losses+1,.45) > wins).
  // Scale around the mode to avoid underflow at the 20,000-row dataset cap.
  const p = .45, n = wins + losses + 1, mode = Math.floor((n + 1) * p);
  let total = 1, tail = mode > wins ? 1 : 0, weight = 1;
  for (let k = mode; k > 0; k--) {
    weight *= k / (n - k + 1) * (1 - p) / p;
    total += weight;
    if (k - 1 > wins) tail += weight;
  }
  weight = 1;
  for (let k = mode; k < n; k++) {
    weight *= (n - k) / (k + 1) * p / (1 - p);
    total += weight;
    if (k + 1 > wins) tail += weight;
  }
  return tail / total;
}

export function analyzeRefinement(dataset, { minimumPlayerMatches = 20 } = {}) {
  if (!object(dataset) || dataset.schema !== 1 || !/^[a-f0-9]{40}$/.test(dataset.revision ?? '') || !count(dataset.rules, 100000) || dataset.rules === 0 || !Object.hasOwn(DIFFICULTY_TABLES, dataset.tableVersion) || !Array.isArray(dataset.rows) || dataset.rows.length > 20000 || !count(minimumPlayerMatches, 10000) || minimumPlayerMatches < 20) throw Error('Invalid refinement dataset');
  const seen = new Map(), seeds = new Map(), fixtures = new Map(), pairs = new Map();
  const player = Object.fromEntries(splits.map(s => [s, { total: blank(), groups: new Map() }]));
  const proxy = Object.fromEntries(splits.map(s => [s, Object.fromEntries(tiers.map(t => [t, [proxyCell(), proxyCell()]]))]));
  let excluded = 0, duplicates = 0;
  for (const row of dataset.rows) {
    // Consent is an explicit upstream attestation; legacy submissions cannot supply it retroactively.
    if (row?.source === 'unverified-client' || (row?.source === 'player' && row.consent !== true)) { excluded++; continue; }
    const n = normalize(row, dataset), signature = JSON.stringify(n);
    if (seen.has(row.sampleId)) {
      if (seen.get(row.sampleId) !== signature) throw Error('Conflicting duplicate or split overlap');
      duplicates++; continue;
    }
    seen.set(row.sampleId, signature);
    if (n.source === 'scheduled-proxy') {
      if (seeds.has(n.seed) && seeds.get(n.seed) !== n.split) throw Error('Proxy seed crosses development and holdout');
      seeds.set(n.seed, n.split);
      const seat = n.fighters.find(f => f.control === 'proxy').slot, cell = proxy[n.split][n.tier][seat];
      // A producer cannot multiply a seeded seat fixture merely by relabeling its sample ID.
      const fixtureKey = [n.seed,n.tier,seat].join('/');
      if (fixtures.has(fixtureKey)) {
        if (fixtures.get(fixtureKey) !== signature) throw Error('Conflicting proxy fixture');
        duplicates++; continue;
      }
      fixtures.set(fixtureKey,signature);
      const proxyId = n.fighters.find(f => f.control === 'proxy').id, cpuId = n.fighters.find(f => f.control === 'cpu').id;
      const pairKey = JSON.stringify([n.split,n.tier,n.seed,n.axes.venue,proxyId,cpuId]);
      if (!pairs.has(pairKey)) pairs.set(pairKey,{split:n.split,tier:n.tier,seats:[null,null]});
      pairs.get(pairKey).seats[seat] = n.winner === null ? 'draws' : n.winner === seat ? 'wins' : 'losses';
      if (n.winner === null) cell.draws++; else if (n.winner === seat) cell.wins++; else cell.losses++;
    } else {
      const p = player[n.split]; addPlayer(p.total,n);
      const matchup = n.fighters.length!==2 ? 'group' : n.fighters.every(f=>f.control==='human') ? 'human-vs-human' : 'human-vs-cpu';
      for (const [axis,value] of Object.entries({ tier:n.tier,matchup,...n.axes })) {
        const key = axis + '/' + value;
        if (!p.groups.has(key)) p.groups.set(key,blank());
        addPlayer(p.groups.get(key),n);
      }
    }
  }
  const mirrored = Object.fromEntries(splits.map(s => [s,Object.fromEntries(tiers.map(t => [t,{pairs:0,unpaired:0,seats:[proxyCell(),proxyCell()]}]))]));
  for (const pair of pairs.values()) {
    const cell = mirrored[pair.split][pair.tier];
    if (pair.seats.some(x => x === null)) { cell.unpaired++; continue; }
    cell.pairs++; pair.seats.forEach((outcome,seat) => cell.seats[seat][outcome]++);
  }
  const table = DIFFICULTY_TABLES[dataset.tableVersion], next = { ...table, tiers: structuredClone(table.tiers) }, hypotheses = [];
  for (const tier of tiers) {
    const seats = mirrored.development[tier].seats, rates = seats.map(rate);
    // Tune only reciprocal fixtures with the same seed, venue and fighter roles. Draws are not silently losses.
    if (seats.some(x => x.wins+x.losses < 20)) continue;
    const soften = rates.every(x => x < .45), sharpen = rates.every(x => x > .55);
    if (!soften && !sharpen) continue;
    // Reciprocal seats must each support the same direction; never pool
    // their posterior probabilities as if they were independent trials.
    const support = seats.map(x => soften ? posteriorBelowParity(x.wins,x.losses) : posteriorBelowParity(x.losses,x.wins));
    if (support.some(p => !(p >= MIN_POSTERIOR_SUPPORT))) continue;
    const matches = seats.reduce((n,x) => n+x.wins+x.losses,0), proxyWins = seats.reduce((n,x) => n+x.wins,0);
    const proposal = proposeTable(table,{proxyTier:tier,proxy:{matches,proxyWins}},dataset.tableVersion+'-proposal');
    if (!proposal) continue;
    next.tiers[tier] = proposal.tiers[tier]; hypotheses.push({tier,decisive:matches,draws:seats.reduce((n,x)=>n+x.draws,0),seatWinRates:rates});
  }
  next.version = dataset.tableVersion+'-proposal'; next.source = 'offline-proxy-hypothesis';
  const proposal = hypotheses.length && !validateDifficultyTable(next).length ? next : null;
  return { schema:1, revision:dataset.revision, rules:dataset.rules, tableVersion:dataset.tableVersion,
    sourceBoundary:'Player observations require upstream attestation of consent for every included human seat. Player split independence and proxy provenance are producer-attested, not independently authenticated. No player identity is emitted.',
    excluded,duplicates,uniqueRecords:dataset.rows.length-excluded-duplicates,
    player:Object.fromEntries(splits.map(s=>[s,{total:project(player[s].total,minimumPlayerMatches),groups:Object.fromEntries([...player[s].groups].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,project(v,minimumPlayerMatches)]))}])),
    proxy:Object.fromEntries(splits.map(s=>[s,Object.fromEntries(tiers.map(t=>[t,proxy[s][t].map(c=>({...c,matches:sum(c),decisiveWinRate:rate(c)}))]))])),
    // Use player observations to prioritize controlled development fixtures, not to alter live difficulty.
    evaluationFocus:[...player.development.groups].filter(([,c])=>c.matches>=minimumPlayerMatches)
      .map(([cohort,c])=>({cohort,matches:c.matches,unfinishedRate:c.unfinished/c.matches,reason:'reproduce unfinished journeys; cause unverified'}))
      .filter(c=>c.unfinishedRate>0).sort((a,b)=>b.unfinishedRate-a.unfinishedRate||b.matches-a.matches||a.cohort.localeCompare(b.cohort)).slice(0,12),
    mirrored, hypotheses,proposal,holdoutUsedForTuning:false,requiresIndependentCandidateEvaluation:true,promotionAuthorized:false };
}
