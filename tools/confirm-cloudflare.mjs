// tools/confirm-cloudflare.mjs
import {readFile} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";
import {currentRules} from "../src/league.js";
import pkg from "../package.json" with {type:"json"};
import {verifyDeployment,readDeploymentAssets} from "./release-evidence.mjs";

const log=await readFile(process.argv[2],"utf8");
const id=log.replace(/\x1b\[[\d;]*m/g,"").match(/(?:Current )?Version ID:\s*([0-9a-f-]{36})/i)?.[1];
if(!id)throw Error("Wrangler returned successfully but its Worker version ID could not be read. Check Cloudflare deployments.");
const site="https://frwf2.ja1.io";
const manifest=await readDeploymentAssets("dist","public");
let reason;
for(let i=0;i<24;i++) {
  try {
    const receipt=await verifyDeployment({site,workerVersion:id,version:pkg.version,rules:currentRules,manifest},process.argv[3]);
    if (receipt.customDomainStatus==="unverified")
      console.warn("WARNING: "+site+" unverified: "+receipt.customDomainError+"; verified Worker via workers.dev only.");
    console.log("Verified "+receipt.origin+" · "+pkg.version+" · rules "+currentRules+" · Worker "+id);
    console.log("Verified "+receipt.staticFiles+" static files ("+receipt.staticBytes+" bytes), including character models and portraits.");
    console.log(JSON.stringify(receipt));
    process.exit(0);
  } catch(error) {
    reason=error.message;
    if(i<23)await delay(5000);
  }
}
throw Error("Upload finished but rollout could not be verified. "+reason);
