// Read-only verification of Vite's browser entry points and the exact asset bytes they name.
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

export const entryPages = Object.freeze({"/":"index.html","/exhibition.html":"exhibition.html"});
const assetPath = /^\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8,}\.(js|css)$/;
const maxAssetBytes = 16 * 1024 * 1024;
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function entryAssets(html, page) {
  const paths = new Set();
  let hasEntry = false;
  for (const match of html.replace(/<!--[\s\S]*?-->/g,"").matchAll(/<(script|link)\b([^>]*)>/gi)) {
    const attrs = Object.fromEntries([...match[2].matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)]
      .map((a)=>[a[1].toLowerCase(),a[2]]));
    const script = match[1].toLowerCase()==="script" && attrs.type==="module" && attrs.src;
    const link = match[1].toLowerCase()==="link" && /^(?:modulepreload|stylesheet)$/.test(attrs.rel??"") && attrs.href;
    const path = script || link;
    if (!path || !path.startsWith("/assets/")) continue;
    if (!assetPath.test(path)) throw Error("Unversioned or unexpected Vite asset in "+page+": "+path);
    paths.add(path);
    hasEntry ||= Boolean(script && path.endsWith(".js"));
  }
  if (!hasEntry) throw Error("Missing compiled game entry in "+page);
  if (paths.size>64) throw Error("Too many entry assets in "+page);
  return [...paths].sort();
}

export async function readReleaseAssets(dist) {
  const pages = {};
  const assets = new Map();
  for (const [page,file] of Object.entries(entryPages)) {
    pages[page] = entryAssets(await readFile(join(dist,file),"utf8"),page);
    for (const path of pages[page]) {
      if (assets.has(path)) continue;
      const bytes = await readFile(join(dist,path.slice(1)));
      if (bytes.length<1 || bytes.length>maxAssetBytes) throw Error("Unexpected build size for "+path);
      assets.set(path,{bytes:bytes.length,sha256:sha256(bytes)});
    }
  }
  return {pages,assets};
}

async function hashBody(response, expected, path) {
  const reader = response.body?.getReader();
  if (!reader) throw Error("Missing body for "+path);
  const hash = createHash("sha256");
  let size = 0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size>expected.bytes) throw Error("Asset size mismatch for "+path);
      hash.update(value);
    }
  } finally {
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
  if (size!==expected.bytes || hash.digest("hex")!==expected.sha256)
    throw Error("Asset digest mismatch for "+path);
}

class CloudflareChallenge extends Error {}

export async function verifyDeployment(options, checks) {
  try {
    return await qualifyRollout(options);
  } catch (error) {
    if (checks !== "fast" || options.site !== "https://frwf2.ja1.io" ||
        !(error instanceof CloudflareChallenge)) throw error;
    // Restart the entire receipt on the same production Worker. Never mix origins.
    const receipt = await qualifyRollout({...options, site:"https://plathorm-frwf-2.phear.workers.dev"});
    return {...receipt, customDomainStatus:"unverified", customDomainError:error.message};
  }
}

export async function qualifyRollout({site,workerVersion,version,rules,manifest,fetchImpl=fetch}) {
  const origin = new URL(site).origin;
  async function get(path) {
    let url = new URL(path,origin);
    if (url.origin!==origin) throw Error("Unexpected release origin");
    const options={cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(8000)};
    let response = await fetchImpl(url,options);
    // Workers Static Assets can canonicalize exhibition.html to /exhibition.
    if (path==="/exhibition.html" && [301,302,307,308].includes(response.status)) {
      const location=response.headers.get("location");
      const canonical=new URL("/exhibition",origin);
      await response.body?.cancel();
      if (!location || new URL(location,url).href!==canonical.href)
        throw Error("Unexpected exhibition redirect");
      url=canonical;
      response=await fetchImpl(url,options);
    }
    if (response.status!==200) {
      await response.body?.cancel();
      if (response.status===403 && response.headers.get("cf-mitigated")==="challenge")
        throw new CloudflareChallenge(path+" HTTP 403 (Cloudflare challenge)");
      throw Error(path+" HTTP "+response.status);
    }
    if (response.url && response.url!==url.href) throw Error("Unexpected release URL for "+path);
    return response;
  }
  async function readMetadata() {
    const response = await get("/api/release");
    if (!/(?:^|,)\s*no-store\b/i.test(response.headers.get("cache-control")??""))
      throw Error("Release metadata is not marked no-store");
    return response.json();
  }
  const isExpected = (release) =>
    release?.workerVersion===workerVersion && release.version===version && release.rules===rules;
  const initial = await readMetadata();
  if (!isExpected(initial))
    throw Error("Worker, package or rules version is not the requested release");
  for (const [page,expected] of Object.entries(manifest.pages)) {
    const actual = entryAssets(await (await get(page)).text(),page);
    if (JSON.stringify(actual)!==JSON.stringify(expected))
      throw Error("Entry assets do not match the built release for "+page);
  }
  const verified = [];
  for (const [path,expected] of manifest.assets) {
    const response = await get(path);
    const mime=response.headers.get("content-type")??"";
    if (!(path.endsWith(".css") ? /^text\/css\b/i : /^(?:text|application)\/(?:javascript|ecmascript)\b/i).test(mime)) {
      await response.body?.cancel();
      throw Error("Unexpected content type for "+path);
    }
    await hashBody(response,expected,path);
    verified.push({path,...expected});
  }
  // Static assets outlive their Worker deployment. Recheck the authoritative
  // version after the last byte so a rollout/rollback during the probe cannot
  // qualify based on old, still-cached asset URLs and one stale metadata read.
  const final = await readMetadata();
  if (!isExpected(final) || final.builtAt!==initial.builtAt)
    throw Error("Release metadata changed during asset verification");
  const entries = Object.keys(manifest.pages);
  // Only the entry manifest and verified bodies are covered. Lazy imports,
  // raw art, runtime behavior and regional consistency are separate checks.
  const inventory = entries.slice().sort().map(page=>[page,manifest.pages[page]]);
  const assets = verified.slice().sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  const entryAssetDigest = sha256(JSON.stringify({inventory,assets}));
  return {workerVersion,version,rules,entries,assets,origin,builtAt:final.builtAt??null,entryAssetDigest};
}
