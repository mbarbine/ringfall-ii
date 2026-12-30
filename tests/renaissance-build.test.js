import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,mkdir,writeFile,realpath,rm,symlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {offlineBuild,adapterType} from "../tools/renaissance/offline-build.mjs";

test("GPU labels stay scoped to the matching API and a physical adapter",()=>{
 assert.equal(adapterType("WebGPU",{api:"WebGPU",fallback:true,vendor:"Apple"}),"software");
 assert.equal(adapterType("WebGPU",{api:"WebGPU",fallback:false,renderer:"SwiftShader"}),"software");
 assert.equal(adapterType("WebGL",{api:"WebGPU",fallback:false}),"unknown");
 assert.equal(adapterType("WebGL",{api:"WebGL",renderer:"Apple M2 Pro"}),"verified");
 assert.equal(adapterType("WebGL",{api:"WebGL"}),"unknown");
});

test("offline build accepts only listed unchanged bytes inside its own output",async t=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),"frwf-render-test-")));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const dist=join(root,"dist");await mkdir(dist);await mkdir(join(root,"src"));
 const worker="worker source";await writeFile(join(root,"src","pwa-worker.js"),worker);
 const source={"/index.html":"desk","/render-lab.html":'value="arena" value="arena-stills" value="hd"',"/outside":"worker source"};
 const hash=(v,format)=>createHash("sha256").update(v).digest(format);
 const integrity=v=>"sha256-"+hash(v,"base64");
 const assets=Object.entries(source).map(([url,data])=>({url,bytes:data.length,integrity:integrity(data)}));
 const identity={schema:1,assets,shell:[],documents:{},worker:integrity(worker)};
 await writeFile(join(dist,"pwa-assets.json"),JSON.stringify({...identity,build:hash(JSON.stringify(identity),"hex").slice(0,24)}));
 for(const file of ["index.html","render-lab.html"])await writeFile(join(dist,file),source["/"+file]);
 await symlink(join(root,"src","pwa-worker.js"),join(dist,"outside"));
 const files=await offlineBuild(root);assert(files.supported);
 await assert.rejects(files.load("/unknown"),/Unlisted/);
 await assert.rejects(files.load("/outside"),/path/);
 await writeFile(join(dist,"index.html"),"edit");
 await assert.rejects(files.load("/index.html"),/integrity/);
 await writeFile(join(root,"src","pwa-worker.js"),"drift");
 await assert.rejects(offlineBuild(root),/inventory/);
});
