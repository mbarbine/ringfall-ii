// tools/static-cache-policy.mjs
const begin = '# BEGIN GENERATED FRWF2 IMMUTABLE MEDIA';
const end = '# END GENERATED FRWF2 IMMUTABLE MEDIA';
const eligible = /^\/(?:audio|portraits|venue\/completion(?:\/textures)?)\/[A-Za-z0-9_.-]+\.(?:glb|webp|avif|png|jpe?g|ktx2|mp3|ogg|wav|mp4|webm)$/;
const fingerprint = /(?:^|[.-])([a-f0-9]{12,64})\.[a-z0-9]+$/;
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Only extend the existing origin policy for bytes that prove their URL identity.
export function extendStaticCacheHeaders(source, assets) {
  const start = source.indexOf(begin), finish = source.indexOf(end);
  if ((start < 0) !== (finish < 0) || (start >= 0 &&
      (finish < start || source.indexOf(begin, start + begin.length) >= 0 || source.indexOf(end, finish + end.length) >= 0))) {
    throw Error('Invalid generated cache policy markers');
  }
  const base = (start < 0 ? source : source.slice(0, start) + source.slice(finish + end.length)).trimEnd();
  const patterns = [...new Set(base.split(/\r?\n/).filter(line => /^[^\s#]/.test(line)).map(line => line.trim()))];
  if (patterns.length > 100) throw Error('Static header rule limit exceeded');
  // Unknown matcher syntax is conservatively left to the authored policy.
  if (patterns.some(pattern => !pattern.startsWith('/') || /:|\s/.test(pattern) || (pattern.match(/\*/g)?.length ?? 0) > 1)) {
    return { headers: base + '\n', added: [], skipped: 'unsupported-existing-pattern' };
  }
  const matches = patterns.map(pattern => new RegExp('^' + pattern.split('*').map(escape).join('.*') + '$'));
  const candidates = assets.filter(asset => {
    if (!eligible.test(asset.url) || asset.url.length > 2000 || !Number.isSafeInteger(asset.bytes) || asset.bytes < 1 ||
        !/^sha256-[A-Za-z0-9+/]{43}=$/.test(asset.integrity)) return false;
    const pin = fingerprint.exec(asset.url.split('/').at(-1))?.[1];
    const sha = Buffer.from(asset.integrity.slice(7), 'base64').toString('hex');
    return pin && sha.startsWith(pin) && !matches.some(match => match.test(asset.url));
  }).sort((a, b) => b.bytes - a.bytes || (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
  const selected = [...new Map(candidates.map(asset => [asset.url, asset])).values()].slice(0, 100 - patterns.length);
  const added = selected.map(asset => asset.url).sort();
  const rules = added.map(url => url + '\n  Cache-Control: public, max-age=31536000, immutable').join('\n');
  return { headers: base + '\n' + (rules ? '\n' + begin + '\n' + rules + '\n' + end + '\n' : ''), added, skipped: null };
}
