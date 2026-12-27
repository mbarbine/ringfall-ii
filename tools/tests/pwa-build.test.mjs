// tools/tests/pwa-build.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
import {createPwaInventory,pwaBuild} from "../pwa-build.mjs";

async function fixture(t) {
  const root=await mkdtemp(path.join(os.tmpdir(),"frwf-pwa-build-")),directory=path.join(root,"dist");
  t.after(()=>rm(root,{recursive:true,force:true}));
  const files={
    "index.html":'<script type="module" src="/assets/main.js"></script><link rel="stylesheet" href="/assets/main.css"><link rel="apple-touch-icon" href="/icons/apple.png"><a href="/lab.html">Lab</a>',
    "offline.html":"<h1>Offline</h1><a href=\"/\">Desk</a>",
    "manifest.webmanifest":JSON.stringify({id:"/",icons:[{src:"/icons/game.png"}],screenshots:[{src:"/pwa/desk.png"}]}),
    "assets/main.js":'import "./shared.js"; import("./lazy.js");',
    "assets/shared.js":"export const start=1;",
    "assets/main.css":'body { background: url("/art/original.png") }',
    "assets/lazy.js":"export const ready=true;",
    "assets/legacy.js":"export const archivedRules=15;",
    "icons/apple.png":"apple bytes","icons/game.png":"game bytes",
    "pwa/desk.png":"real screenshot","art/original.png":"original art",
    "characters/chad.glb":"original model", "audio/theme.mp3":"original audio",
    "lab.html":"<h1>Lab</h1>","_headers":"/api/*\n  Cache-Control: no-store",
  };
  for(const [file,content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(directory,file)),{recursive:true});
    await writeFile(path.join(directory,file),content);
  }
  const bundle={"assets/main.js":{imports:["assets/shared.js"],dynamicImports:["assets/lazy.js"]},
    "assets/shared.js":{imports:[]}};
  return {root,directory,bundle,files,workerSource:"// worker v1"};
}

test("fingerprints all original runtime, legacy and media bytes with deterministic inventory",async t=>{
  const setup=await fixture(t),a=await createPwaInventory(setup),b=await createPwaInventory(setup);
  assert.deepEqual(a,b);
  assert.match(a.build,/^[0-9a-f]{24}$/);
  assert.equal(a.assets.length,Object.keys(setup.files).length-1);
  assert(a.assets.some(entry=>entry.url==="/characters/chad.glb"));
  assert(a.assets.some(entry=>entry.url==="/assets/legacy.js"));
  for(const entry of a.assets) {
    const bytes=await readFile(path.join(setup.directory,entry.url));
    assert.equal(entry.bytes,bytes.length);
    assert.equal(entry.integrity,"sha256-"+createHash("sha256").update(bytes).digest("base64"));
  }
  assert.equal(a.totalBytes,a.assets.reduce((sum,entry)=>sum+entry.bytes,0));
  assert.equal(await readFile(path.join(setup.directory,"characters/chad.glb"),"utf8"),"original model");
});

test("mandatory shell follows static code, CSS art and icons while full media and screenshots stay opt-in",async t=>{
  const result=await createPwaInventory(await fixture(t));
  for(const expected of ["/index.html","/offline.html","/manifest.webmanifest","/assets/main.js",
    "/assets/shared.js","/assets/main.css","/art/original.png","/icons/apple.png","/icons/game.png"])
    assert(result.shell.includes(expected),expected);
  for(const optional of ["/assets/lazy.js","/assets/legacy.js","/pwa/desk.png","/characters/chad.glb","/audio/theme.mp3","/lab.html"])
    assert(!result.shell.includes(optional),optional);
  assert.equal(result.shellBytes,result.assets.filter(entry=>result.shell.includes(entry.url)).reduce((sum,entry)=>sum+entry.bytes,0));
  assert.equal(result.documents["/"],"/index.html");
  assert.equal(result.documents["/lab"],"/lab.html");
  assert.equal(result.documents["/lab/"],"/lab.html");
});

test("changing either delivered bytes or worker policy produces a distinct build",async t=>{
  const setup=await fixture(t),before=await createPwaInventory(setup);
  const policy=await createPwaInventory({...setup,workerSource:"// worker v2"});
  assert.notEqual(policy.build,before.build);
  await writeFile(path.join(setup.directory,"characters/chad.glb"),"updated original model");
  assert.notEqual((await createPwaInventory(setup)).build,before.build);
});

