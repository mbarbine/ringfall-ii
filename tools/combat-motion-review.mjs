// tools/combat-motion-review.mjs
// Offline join of current definitions, the evidence register and an immutable older pose sample.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { currentRules, moves, moveAt } from '../src/league.js';
import {groundStrikes} from '../src/ground-strikes.js';
import { actions } from '../src/mat-exchange.js';
import { choreography, throwTicks } from '../src/movebook.js';
import { routeAudit, auditCSV } from './combat-route-audit.mjs';
import { environmentalRoutes } from './combat-research-routes.mjs';
import { lowThrow } from '../src/chain.js';
import { parseCSV, reconcile, reconciliationCSV, verifyReviewSources } from './combat-research-reconcile.mjs';

const directory = new URL('../docs/research/combat-atlas/', import.meta.url);
const read = path => readFile(new URL(path, directory), 'utf8');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = message => { throw Error(message); };
const sourceTypes = ['Staged', 'Input fixture', 'Landing proxy', 'Context required'];

export function readArchive(html) {
  // Never evaluate the archived viewer or use its DOM as evidence.
  const start = html.indexOf('\nconst rows=');
  const end = html.indexOf(',runs=', start);
  if (start < 0 || end < 0) fail('Unrecognized roster archive');
  return JSON.parse(html.slice(start + '\nconst rows='.length, end));
}

export function currentCatalog() {
  const catalog = new Map();
  const environment = environmentalRoutes();
  for (const id of Object.keys(moves)) {
    const move = moveAt(id, currentRules);
    if (move?.id !== id) fail('Rules lookup failed for ' + id);
    const { displayName: name, category, animationKey } = move;
    const row = { id, name, category, binding: animationKey, registry: 'league' };
    if (environment.has(id)) Object.assign(row, environment.get(id));
    if (category === 'grapple' && !lowThrow(id) && !['whip', 'clutch', 'leg_drag'].includes(id)) {
      row.throwFamily = choreography(id);
      row.throwTicks = throwTicks(id);
    }
    catalog.set(id, row);
  }
  for (const [id, action] of Object.entries(actions)) {
    // These mat performances implement existing league IDs, each counted once.
    if (action===groundStrikes[id] && catalog.get(id)?.category==='ground') continue;
    if (id==='leg_drag' && catalog.get(id)?.category==='grapple' &&
        action.name===moves[id].displayName && action.cost===moves[id].staminaCost &&
        action.damage===moves[id].damage) continue;
    if (catalog.has(id)) fail('Ambiguous mat/league ID ' + id);
    catalog.set(id, { id, name: action.name, category: 'mat', registry: 'mat',
      binding: 'mat:' + id, contact: action.contact, end: action.end });
  }
  return catalog;
}

export function packSample(row) {
  const sample = row.clip ?? row;
  const { frames, ticks } = sample;
  const invalid = () => fail('Invalid paired sample ' + row.id);
  if (row.error || !sourceTypes.includes(row.context) || !Array.isArray(frames) ||
      frames.length < 2 || frames.length > 1024) invalid();
  if (row.clip && (sample.id !== row.id || ![0, 1].includes(sample.slot) ||
      !Array.isArray(sample.ids) || sample.ids.length !== 2 || !Number.isInteger(sample.seed) ||
      !Array.isArray(ticks) || ticks[0] !== sample.start || ticks.at(-1) !== sample.start + sample.length - 1)) invalid();
  if (ticks !== undefined && (!Array.isArray(ticks) || ticks.length !== frames.length ||
      ticks.some((t,i) => !Number.isSafeInteger(t) || t < 0 || (i && t <= ticks[i-1])))) invalid();

  // Roster clips have already been reordered to initiator first by move-atlas.mjs.
  const bytes = Buffer.alloc(frames.length * 2 * 15 * 3 * 2);
  let at = 0;
  for (const frame of frames) {
    if (!Array.isArray(frame) || frame.length !== 2) invalid();
    for (const body of frame) {
      if (!Array.isArray(body) || body.length !== 15) invalid();
      for (const position of body) {
        if (!Array.isArray(position) || position.length !== 3) invalid();
        for (const mm of position) {
          if (!Number.isInteger(mm) || mm < -32768 || mm > 32767) invalid();
          at = bytes.writeInt16LE(mm, at);
        }
      }
    }
  }
  return { key: digest(bytes), data: bytes.toString('base64'), size: frames.length };
}

