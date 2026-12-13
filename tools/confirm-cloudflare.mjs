// tools/confirm-cloudflare.mjs
import {readFile} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";
import {currentRules} from "../src/league.js";
import pkg from "../package.json" with {type:"json"};

const log=await readFile(process.argv[2],"utf8");
const id=log.replace(/\x1b\[[\d;]*m/g,"").match(/(?:Current )?Version ID:\s*([0-9a-f-]{36})/i)?.[1];
if(!id)throw Error("Wrangler returned successfully but its Worker version ID could not be read. Check Cloudflare deployments.");
const site="https://frwf2.ja1.io";
const entries=await Promise.all(["index.html","exhibition.html"].map(async file=>{
  const html=await readFile("dist/"+file,"utf8");
  const bundle=html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  if(!bundle)throw Error("Missing built entry for "+file);
  return [file==="index.html"?"/":"/"+file,bundle];
}));
async function get(path) {
  const response=await fetch(site+path,{cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error(path+" HTTP "+response.status);
  return response;
}
let reason;
for(let i=0;i<24;i++) {
  try {
    const release=await (await get("/api/release")).json();
    if(release.workerVersion!==id || release.version!==pkg.version || release.rules!==currentRules)
      throw Error("Waiting for Worker "+id+" (currently "+release.workerVersion+")");
    for(const [path,bundle] of entries) {
      if(!(await (await get(path)).text()).includes(bundle))throw Error("Waiting for "+path);
      const file=await get(bundle);
      await file.body?.cancel();
      if(!/javascript/.test(file.headers.get("content-type")??""))throw Error("Missing "+bundle);
    }
    console.log("Verified "+site+" · "+pkg.version+" · rules "+currentRules+" · Worker "+id);
    process.exit(0);
  } catch(error) {
    reason=error.message;
    if(i<23)await delay(5000);
  }
}
throw Error("Upload finished but rollout could not be verified. "+reason);
