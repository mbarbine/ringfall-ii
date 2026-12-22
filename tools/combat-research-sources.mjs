// tools/combat-research-sources.mjs
// Source scope is independent of registry overlap, capture rights and playability.
const nonempty = x => typeof x === 'string' && x.trim().length > 0;
const scopes = new Set(['sport', 'context', 'community', 'adjacent', 'fictional']);
const types = new Set(['name', 'abbreviation', 'transliteration', 'translation', 'family', 'usage', 'equipment']);

function validLink(link) {
  if (!nonempty(link) || !link.startsWith('https://')) return false;
  const url = new URL(link);
  return !url.username && !url.password && !/\s/.test(link);
}

export function validateSources(spec, data) {
  if (data.schema !== 1 || data.scope !== 'research-only' || !/^\d{4}-\d{2}-\d{2}$/.test(data.reviewed))
    throw Error('Invalid provenance header');
  const styles = new Set(spec.styles.map(s => s.id));
  const moves = new Map(spec.moves.map(m => [m.id, m]));
  const sources = new Set();
  for (const s of data.styles) {
    if (!styles.has(s.id) || sources.has(s.id) || !scopes.has(s.scope) ||
        !nonempty(s.publisher) || !nonempty(s.note) ||
        (s.scope === 'fictional' ? s.url !== null : !validLink(s.url)))
      throw Error('Invalid style source ' + s.id);
    sources.add(s.id);
  }
  if (sources.size !== styles.size) throw Error('Incomplete style sources');
  for (const s of data.sources) {
    if (!nonempty(s.id) || sources.has(s.id) || !nonempty(s.publisher) || !validLink(s.url))
      throw Error('Invalid supplemental source ' + s.id);
    sources.add(s.id);
  }
  const terms = new Set();
  for (const t of data.terms) {
    const move = moves.get(t.id);
    if (!move || terms.has(t.id) || !types.has(t.kind) || !nonempty(t.term) ||
        !nonempty(t.locator) || !sources.has(t.source) ||
        (styles.has(t.source) && t.source !== move.style) || t.source === 'game-design')
      throw Error('Invalid term reference ' + t.id);
    terms.add(t.id);
  }
  for (const r of data.indexChecks) {
    const mapped = data.terms.filter(t => moves.get(t.id).style === r.style);
    if (!styles.has(r.style) || !Number.isSafeInteger(r.unmappedCount) || r.unmappedCount < 0 ||
        !Number.isSafeInteger(r.referenceCount) || mapped.length + r.unmappedCount !== r.referenceCount ||
        new Set(mapped.map(t => t.term)).size !== mapped.length)
      throw Error('Reference count drift ' + r.style);
  }
  const queued = new Set();
  for (const s of data.backlog) {
    if (!validLink(s.url) || ![s.name, s.region, s.publisher, s.next].every(nonempty) || queued.has(s.name))
      throw Error('Invalid research backlog ' + s.name);
    queued.add(s.name);
  }
  return {styles: styles.size, terms: terms.size, backlog: queued.size};
}
