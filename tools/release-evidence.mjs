// Read-only verification of Vite's browser entry points and the exact asset bytes they name.
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {lstat,readdir,readFile} from "node:fs/promises";
import {extname,join,relative,sep} from "node:path";
import {extendStaticCacheHeaders} from "./static-cache-policy.mjs";
import {readReleaseMetadata} from "./release-response.mjs";

export const entryPages = Object.freeze({"/":"index.html","/exhibition.html":"exhibition.html"});
const assetPath = /^\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8,}\.(js|css)$/;
const maxAssetBytes = 16 * 1024 * 1024;
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

// Bound the memory used to verify large public media and reject oversized
// entry modules during the read, without changing the receipt identity.
async function fingerprintFile(file,{min=0,max=Infinity,message="Unexpected file size"}={}) {
  const hash=createHash("sha256");
  let bytes=0;
  for await(const chunk of createReadStream(file,{highWaterMark:256*1024})) {
    bytes+=chunk.byteLength;
    if(bytes>max)throw Error(message);
    hash.update(chunk);
  }
  if(bytes<min)throw Error(message);
  return {bytes,sha256:hash.digest("hex")};
}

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
      assets.set(path,await fingerprintFile(join(dist,path.slice(1)),{
        min:1,max:maxAssetBytes,message:"Unexpected build size for "+path
      }));
    }
  }
  return {pages,assets};
}

const types = {
  ".html":["text/html"], ".js":["text/javascript","application/javascript","text/ecmascript","application/ecmascript"],
  ".css":["text/css"], ".json":["application/json"], ".webmanifest":["application/manifest+json"],
  ".glb":["model/gltf-binary","application/octet-stream"],
  ".png":["image/png"], ".jpg":["image/jpeg"], ".webp":["image/webp"], ".avif":["image/avif"],
  ".mp3":["audio/mpeg"], ".mp4":["video/mp4"]
};

async function pathsIn(root) {
  const files=await readdir(root,{recursive:true,withFileTypes:true});
  const paths=[];
  for(const file of files){
    const path="/"+relative(root,join(file.parentPath,file.name)).split(sep).join("/");
    if(file.isSymbolicLink())throw Error("Unexpected symbolic link in deployment inventory: "+path);
    if(file.isDirectory()||file.name===".DS_Store")continue;
    if(!file.isFile())throw Error("Unsupported deployment file "+path);
    paths.push(path);
  }
  return paths.sort();
}

// Keep the entry receipt stable for the qualification tools. The deploy
// wrapper additionally proves Vite copied public/ and pins every served file.
export async function readDeploymentAssets(dist,source) {
  const manifest=await readReleaseAssets(dist);
  const files=new Map();
  for(const path of await pathsIn(dist)){
    if(path==="/_headers")continue; // Workers consumes this as configuration.
    if(!Object.hasOwn(types,extname(path)))throw Error("Unsupported deployment file "+path);
    const page=path==="/index.html"?"/":path;
    const actual=await fingerprintFile(join(dist,path),{min:1,message:"Empty build file "+path});
    const entry=manifest.assets.get(page);
    if(entry&&(entry.bytes!==actual.bytes||entry.sha256!==actual.sha256))
      throw Error("Entry asset changed during deployment inventory: "+page);
    files.set(page,actual);
  }
  for(const path of await pathsIn(source)){
    if(path==="/_headers")continue;
    const original=await fingerprintFile(join(source,path));
    const built=files.get(path);
    if(original.bytes!==built?.bytes||original.sha256!==built?.sha256)
      throw Error("Missing or altered public file "+path);
  }
  await verifyStaticHeaders(dist,source,files);
  return {...manifest,files};
}

// Workers consumes _headers as configuration; the PWA build may append only
// the deterministic immutable rules proved by the exact delivered asset bytes.
async function readStaticHeaders(root) {
  const file=join(root,"_headers");
  try {
    if(!(await lstat(file)).isFile())throw Error("Invalid _headers configuration file");
    return await readFile(file);
  } catch(error) {
    if(error.code==="ENOENT")return null;
    throw error;
  }
}
async function verifyStaticHeaders(dist,source,files) {
  const authored=await readStaticHeaders(source),built=await readStaticHeaders(dist);
  const text=authored?.toString("utf8")??"";
  const assets=[...files].map(([path,data])=>({
    url:path.split("/").map(encodeURIComponent).join("/"),bytes:data.bytes,
    integrity:"sha256-"+Buffer.from(data.sha256,"hex").toString("base64")
  }));
  const policy=extendStaticCacheHeaders(text,assets);
  if(authored===null&&policy.added.length===0&&built===null)return;
  const unchanged=authored!==null&&built?.equals(authored)&&policy.added.length===0&&policy.headers.trimEnd()===text.trimEnd();
  const expected=(authored!==null||policy.added.length>0)&&built?.equals(Buffer.from(policy.headers));
  if(!unchanged&&!expected)throw Error("Missing or altered generated _headers policy");
}

