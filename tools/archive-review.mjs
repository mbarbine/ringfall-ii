// tools/archive-review.mjs
// Keep reviews usable from file:// and recover the exact single-page editions without executing them.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const archive = resolve(import.meta.dirname, '../docs/evidence/reviews')
const sums = join(archive, 'SHA256SUMS')
const namePattern = /^FRWF2-[a-zA-Z0-9-]+\.html$/
const hash = value => createHash('sha256').update(value).digest('hex')
const read = path => readFileSync(path, 'utf8')
const frameLimit = 12 * 1024 * 1024
const [action = '--check', ...args] = process.argv.slice(2)
assert((action === '--check' && !args.length) || (action === '--export' && args.length === 1) ||
  (action === '--add' && args.length), 'Use --check, --export DIRECTORY or --add FILE.html ...')

function scriptName(name, n) {
  return 'frames/' + name.slice(0, -5) + '-' + n + '.js'
}

// Only lift long base64 string literals from a single inline JavaScript data set.
// Keep the original quoting and insertion order so round trips never reserialize a review.
function pack(name, html) {
  const files = new Map()
  if (Buffer.byteLength(html) > 15 * 1024 * 1024) {
    const start = html.indexOf('<script>')
    assert(start >= 0 && start === html.lastIndexOf('<script') && !html.includes('frwfFrames'),
      'Expected one inline script without external dependencies')
    const chunks = []
    let size = frameLimit
    const script = html.slice(start).replace(/(?<=[[:,])"(?:data:image\/[a-z0-9]+;base64,)?[A-Za-z0-9+/=]{1000,}"(?=[,}\]])/g, literal => {
      assert(literal.length <= frameLimit, 'Reduce the size of the individual frame')
      if (size + literal.length > frameLimit) {
        chunks.push([])
        size = 0
      }
      size += literal.length
      const index = chunks.at(-1).push(literal) - 1
      return 'frwfFrames' + chunks.length + '[' + index + ']'
    })
    assert(chunks.length && Buffer.byteLength(script) < frameLimit, 'Review needs a different frame format')
    const tags = chunks.map((chunk, i) => {
      const path = scriptName(name, i + 1)
      files.set(path, 'const frwfFrames' + (i + 1) + ' = [\n' + chunk.join(',\n') + '\n]\n')
      return '<script src="' + path + '"></script>\n'
    }).join('')
    // The original policy permits inline scripts only. The checkout also needs local frame files.
    html = html.slice(0, start).replace(`script-src 'unsafe-inline'"`, `script-src 'unsafe-inline' 'self'"`) + tags + script
  }
  files.set(name, html)
  return files
}

function unpack(name) {
  const chunks = []
  const html = read(join(archive, name)).replace(/<script src="(frames\/[^"]+\.js)"><\/script>\n/g, (_, path) => {
    const n = chunks.length + 1
    assert.equal(path, scriptName(name, n))
    const source = read(join(archive, path))
    const prefix = 'const frwfFrames' + n + ' = '
    assert(source.startsWith(prefix) && source.endsWith(']\n'), path)
    chunks.push(JSON.parse(source.slice(prefix.length)))
    return ''
  })
  if (!chunks.length) return html
  return html.replace(`script-src 'unsafe-inline' 'self'"`, `script-src 'unsafe-inline'"`).replace(/frwfFrames(\d+)\[(\d+)\]/g, (_, n, i) => JSON.stringify(chunks[n - 1][i]))
}

const entries = new Map()
if (existsSync(sums)) {
  for (const line of read(sums).trimEnd().split('\n')) {
    const [digest, name] = line.split('  ')
    assert(namePattern.test(name) && /^[0-9a-f]{64}$/.test(digest) && !entries.has(name), 'Invalid checksum entry')
    entries.set(name, digest)
  }
}
if (action === '--add') {
  mkdirSync(join(archive, 'frames'), { recursive: true })
  for (const source of args) {
    const name = basename(source)
    assert(namePattern.test(name) && !entries.has(name), 'Use a new FRWF2-*.html filename')
    const bytes = readFileSync(source)
    const html = bytes.toString('utf8')
    assert.equal(hash(bytes), hash(html), 'Expected UTF-8')
    assert(!/libfile_|chatgpt\.com\/library|file:\/\/|\/mnt\/data\/|\/Users\/|\/workspace\//i.test(html),
      'Remove private links and local paths before archiving')
    for (const [file, body] of pack(name, html)) writeFileSync(join(archive, file), body, { flag: 'wx' })
    assert.equal(hash(unpack(name)), hash(bytes), name)
    entries.set(name, hash(bytes))
    writeFileSync(sums, [...entries.keys()].sort().map(key => entries.get(key) + '  ' + key + '\n').join(''))
  }
}

assert(entries.size, 'Empty review archive')
assert.deepEqual(readdirSync(archive).filter(name => name.endsWith('.html')).sort(), [...entries.keys()].sort())
const companions = []
for (const [name, digest] of entries) {
  const html = unpack(name)
  assert.equal(hash(html), digest, name)
  for (const [path, body] of pack(name, html)) {
    assert.equal(hash(readFileSync(join(archive, path))), hash(body), path)
    if (path !== name) companions.push(path)
  }
}
assert.deepEqual(readdirSync(join(archive, 'frames')).map(p => 'frames/' + p).sort(), companions.sort())
if (action === '--export') {
  mkdirSync(args[0], { recursive: true })
  for (const name of entries.keys()) writeFileSync(join(args[0], name), unpack(name), { flag: 'wx' })
}
console.log('Verified ' + entries.size + ' reviews and ' + companions.length + ' frame files.')