test("generated files and host routing configuration cannot recursively enter the cache inventory",async t=>{
  const setup=await fixture(t),before=await createPwaInventory(setup);
  await writeFile(path.join(setup.directory,"sw.js"),"old generated worker");
  await writeFile(path.join(setup.directory,"pwa-assets.json"),"old inventory");
  await writeFile(path.join(setup.directory,"_redirects"),"/old /new 301");
  const after=await createPwaInventory(setup);
  assert.deepEqual(after,before);
});

test("missing mandatory documents and unresolved static dependencies fail the build",async t=>{
  const setup=await fixture(t);
  await rm(path.join(setup.directory,"offline.html"));
  await assert.rejects(createPwaInventory(setup),/Missing mandatory PWA asset: \/offline.html/);
  await writeFile(path.join(setup.directory,"offline.html"),"offline");
  await rm(path.join(setup.directory,"assets/shared.js"));
  await assert.rejects(createPwaInventory(setup),/Missing PWA shell dependency: \/assets\/shared.js/);
});

test("output links are rejected and filenames are encoded as URL paths",async t=>{
  const setup=await fixture(t);
  await writeFile(path.join(setup.directory,"saved frame.txt"),"literal bytes");
  assert((await createPwaInventory(setup)).assets.some(entry=>entry.url==="/saved%20frame.txt"));
  await symlink(path.join(setup.directory,"index.html"),path.join(setup.directory,"linked.html"));
  await assert.rejects(createPwaInventory(setup),/symbolic link/);
});

test("Vite write hook emits a self-contained worker and matching sidecar without modifying source art",async t=>{
  const setup=await fixture(t);
  await mkdir(path.join(setup.root,"src"));
  await writeFile(path.join(setup.root,"src/pwa-worker.js"),setup.workerSource);
  const log=[],plugin=pwaBuild();
  plugin.configResolved({root:setup.root,base:"/",build:{outDir:"dist"},logger:{info:text=>log.push(text)}});
  await plugin.writeBundle({},setup.bundle);
  const manifest=JSON.parse(await readFile(path.join(setup.directory,"pwa-assets.json"),"utf8"));
  const worker=await readFile(path.join(setup.directory,"sw.js"),"utf8");
  assert(worker.includes("self.__FRWF_PWA_MANIFEST__="+JSON.stringify(manifest)));
  assert(worker.endsWith(setup.workerSource));
  assert(log[0].includes(String(manifest.totalBytes)));
  assert.equal(await readFile(path.join(setup.directory,"art/original.png"),"utf8"),"original art");
});

test("an unsupported deployment base cannot silently widen PWA scope",()=>{
  assert.throws(()=>pwaBuild().configResolved({base:"/nested/"}),/root deployment scope/);
});

// Emitted optional chunks must be complete without widening the mandatory shell.
async function emittedFixture(t){
 const directory=await mkdtemp(path.join(os.tmpdir(),'frwf-emitted-chunk-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const files={
  'index.html':'<script type="module" src="/assets/main.js"></script>',
  'offline.html':'Offline', 'manifest.webmanifest':'{"id":"/"}',
  'assets/main.js':'import("./lazy.js")',
  'assets/lazy.js':'import "./nested.js";',
  'assets/nested.js':'export const original=1;',
  'assets/optional.css':'body{}', 'assets/optional.png':'original fixture image bytes',
  'assets/orphan.js':'export const other=1;', 'characters/example.glb':'original fixture bytes',
 };
 for(const [name,body] of Object.entries(files)){
  const file=path.join(directory,name);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,body);
 }
 const bundle={
  'assets/main.js':{type:'chunk',imports:[],dynamicImports:['assets/lazy.js']},
  'assets/lazy.js':{type:'chunk',imports:['assets/nested.js'],dynamicImports:['external-package'],viteMetadata:{importedCss:new Set(['assets/optional.css']),importedAssets:new Set(['assets/optional.png'])}},
  'assets/nested.js':{type:'chunk',imports:[],dynamicImports:[]},
  'assets/optional.css':{type:'asset'},'assets/optional.png':{type:'asset'},
  'assets/orphan.js':{type:'chunk',imports:[],dynamicImports:[]},
 };
 return {directory,bundle,workerSource:'// fixture only'};
}
for(const missing of ['assets/lazy.js','assets/nested.js','assets/optional.css','assets/optional.png','assets/orphan.js']){
 test('reject missing emitted optional dependency '+missing,async t=>{
  const setup=await emittedFixture(t);await rm(path.join(setup.directory,missing));
  await assert.rejects(createPwaInventory(setup),new RegExp('Missing emitted PWA (?:chunk|dependency): /'+missing.replaceAll('.','\\.')));
 });
}
test('complete lazy graph is inventoried but remains outside mandatory shell',async t=>{
 const setup=await emittedFixture(t),manifest=await createPwaInventory(setup);
 for(const file of ['assets/lazy.js','assets/nested.js','assets/optional.css','assets/optional.png','assets/orphan.js','characters/example.glb']){
  assert(manifest.assets.some(a=>a.url==='/'+file));assert(!manifest.shell.includes('/'+file));
 }
});