async function hashBody(response, expected, path) {
  const mime=(response.headers.get("content-type")??"").split(";")[0].trim().toLowerCase();
  if(!types[extname(path)]?.includes(mime)){
    void response.body?.cancel().catch(()=>{});
    throw Error("Unexpected content type for "+path+" ("+mime+")");
  }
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
    // A tee sibling can keep cancellation pending; release our reader promptly.
    void reader.cancel().catch(()=>{});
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
      void response.body?.cancel().catch(()=>{});
      if (!location || new URL(location,url).href!==canonical.href)
        throw Error("Unexpected exhibition redirect");
      url=canonical;
      response=await fetchImpl(url,options);
    }
    if (response.status!==200) {
      void response.body?.cancel().catch(()=>{});
      if (response.status===403 && response.headers.get("cf-mitigated")==="challenge")
        throw new CloudflareChallenge(path+" HTTP 403 (Cloudflare challenge)");
      throw Error(path+" HTTP "+response.status);
    }
    if (response.url && response.url!==url.href) {
      void response.body?.cancel().catch(()=>{});
      throw Error("Unexpected release URL for "+path);
    }
    return response;
  }
  const readMetadata = async () => readReleaseMetadata(await get("/api/release"));
  const isExpected = (release) =>
    release?.workerVersion===workerVersion && release.version===version && release.rules===rules;
  const initial = await readMetadata();
  if (!isExpected(initial))
    throw Error("Worker, package or rules version is not the requested release");
  for (const [page,expected] of Object.entries(manifest.pages)) {
    const response=await get(page);
    const html=Buffer.from(await response.arrayBuffer());
    const actual = entryAssets(html.toString("utf8"),page);
    if (JSON.stringify(actual)!==JSON.stringify(expected))
      throw Error("Entry assets do not match the built release for "+page);
    if(manifest.files && (!/^text\/html\b/i.test(response.headers.get("content-type")??"") ||
       sha256(html)!==manifest.files.get(page)?.sha256))throw Error("HTML mismatch for "+page);
  }
  // Limit simultaneous downloads and let outstanding readers finish before
  // changing origins or retrying. Entry assets are checked only once.
  const queue=[...manifest.assets];
  for(const [path,expected] of manifest.files??[]){
    if(Object.hasOwn(manifest.pages,path)||manifest.assets.has(path))continue;
    queue.push([path,expected]);
  }
  let index=0,failure;
  async function drain(){
    while(!failure && index<queue.length){
      const [path,expected]=queue[index++];
      const url=path.endsWith(".html")?path.slice(0,-5):path;
      try { await hashBody(await get(url),expected,path); }
      catch(error){failure??=error;}
    }
  }
  await Promise.all(Array.from({length:4},drain));
  if(failure)throw failure;
  // Static assets outlive their Worker deployment. Recheck the authoritative
  // version after the last byte so a rollout/rollback during the probe cannot
  // qualify based on old, still-cached asset URLs and one stale metadata read.
  const final = await readMetadata();
  if (!isExpected(final) || final.builtAt!==initial.builtAt)
    throw Error("Release metadata changed during asset verification");
  const entries = Object.keys(manifest.pages);
  // The browser entry digest is part of the existing release contract.
  const inventory = entries.slice().sort().map(page=>[page,manifest.pages[page]]);
  const assets = [...manifest.assets].map(([path,data])=>({path,...data})).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  const entryAssetDigest = sha256(JSON.stringify({inventory,assets}));
  const receipt={workerVersion,version,rules,entries,assets,origin,builtAt:final.builtAt??null,entryAssetDigest};
  if(manifest.files){
    receipt.staticFiles=manifest.files.size;
    receipt.staticBytes=[...manifest.files.values()].reduce((sum,f)=>sum+f.bytes,0);
    receipt.staticDigest=sha256(JSON.stringify([...manifest.files].sort(([a],[b])=>a<b?-1:a>b?1:0)));
  }
  return receipt;
}
