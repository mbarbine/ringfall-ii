// tools/fast-rollout.mjs
import {entryAssets,entryPages} from "./release-evidence.mjs";

// Fast confirmation never touches the custom domain: bot management can
// challenge the verifier there, while the workers.dev origin serves the same
// production Worker without the challenge in the way.
export const fastOrigin = "https://plathorm-frwf-2.phear.workers.dev";
const jsTypes = ["text/javascript","application/javascript","text/ecmascript","application/ecmascript"];

// Minimal fast receipt: the live release metadata must name the requested
// Worker, package and rules, and every module the entry pages name must be
// reachable with a JavaScript content type. Require HTML entry responses and
// recheck the release identity after the last module. Byte-exact verification of the
// full static build remains the full receipt's job (verifyDeployment).
export async function verifyFastRollout({origin=fastOrigin,workerVersion,version,rules,fetchImpl=fetch}={}) {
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
    if (!/(?:^|,)\s*no-store\b/i.test(response.headers.get("cache-control")??"")){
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
    const html=await response.text();
    for (const path of entryAssets(html,page))
      if (path.endsWith(".js")) modules.add(path);
  }
  for (const path of [...modules].sort()) {
    const response = await get(path);
    const mime = (response.headers.get("content-type")??"").split(";")[0].trim().toLowerCase();
    await response.body?.cancel();
    if (!jsTypes.includes(mime))
      throw Error("Unexpected content type for "+path+" ("+mime+")");
  }
  // Bracket the same-origin entry checks with a second uncached version read.
  // This detects observed rollovers, not asset byte identity or an A/B/A swap.
  const final=await readMetadata();
  if(!isExpected(final)||final.builtAt!==release.builtAt)
    throw Error("Release metadata changed during fast entry verification");
  return {workerVersion,version,rules,origin:base,builtAt:final.builtAt??null,
    entries:Object.keys(entryPages),modules:[...modules].sort()};
}
