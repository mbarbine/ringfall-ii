// tools/pwa-build.mjs
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {readFile,readdir,writeFile} from "node:fs/promises";
import path from "node:path";
import {extendStaticCacheHeaders} from "./static-cache-policy.mjs";

const generated=new Set(["sw.js","pwa-assets.json"]);
const infrastructure=new Set(["_headers","_redirects",".DS_Store"]);
const origin="https://frwf-build.invalid";
const integrity=bytes=>"sha256-"+createHash("sha256").update(bytes).digest("base64");
const urlFor=file=>"/"+file.split(path.sep).map(encodeURIComponent).join("/");

async function filesIn(directory,prefix="") {
  const found=[];
  for(const item of await readdir(directory,{withFileTypes:true})) {
    const relative=path.join(prefix,item.name);
    if(infrastructure.has(item.name)||item.name===".vite"||(!prefix&&generated.has(item.name)))continue;
    if(item.isSymbolicLink())throw Error("PWA output must not contain a symbolic link: "+relative);
    if(item.isDirectory())found.push(...await filesIn(path.join(directory,item.name),relative));
    else if(item.isFile())found.push(relative);
  }
  return found.sort();
}

function localReference(value,from) {
  if(!value||/^(?:data:|blob:|#)/i.test(value))return null;
  const url=new URL(value,origin+from);
  return url.origin===origin?url.pathname:null;
}

function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
    .map(([,name,double,single])=>[name.toLowerCase(),double??single]));
}

function htmlDependencies(text,from) {
  const result=[];
  for(const match of text.matchAll(/<(script|link|img|source|video)\b[^>]*>/gi)) {
    const attrs=attributes(match[0]),tag=match[1].toLowerCase();
    if(tag==="link"&&!/^(?:stylesheet|modulepreload|preload|manifest|icon|apple-touch-icon)$/.test(attrs.rel??""))continue;
    for(const value of [attrs.src,tag==="link"?attrs.href:null,attrs.poster]) {
      const url=localReference(value,from);
      if(url)result.push(url);
    }
  }
  return result;
}

function cssDependencies(text,from) {
  return [...text.matchAll(/url\(\s*["']?([^\s)"']+)["']?\s*\)/g)]
    .map(([,value])=>localReference(value,from)).filter(Boolean);
}

async function fingerprintFile(file,url) {
  const hash=createHash("sha256");
  let bytes=0;
  for await(const chunk of createReadStream(file,{highWaterMark:256*1024})) {
    bytes+=chunk.byteLength;hash.update(chunk);
  }
  return {url,bytes,integrity:"sha256-"+hash.digest("base64")};
}

