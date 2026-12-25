// tools/confirm-cloudflare.mjs
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
import {currentRules} from "../src/league.js";
import pkg from "../package.json" with {type:"json"};
import {verifyDeployment,readDeploymentAssets,entryAssets,entryPages} from "./release-evidence.mjs";

// Fast confirmation never touches the custom domain: bot management can
// challenge the verifier there, while the workers.dev origin serves the same
// production Worker without the challenge in the way.
export const fastOrigin = "https://plathorm-frwf-2.phear.workers.dev";
const jsTypes = ["text/javascript","application/javascript","text/ecmascript","application/ecmascript"];

// Minimal fast receipt: the live release metadata must name the requested
// Worker, package and rules, and every module the entry pages name must be
// reachable with a JavaScript content type. Byte-exact verification of the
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
  const metadata = await get("/api/release");
  if (!/(?:^|,)\s*no-store\b/i.test(metadata.headers.get("cache-control")??""))
    throw Error("Release metadata is not marked no-store");
  const release = await metadata.json();
  if (release?.workerVersion!==workerVersion || release.version!==version || release.rules!==rules)
    throw Error("Worker, package or rules version is not the requested release");
  const modules = new Set();
  for (const page of Object.keys(entryPages)) {
    const html = await (await get(page)).text();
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
  return {workerVersion,version,rules,origin:base,builtAt:release.builtAt??null,
    entries:Object.keys(entryPages),modules:[...modules].sort()};
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const log = await readFile(process.argv[2],"utf8");
  const id = log.replace(/\x1b\[[\d;]*m/g,"").match(/(?:Current )?Version ID:\s*([0-9a-f-]{36})/i)?.[1];
  if (!id) throw Error("Wrangler returned successfully but its Worker version ID could not be read. Check Cloudflare deployments.");
  const mode = process.argv[3];
  let reason;
  if (mode==="fast") {
    // One origin only, so a rollout can never be qualified from mixed sources.
    for (let i=0;i<24;i++) {
      try {
        const receipt = await verifyFastRollout({workerVersion:id,version:pkg.version,rules:currentRules});
        console.log("Verified "+receipt.origin+" · "+pkg.version+" · rules "+currentRules+" · Worker "+id);
        console.log("Verified "+receipt.modules.length+" entry modules served with JavaScript content types.");
        console.log(JSON.stringify(receipt));
        process.exit(0);
      } catch (error) {
        reason = error.message;
        if (i<23) await delay(5000);
      }
    }
    throw Error("Upload finished but rollout could not be verified. "+reason);
  }
  const site = "https://frwf2.ja1.io";
  const manifest = await readDeploymentAssets("dist","public");
  for (let i=0;i<24;i++) {
    try {
      const receipt = await verifyDeployment({site,workerVersion:id,version:pkg.version,rules:currentRules,manifest},mode);
      if (receipt.customDomainStatus==="unverified")
        console.warn("WARNING: "+site+" unverified: "+receipt.customDomainError+"; verified Worker via workers.dev only.");
      console.log("Verified "+receipt.origin+" · "+pkg.version+" · rules "+currentRules+" · Worker "+id);
      console.log("Verified "+receipt.staticFiles+" static files ("+receipt.staticBytes+" bytes), including character models and portraits.");
      console.log(JSON.stringify(receipt));
      process.exit(0);
    } catch (error) {
      reason = error.message;
      if (i<23) await delay(5000);
    }
  }
  throw Error("Upload finished but rollout could not be verified. "+reason);
}
