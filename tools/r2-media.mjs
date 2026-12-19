// tools/r2-media.mjs
import {readdir,readFile,writeFile,mkdtemp,rm} from "node:fs/promises";
import {join,extname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {parseArgs} from "node:util";
import {mediaPath} from "../edge/media-policy.js";
const root=fileURLToPath(new URL("../",import.meta.url));
const mime={glb:"model/gltf-binary",webp:"image/webp",avif:"image/avif",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",ktx2:"image/ktx2",mp3:"audio/mpeg",ogg:"audio/ogg",wav:"audio/wav",mp4:"video/mp4",webm:"video/webm"};
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
export async function buildMediaManifest(publicDir){
 const manifest={};
 for(const dir of ["characters","optimized","venue/completion","venue/surfaces","audio"]){
  const entries=await readdir(join(publicDir,dir),{withFileTypes:true});
  for(const entry of entries.sort((a,b)=>a.name.localeCompare(b.name))){
   const path="/"+dir+"/"+entry.name;
   if(!entry.isFile()||!mediaPath(path))continue;
   const bytes=await readFile(join(publicDir,dir,entry.name));
   if(!bytes.length)throw Error("Empty media: "+path);
   const hash=sha(bytes);
   manifest[path]={sha256:hash,key:"media/v1/"+hash,size:bytes.length,type:mime[extname(path).slice(1)]};
  }
 }
 if(!Object.keys(manifest).length)throw Error("No eligible assets");
 return manifest;
}
export function r2Config(base,bucket){
 if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket))throw Error("Explicit valid R2 bucket required");
 const replace=(a,b)=>{if(!base.includes(a))throw Error("Wrangler config drift: "+a);base=base.replace(a,b);};
 replace('"main": "edge/worker.js",','"main": "edge/r2-worker.js",\n  "r2_buckets": [{"binding":"MEDIA","bucket_name":'+JSON.stringify(bucket)+'}],');
 replace('"run_worker_first": ["/api/*"]','"run_worker_first": ["/api/*","/characters/*","/optimized/*","/venue/completion/*","/venue/surfaces/*","/audio/*"]');
 return base;
}
function wrangler(args,allowFailure=false){
 const executable=process.execPath;
 const cli=join(root,"node_modules","wrangler","bin","wrangler.js");
 const r=spawnSync(executable,[cli,...args],{cwd:root,stdio:"inherit"});
 if(r.error)throw r.error;
 if(r.status!==0&&!allowFailure)throw Error("Wrangler failed: "+args.slice(0,3).join(" "));
 return r.status===0;
}
async function sync(manifest,bucket,upload){
 const tmp=await mkdtemp(join(tmpdir(),"frwf-media-"));
 try{
  const unique=new Map(Object.entries(manifest).map(([path,e])=>[e.key,{path,...e}]));
  for(const e of unique.values()){
   const target=bucket+"/"+e.key,file=join(tmp,"object");
   await rm(file,{force:true});
   let exists=wrangler(["r2","object","get",target,"--remote","--file",file],upload);
   if(!exists){
     wrangler(["r2","object","put",target,"--remote","--file",join(root,"public",e.path.slice(1)),
       "--content-type",e.type,"--cache-control","public, max-age=31536000, immutable"]);
     wrangler(["r2","object","get",target,"--remote","--file",file]);
   }
   const bytes=await readFile(file);
   if(bytes.length!==e.size||sha(bytes)!==e.sha256)throw Error("Remote byte verification failed: "+e.path);
  }
  return unique.size;
 }finally{await rm(tmp,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {values}=parseArgs({options:{bucket:{type:"string"},upload:{type:"boolean"},verify:{type:"boolean"},prepare:{type:"boolean"}},allowPositionals:false});
 if([values.upload,values.verify,values.prepare].filter(Boolean).length>1)throw Error("Choose one operation");
 const manifest=await buildMediaManifest(join(root,"public"));
 const entries=Object.values(manifest),bytes=entries.reduce((a,b)=>a+b.size,0);
 if(values.upload||values.verify||values.prepare){
  const config=r2Config(await readFile(join(root,"wrangler.jsonc"),"utf8"),values.bucket);
  if(values.upload||values.verify)console.log("Verified remote objects: "+await sync(manifest,values.bucket,!!values.upload));
  if(values.prepare){
   // A failed refresh must not leave a previous deployable overlay behind.
   await rm(join(root,"wrangler.r2.generated.jsonc"),{force:true});
   await rm(join(root,"edge/media-manifest.generated.json"),{force:true});
   // Verify all bytes before creating a deployable overlay.
   console.log("Verified remote objects: "+await sync(manifest,values.bucket,false));
   await writeFile(join(root,"edge/media-manifest.generated.json"),JSON.stringify(manifest,null,2)+"\n");
   await writeFile(join(root,"wrangler.r2.generated.jsonc"),config);
  }
 }
 console.log(JSON.stringify({files:entries.length,unique:new Set(entries.map(e=>e.key)).size,bytes,remote:!!(values.upload||values.verify||values.prepare),prepared:!!values.prepare}));
}