/** Fingerprint exactly the delivered bytes; public source art is never transformed. */
export async function createPwaInventory({directory,bundle={},workerSource}) {
  const files=await filesIn(directory),byUrl=new Map(),fileByUrl=new Map();
  const assets=[];
  for(const file of files) {
    const absolute=path.join(directory,file),url=urlFor(file);
    const item=await fingerprintFile(absolute,url);
    assets.push(item);byUrl.set(url,item);fileByUrl.set(url,absolute);
  }
  // Only dependency-bearing text needs a full buffer. Re-read it on demand
  // and reject changes since fingerprinting rather than mixing build identities.
  const readText=async url=>{
    const entry=byUrl.get(url),bytes=await readFile(fileByUrl.get(url));
    if(bytes.byteLength!==entry.bytes||integrity(bytes)!==entry.integrity)
      throw Error("PWA output changed during inventory: "+url);
    return bytes.toString("utf8");
  };
  // Validate emitted lazy code and its local dependencies without adding them
  // to the mandatory shell. External imports are not deployment files.
  for(const [file,chunk] of Object.entries(bundle)) {
    if(chunk?.type!=="chunk")continue;
    if(!byUrl.has(urlFor(file)))throw Error("Missing emitted PWA chunk: "+urlFor(file));
    for(const dependency of [...(chunk.imports??[]),...(chunk.dynamicImports??[])]) {
      if(Object.hasOwn(bundle,dependency)&&!byUrl.has(urlFor(dependency)))
        throw Error("Missing emitted PWA dependency: "+urlFor(dependency));
    }
    for(const dependency of [...(chunk.viteMetadata?.importedCss??[]),...(chunk.viteMetadata?.importedAssets??[])]) {
      if(!byUrl.has(urlFor(dependency)))throw Error("Missing emitted PWA dependency: "+urlFor(dependency));
    }
  }
  const required=["/index.html","/offline.html","/manifest.webmanifest"];
  for(const url of required)if(!byUrl.has(url))throw Error("Missing mandatory PWA asset: "+url);
  const shell=new Set(),pending=[...required];
  const manifest=JSON.parse(await readText("/manifest.webmanifest"));
  for(const icon of manifest.icons??[]) {
    const url=localReference(icon.src,"/manifest.webmanifest");
    if(url)pending.push(url);
  }
  while(pending.length) {
    const url=pending.pop();
    if(shell.has(url))continue;
    if(!byUrl.has(url))throw Error("Missing PWA shell dependency: "+url);
    shell.add(url);
    const file=decodeURIComponent(url.slice(1)),chunk=bundle[file];
    // Only static imports are mandatory. Lazy game/legacy/media bytes remain opt-in.
    for(const dependency of chunk?.imports??[])pending.push(urlFor(dependency));
    for(const dependency of chunk?.viteMetadata?.importedCss??[])pending.push(urlFor(dependency));
    for(const dependency of chunk?.viteMetadata?.importedAssets??[])pending.push(urlFor(dependency));
    if(url.endsWith(".html"))pending.push(...htmlDependencies(await readText(url),url));
    if(url.endsWith(".css"))pending.push(...cssDependencies(await readText(url),url));
  }
  const documents={"/":"/index.html"};
  for(const item of assets.filter(item=>/^\/[^/]+\.html$/.test(item.url))) {
    documents[item.url]=item.url;
    if(item.url!=="/index.html"&&item.url!=="/offline.html") {
      documents[item.url.slice(0,-5)]=item.url;
      documents[item.url.slice(0,-5)+"/"]=item.url;
    }
  }
  const shellUrls=[...shell].sort();
  const identity={schema:1,assets,shell:shellUrls,documents,worker:integrity(workerSource)};
  const build=createHash("sha256").update(JSON.stringify(identity)).digest("hex").slice(0,24);
  return {schema:1,build,assets,shell:shellUrls,documents,
    totalBytes:assets.reduce((sum,item)=>sum+item.bytes,0),
    shellBytes:shellUrls.reduce((sum,url)=>sum+byUrl.get(url).bytes,0)};
}

export function pwaBuild() {
  let config;
  return {
    name:"frwf-pwa",apply:"build",enforce:"post",
    configResolved(value) {
      config=value;
      if(value.base!=="/")throw Error("FRWF PWA requires the existing root deployment scope.");
    },
    async writeBundle(_options,bundle) {
      const directory=path.resolve(config.root,config.build.outDir);
      const workerSource=await readFile(path.resolve(config.root,"src/pwa-worker.js"),"utf8");
      const inventory=await createPwaInventory({directory,bundle,workerSource});
      const headerPath=path.join(directory,"_headers");
      const authored=await readFile(headerPath,"utf8").catch(error=>{
        if(error.code==="ENOENT")return "";
        throw error;
      });
      const policy=extendStaticCacheHeaders(authored,inventory.assets);
      if((authored||policy.added.length)&&policy.headers!==authored)await writeFile(headerPath,policy.headers);
      const serialized=JSON.stringify(inventory);
      await writeFile(path.join(directory,"pwa-assets.json"),serialized+"\n");
      await writeFile(path.join(directory,"sw.js"),"// Generated by tools/pwa-build.mjs.\nself.__FRWF_PWA_MANIFEST__="+serialized+";\n"+workerSource);
      config.logger.info("PWA "+inventory.build+": "+inventory.shell.length+" shell files ("+
        inventory.shellBytes+" bytes); "+inventory.assets.length+" complete offline files ("+inventory.totalBytes+" bytes).");
    },
  };
}
