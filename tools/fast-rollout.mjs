// tools/fast-rollout.mjs
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {entryAssets,entryPages,readReleaseAssets} from "./release-evidence.mjs";

// Fast confirmation never touches the custom domain: bot management can
// challenge the verifier there, while the workers.dev origin serves the same
// production Worker without the challenge in the way.
export const fastOrigin = "https://plathorm-frwf-2.phear.workers.dev";
const jsTypes = ["text/javascript","application/javascript","text/ecmascript","application/ecmascript"];

// Keep this bounded to entry modules. The deployment CLI supplies the local
// build inventory; callers without it get transport smoke checks only.
const maxModuleBytes = 16 * 1024 * 1024;
function hasNoStore(value) {
  // Cache-Control extensions may contain quoted commas. Reject malformed
  // quotes rather than interpreting a fragment as a separate directive.
  let quoted=false,escaped=false,part="",found=false;
  for(const char of value){
    if(escaped){escaped=false;part+=char;continue;}
    if(quoted && char==="\\"){escaped=true;part+=char;continue;}
    if(char==='"')quoted=!quoted;
    if(char===","&&!quoted){found||=part.trim().toLowerCase()==="no-store";part="";}
    else part+=char;
  }
  return !quoted&&!escaped&&(found||part.trim().toLowerCase()==="no-store");
}
const fingerprint=bytes=>({bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")});
export async function readFastEntryAssets(dist){
  const manifest=await readReleaseAssets(dist),documents=new Map();
  for(const [page,file] of Object.entries(entryPages)){
    const bytes=await readFile(join(dist,file));
    if(JSON.stringify(entryAssets(bytes.toString("utf8"),page))!==JSON.stringify(manifest.pages[page]))
      throw Error("Local entry changed while preparing fast verification: "+page);
    documents.set(page,fingerprint(bytes));
  }
  return {...manifest,documents};
}
function pinnedEntries(manifest) {
  if(manifest===undefined)return null;
  const pages=Object.keys(entryPages),modules=new Map();
  if(!manifest?.pages || !(manifest.assets instanceof Map) ||
     Object.keys(manifest.pages).length!==pages.length)throw Error("Invalid fast entry inventory");
  for(const page of pages){
    const paths=manifest.pages[page];
    if(!Array.isArray(paths)||!paths.some(path=>typeof path==="string"&&path.endsWith(".js")))
      throw Error("Invalid fast entry inventory");
    for(const path of paths){
      if(typeof path!=="string")throw Error("Invalid fast entry inventory");
      if(!path.endsWith(".js"))continue;
      const item=manifest.assets.get(path);
      if(!Number.isSafeInteger(item?.bytes)||item.bytes<1||item.bytes>maxModuleBytes||
         !/^[0-9a-f]{64}$/.test(item.sha256??""))throw Error("Invalid fast entry inventory for "+path);
      modules.set(path,{bytes:item.bytes,sha256:item.sha256});
    }
  }
  const documents=new Map();
  if(manifest.documents!==undefined){
    if(!(manifest.documents instanceof Map)||manifest.documents.size!==pages.length)
      throw Error("Invalid fast entry inventory");
    for(const page of pages){
      const item=manifest.documents.get(page);
      if(!Number.isSafeInteger(item?.bytes)||item.bytes<1||item.bytes>maxModuleBytes||
         !/^[0-9a-f]{64}$/.test(item.sha256??""))throw Error("Invalid fast entry inventory for "+page);
      documents.set(page,{bytes:item.bytes,sha256:item.sha256});
    }
  }
  return {pages:Object.fromEntries(pages.map(page=>[page,[...manifest.pages[page]].sort()])),modules,documents};
}
async function readBody(response,path,expected,document=false){
  const reader=response.body?.getReader();
  if(!reader)throw Error((document?"Empty document for ":"Empty module for ")+path);
  const hash=expected?createHash("sha256"):null;
  const chunks=document?[]:null;
  let bytes=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>(expected?.bytes??maxModuleBytes))throw Error("Asset size mismatch for "+path);
      hash?.update(value);
      chunks?.push(value);
    }
  }finally{
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
  if(bytes===0)throw Error((document?"Empty document for ":"Empty module for ")+path);
  if(expected&&(bytes!==expected.bytes||hash.digest("hex")!==expected.sha256))
    throw Error("Asset digest mismatch for "+path);
  if(chunks)return Buffer.concat(chunks,bytes).toString("utf8");
}
export async function verifyFastRollout({origin=fastOrigin,workerVersion,version,rules,manifest,fetchImpl=fetch}={}) {
  const pinned=pinnedEntries(manifest);
  const base = new URL(origin).origin;
  async function get(path) {
    let url = new URL(path,base);
    if (url.origin!==base) throw Error("Unexpected release origin");
    const options = {cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(8000)};
    let response = await fetchImpl(url,options);
    // Workers Static Assets can canonicalize exhibition.html to /exhibition.
    if (path==="/exhibition.html" && [301,302,307,308].includes(response.status)) {
      const location = response.headers.get("location");
      const canonical = new URL("/exhibition",base);
      await response.body?.cancel();
      if (!location || new URL(location,url).href!==canonical.href)
        throw Error("Unexpected exhibition redirect");
      url = canonical;
      response = await fetchImpl(url,options);
    }
    if (response.status!==200) {
      await response.body?.cancel();
      throw Error(path+" HTTP "+response.status);
    }
    if (response.url && response.url!==url.href) throw Error("Unexpected release URL for "+path);
    return response;
  }
  async function requireType(response,path,allowed){
    const mime=(response.headers.get("content-type")??"").split(";")[0].trim().toLowerCase();
    if(!allowed.includes(mime)){
      await response.body?.cancel();
      throw Error("Unexpected content type for "+path+" ("+mime+")");
    }
  }
  async function readMetadata(){
    const response=await get("/api/release");
    if (!hasNoStore(response.headers.get("cache-control")??"")){
      await response.body?.cancel();
      throw Error("Release metadata is not marked no-store");
    }
    await requireType(response,"/api/release",["application/json"]);
    return response.json();
  }
  const isExpected=release=>release?.workerVersion===workerVersion && release.version===version && release.rules===rules;
  const release=await readMetadata();
  if(!isExpected(release))throw Error("Worker, package or rules version is not the requested release");
  const modules = new Set();
  for (const page of Object.keys(entryPages)) {
    const response=await get(page);
    await requireType(response,page,["text/html"]);
    const html=await readBody(response,page,pinned?.documents.get(page),true);
    const paths=entryAssets(html,page);
    if(pinned && JSON.stringify(paths)!==JSON.stringify(pinned.pages[page]))
      throw Error("Entry assets do not match the built release for "+page);
    for (const path of paths)
      if (path.endsWith(".js")) modules.add(path);
  }
  for (const path of [...modules].sort()) {
    const response = await get(path);
    await requireType(response,path,jsTypes);
    await readBody(response,path,pinned?.modules.get(path));
  }
  // Bracket the same-origin entry checks with a second uncached version read.
  // This detects observed rollovers, not an A/B/A swap or unlisted assets.
  const final=await readMetadata();
  if(!isExpected(final)||final.builtAt!==release.builtAt)
    throw Error("Release metadata changed during fast entry verification");
  return {workerVersion,version,rules,origin:base,builtAt:final.builtAt??null,
    entries:Object.keys(entryPages),modules:[...modules].sort(),
    ...(pinned?{entryVerification:"sha256",moduleDigests:[...modules].sort().map(path=>({path,...pinned.modules.get(path)})),
      ...(pinned.documents.size?{documentDigests:[...pinned.documents].map(([path,digest])=>({path,...digest}))}:{})}:{})};
}
