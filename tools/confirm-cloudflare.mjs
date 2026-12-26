// tools/confirm-cloudflare.mjs
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
import {currentRules} from "../src/league.js";
import pkg from "../package.json" with {type:"json"};
import {verifyDeployment,readDeploymentAssets} from "./release-evidence.mjs";

import {verifyFastRollout,readFastEntryAssets} from "./fast-rollout.mjs";
export {fastOrigin,verifyFastRollout} from "./fast-rollout.mjs";

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const log = await readFile(process.argv[2],"utf8");
  const id = log.replace(/\x1b\[[\d;]*m/g,"").match(/(?:Current )?Version ID:\s*([0-9a-f-]{36})/i)?.[1];
  if (!id) throw Error("Wrangler returned successfully but its Worker version ID could not be read. Check Cloudflare deployments.");
  const mode = process.argv[3];
  let reason;
  if (mode==="fast") {
    // One origin only, and the locked local build pins entry documents and JS.
    const manifest = await readFastEntryAssets("dist");
    for (let i=0;i<24;i++) {
      try {
        const receipt = await verifyFastRollout({workerVersion:id,version:pkg.version,rules:currentRules,manifest});
        console.log("Verified "+receipt.origin+" · "+pkg.version+" · rules "+currentRules+" · Worker "+id);
        console.log("Verified "+receipt.modules.length+" entry modules and both entry documents against the built SHA256 digests.");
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