test("inventory hashes empty and multi-chunk media without modifying bytes",async t=>{
  const setup=await fixture(t);
  for(const length of [0,256*1024-1,256*1024,256*1024+1,3*1024*1024+17]) {
    const content=Buffer.alloc(length,0xa5),file=`characters/media-${length}.glb`;
    if(length)content[length-1]=0x5a;
    await writeFile(path.join(setup.directory,file),content);
  }
  const result=await createPwaInventory(setup);
  for(const entry of result.assets.filter(item=>item.url.startsWith("/characters/media-"))) {
    const bytes=await readFile(path.join(setup.directory,entry.url));
    assert.equal(entry.bytes,bytes.length);
    assert.equal(entry.integrity,"sha256-"+createHash("sha256").update(bytes).digest("base64"));
    assert(!result.shell.includes(entry.url));
  }
  assert.equal(result.assets.filter(item=>item.url.startsWith("/characters/media-")).length,5);
});

test("reject dependency-bearing text changed after fingerprinting",async t=>{
  const setup=await fixture(t);
  // Bundle enumeration happens after fingerprinting and before shell traversal.
  // Inject the concurrent write at that boundary without timing-dependent sleeps.
  Object.defineProperty(setup.bundle,"assets/main.js",{enumerable:true,get(){
    writeFileSync(path.join(setup.directory,"assets/main.css"),'body { color: red }');
    return {imports:["assets/shared.js"],dynamicImports:["assets/lazy.js"]};
  }});
  await assert.rejects(createPwaInventory(setup),/PWA output changed during inventory: \/assets\/main.css/);
});


test("writeBundle emits immutable headers only for newly verified fingerprinted media",async t=>{
  const setup=await fixture(t);
  const bytes=Buffer.from("unchanged portrait bytes"),pin=createHash("sha256").update(bytes).digest("hex").slice(0,12);
  const file="portraits/sample."+pin+".avif";
  await mkdir(path.join(setup.directory,"portraits"),{recursive:true});
  await writeFile(path.join(setup.directory,file),bytes);
  await writeFile(path.join(setup.directory,"portraits/stable.avif"),bytes);
  await mkdir(path.join(setup.root,"src"));
  await writeFile(path.join(setup.root,"src/pwa-worker.js"),setup.workerSource);
  const before=await createPwaInventory(setup);
  const plugin=pwaBuild();
  plugin.configResolved({root:setup.root,base:"/",build:{outDir:"dist"},logger:{info:()=>{}}});
  await plugin.writeBundle({},setup.bundle);
  const headers=await readFile(path.join(setup.directory,"_headers"),"utf8");
  assert(headers.includes("/"+file+"\n  Cache-Control: public, max-age=31536000, immutable"));
  assert(!headers.includes("/portraits/stable.avif"));
  assert(headers.includes("/api/*\n  Cache-Control: no-store"));
  assert.deepEqual(JSON.parse(await readFile(path.join(setup.directory,"pwa-assets.json"),"utf8")),before);
  await plugin.writeBundle({},setup.bundle);
  assert.equal(await readFile(path.join(setup.directory,"_headers"),"utf8"),headers);
  assert.deepEqual(await readFile(path.join(setup.directory,file)),bytes);
});
