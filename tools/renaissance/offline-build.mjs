// Shared byte inventory for local observers. No application code imports this module.
import {createHash} from "node:crypto";
import {readFile,realpath} from "node:fs/promises";
import {join,resolve,sep} from "node:path";

const digest=(bytes,format="hex")=>createHash("sha256").update(bytes).digest(format);
const integrity=bytes=>"sha256-"+digest(bytes,"base64");
const check=(ok,message)=>{if(!ok)throw Error(message);};

export async function offlineBuild(root){
 const dist=join(root,"dist");
 check(await realpath(dist)===dist,"Use the checkout's own built dist directory.");
 const manifest=await readFile(join(dist,"pwa-assets.json"));
 const {schema,build,assets,shell,documents}=JSON.parse(manifest);
 const worker=integrity(await readFile(join(root,"src","pwa-worker.js")));
 check(schema===1&&Array.isArray(assets)&&assets.length>0&&
  digest(JSON.stringify({schema,assets,shell,documents,worker})).slice(0,24)===build,"Build inventory differs from source.");
 const files=new Map(assets.map(row=>[row.url,row]));
 check(files.size===assets.length,"Duplicate assets in build inventory.");
 const used=new Set();
 async function load(path){
  const record=files.get(path);
  check(record&&path.startsWith("/")&&!/[%]2f|[%]5c|\\/i.test(path),"Unlisted Render Lab asset.");
  const local=resolve(dist,"."+decodeURIComponent(path));
  check(local.startsWith(dist+sep)&&await realpath(local)===local,"Unexpected asset path.");
  const bytes=await readFile(local);
  check(bytes.length===record.bytes&&integrity(bytes)===record.integrity,"Build integrity failed for "+path);
  used.add(path);return bytes;
 }
 const index=await load("/index.html"),entry=await load("/render-lab.html");
 const html=entry.toString("utf8");
 const supported=["arena","arena-stills","hd"].every(v=>html.includes('value="'+v+'"'));
 const identity={build,indexSha256:digest(index),renderLabSha256:digest(entry),inventorySha256:digest(manifest)};
 return {load,used,supported,identity};
}

export function adapterLabel(info){
 return [info.renderer,info.vendor,info.architecture].filter(x=>typeof x==="string"&&x.trim())
  .join(" ").replace(/[^a-zA-Z0-9 .,()_:+/-]/g,"").slice(0,176)||null;
}
export function adapterType(backend,info){
 if(info?.api!==backend)return "unknown";
 const label=adapterLabel(info)??"";
 if(info.fallback===true||/swiftshader|llvmpipe|lavapipe|software|warp\b|basic render|virtual gpu/i.test(label))return "software";
 if(backend==="WebGPU"&&info.fallback===false)return "verified";
 return /\b(?:apple|nvidia|geforce|radeon|amd|intel|qualcomm|adreno|mali)\b/i.test(label)?"verified":"unknown";
}