export function assemble(catalog, archive, csv, review) {
  const [header, ...entries] = parseCSV(csv);
  const quality = new Map(entries.map(r => [r[0], Object.fromEntries(header.map((k,i) => [k,r[i]]))]));
  if (quality.size !== catalog.size || quality.size !== entries.length || archive.length !== catalog.size)
    fail('Registry, roster and quality sizes differ');
  const related = new Map();
  for (const item of review.items) {
    for (const id of new Set([...item.exactNameReferences, ...item.relatedFamilyReferences])) {
      if (!catalog.has(id)) fail('Orphan research anchor ' + id);
      if (!related.has(id)) related.set(id, []);
      related.get(id).push([item.id, item.title, item.exactNameReferences.includes(id) ? 'name' : 'family']);
    }
  }
  const rows = [], tracks = {}, groups = new Map(), seen = new Set();
  for (const row of archive) {
    const id = row.id, current = catalog.get(id), q = quality.get(id);
    if (seen.has(id) || !current || !q || q.Move !== current.name || q.Category !== current.category ||
        row.name !== current.name || row.category !== current.category) fail('Registry identity drift ' + id);
    seen.add(id);
    const sample = row.clip ?? row;
    const { key, data, size } = packSample(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
    tracks[key] = data;
    rows.push({
      ...current, source: row.clip ? 'CPU sample' : row.context, sampledAction: row.clip ? row.id : row.action,
      key, size, ticks: sample.ticks, mode: sample.mode,
      seed: row.clip?.seed, slot: row.clip?.slot,
      pair: row.clip ? [sample.ids[sample.slot], sample.ids[1 - sample.slot]] : ['chad','dale'],
      fixtureEvents: row.clip ? undefined : row.impact?.map(({ t, kind, outcome }) => ({ t, kind, outcome })),
      status: q.Status, input: q.Input, next: q.Next, signoff: q.Signoff,
      references: related.get(id) ?? []
    });
  }
  for (const row of rows) row.shared = groups.get(row.key).filter(id => id !== row.id);
  const shared = [...groups.values()].filter(g => g.length > 1);
  const summary = {
    entries: rows.length, samples: rows.reduce((n,r) => n + r.size, 0), sequences: groups.size,
    sharedGroups: shared.length, sharedEntries: shared.flat().length,
    routeUnclear: rows.filter(r => r.status === 'Route unclear').length,
    environment: Object.fromEntries(Object.entries(Object.groupBy(rows.filter(r=>r.route), r=>r.route)).map(([k,v]) => [k,v.length])),
    sources: Object.fromEntries(Object.entries(Object.groupBy(rows,r => r.source)).map(([k,v]) => [k,v.length]))
  };
  return { summary, rows, tracks };
}

export function motionCSV(rows) {
  const fields = ['id','name','category','registry','binding','throwFamily','throwTicks','contact','end',
    'route','selector','heldVenues','status','input','signoff','source','sampledAction','mode','seed','slot','pair','size','ticks','key','shared','references','next'];
  const quote = value => '"' + String(value ?? '').replaceAll('"','""') + '"';
  return [fields.join(','), ...rows.map(r => fields.map(k => {
    if (k === 'references') return quote(r.references.map(([id,,type]) => type + '/' + id).join('|'));
    return quote(Array.isArray(r[k]) ? r[k].join('|') : r[k]);
  }).join(','))].join('\n') + '\n';
}

export async function buildMotionReview(check) {
  const json = async path => JSON.parse(await read(path));
  const html = await read('../../evidence/FRWF2-Roster-Atlas.html');
  const csv = await read('../../evidence/move-quality.csv');
  const review = await json('semantic-review.json');
  const blob = createHash('sha1').update('blob ' + Buffer.byteLength(csv) + '\0').update(csv).digest('hex');
  const spec = await json('spec.json');
  const config = await json('semantic-review-rules.json');
  await verifyReviewSources(config.reviewGroups ?? []);
  const rebuilt = reconcile(spec, csv, config, review.source);
  if (blob !== review.source.qualityRegisterBlob || !/^[0-9a-f]{40}$/.test(review.source.revision) ||
      JSON.stringify(rebuilt) !== JSON.stringify(review) || reconciliationCSV(rebuilt) !== await read('semantic-review.csv'))
    fail('Evidence drift. Refresh the semantic ledger from a verified quality revision first.');
  const { added, removed, changed, nameDrift } = rebuilt.comparison;
  if ([added, removed, changed, nameDrift].some(xs => xs.length)) fail('Review atlas identity drift before publication');
  const data = assemble(currentCatalog(), readArchive(html), csv, review);
  const meta = { schema: 1, scope: 'research-only', rules: currentRules, source: review.source,
    archiveSha256: digest(html), ...data.summary };
  const save = async (name, content) => {
    if (check) {
      if (await read(name) !== content) fail('Motion review drift ' + name);
    } else await writeFile(new URL(name, directory), content);
  };
  const js = value => JSON.stringify(value).replaceAll('<', '\\u003c');
  const audits = routeAudit(data.rows);
  await save('route-audit.csv', auditCSV(data.rows, audits));
  for (const row of data.rows) row.audit = audits.get(row.id);
  await save('motion-index.csv', motionCSV(data.rows));
  await save('motion-data.js', '// Generated by tools/combat-motion-review.mjs\nconst motionReview = ' +
    js(meta) + ';\nconst catalogRows = [\n' + data.rows.map(js).join(',\n') +
    '\n];\nconst samples = {\n' + Object.entries(data.tracks).map(([k,v]) => js(k) + ':' + js(v)).join(',\n') + '\n};\n');
  console.log(JSON.stringify(meta));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--check','--write'].includes(args[0])) fail('Use --check or --write');
  await buildMotionReview(args[0] === '--check');
}
