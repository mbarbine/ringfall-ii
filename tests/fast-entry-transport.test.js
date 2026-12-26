// tests/fast-entry-transport.test.js
// Separate on-disk fixture generations and real HTTP body delivery, not Vite builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {verifyFastRollout} from '../tools/fast-rollout.mjs';
import {readReleaseAssets} from '../tools/release-evidence.mjs';
const release={workerVersion:'11111111-2222-4333-8444-555555555555',version:'0.5.1',rules:39,builtAt:'2026-12-26T20:00:00.000Z'};
const hashA='aaaaaaaa',hashB='bbbbbbbb';
const main=h=>`/assets/game-${h}.js`,show=h=>`/assets/exhibition-${h}.js`,shared=h=>`/assets/shared-${h}.js`;
const css=h=>`/assets/game-${h}.css`;
const page=(p,h)=>`<!doctype html><link rel="stylesheet" href="${css(h)}"><link rel="modulepreload" href="${shared(h)}"><script type="module" src="${p(h)}"></script>`;
const generation=h=>({
 '/':page(main,h),'/exhibition.html':page(show,h),
 [main(h)]:`import '${shared(h)}'; globalThis.started='${h}';`,
 [show(h)]:`import '${shared(h)}'; globalThis.started='${h}';`,
 [shared(h)]:`export const generation='${h}';`,[css(h)]:`body{color:#${h.slice(0,6)}}`,
 [`/assets/arena-${h}.js`]:`export const arena='${h}';`
});
async function fixture(t, fault='none', pinned=hashB){
 const a=generation(hashA),b=generation(hashB),trees={[hashA]:a,[hashB]:b};
 const directory=await mkdtemp(join(tmpdir(),'frwf-entry-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 for(const [h,files] of Object.entries(trees)){
  const root=join(directory,h);await mkdir(join(root,'assets'),{recursive:true});
  await Promise.all(Object.entries(files).map(([p,body])=>writeFile(join(root,p==='/'?'index.html':p.slice(1)),body)));
 }
 const manifest=await readReleaseAssets(join(directory,pinned));
 const seen=[];let metadataReads=0;
 const current=trees[pinned],old=trees[pinned===hashA?hashB:hashA];
 const server=createServer((req,res)=>{
  const path=req.url;seen.push(path);
  if(path==='/api/release'){
   metadataReads++;
   const metadata=fault==='rollover'&&metadataReads===2?{...release,builtAt:'new'}:release;
   const cache=fault==='fake-no-store'?'public, no-store-extension=1':fault==='no-store-value'?'no-store=1':fault==='quoted-no-store'?'custom="a, no-store, b"':fault==='unterminated-no-store'?'custom="a, no-store, b':fault==='valid-quoted-directive'?'custom="a, b", No-Store':'no-store';
   res.writeHead(200,{'content-type':'application/json','cache-control':cache});res.end(JSON.stringify(metadata));return;
  }
  if(path==='/exhibition.html'&&fault==='canonical'){res.writeHead(302,{location:'/exhibition'});res.end();return;}
  const p=path==='/exhibition'?'/exhibition.html':path;
  const documents=['/','/exhibition.html'];
  let body=(fault==='stale-all'||fault==='stale-home'&&p==='/')&&documents.includes(p)?old[p]:current[p]??old[p];
  if(body===undefined){res.writeHead(404);res.end();return;}
  const type=documents.includes(p)?'text/html':p.endsWith('.css')?'text/css':'application/javascript';
  if(p===shared(pinned)){
   if(fault==='empty'){res.writeHead(200,{'content-type':type,'content-length':0});res.end();return;}
   if(fault==='truncated'){
    res.writeHead(200,{'content-type':type,'content-length':Buffer.byteLength(body)});
    res.write(body.slice(0,-4));setTimeout(()=>res.destroy(),40);return;
   }
   if(fault==='altered')body=body.replace(pinned,pinned===hashA?hashB:hashA);
   if(fault==='oversize')body+='X';
   if(fault==='gzip'){const bytes=gzipSync(body);res.writeHead(200,{'content-type':type,'content-encoding':'gzip','content-length':bytes.length});res.end(bytes);return;}
   if(fault==='wrong-mime'){res.writeHead(200,{'content-type':'text/html'});res.end(body);return;}
  }
  res.writeHead(200,{'content-type':type});res.end(body);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
 const options={...release,origin:`http://127.0.0.1:${server.address().port}`,manifest};
 return {seen,options,manifest,run:(overrides={})=>verifyFastRollout({...options,...overrides})};
}
for(const [fault,reason] of [
 ['stale-all',/Entry assets do not match/],['stale-home',/Entry assets do not match/],
 ['empty',/Asset size mismatch|Asset digest mismatch|Empty module/],['truncated',/terminated|Asset size mismatch|Asset digest mismatch|fetch failed|aborted/i],
 ['altered',/Asset digest mismatch/],['oversize',/Asset size mismatch/],
 ['fake-no-store',/not marked no-store/],['no-store-value',/not marked no-store/],
 ['quoted-no-store',/not marked no-store/],['unterminated-no-store',/not marked no-store/],
 ['wrong-mime',/Unexpected content type/],['rollover',/Release metadata changed/]]){
 test(`real HTTP: ${fault} cannot produce a pinned fast receipt`,async t=>{
  const f=await fixture(t,fault);await assert.rejects(f.run(),reason);
 });
}
for(const [fault,pinned] of [['none',hashB],['none',hashA],['gzip',hashB],['canonical',hashB],['valid-quoted-directive',hashB]]){
 test(`real HTTP: valid ${fault} generation ${pinned} is verified`,async t=>{
  const f=await fixture(t,fault,pinned);const r=await f.run();
  assert.deepEqual(r.modules,[main(pinned),shared(pinned),show(pinned)].sort());
  assert.equal(r.entryVerification,'sha256');
  assert.deepEqual(r.moduleDigests,r.modules.map(path=>({path,...f.manifest.assets.get(path)})));
  assert.equal(f.seen.filter(p=>p===shared(pinned)).length,1);
  assert.ok(!f.seen.includes(`/assets/arena-${pinned}.js`),'fast scope must not claim lazy modules');
  assert.ok(!f.seen.includes(css(pinned)),'fast scope must not transfer CSS');
  assert.equal(f.seen.at(-1),'/api/release');
 });
}
// Even the backward-compatible smoke caller cannot certify an empty module.
test('un-pinned smoke rejects a successful status with an empty module',async t=>{
 const f=await fixture(t,'empty');await assert.rejects(f.run({manifest:undefined}),/Empty module/);
});
test('un-pinned smoke rejects a real truncated stream rather than canceling the unread body',async t=>{
 const f=await fixture(t,'truncated');await assert.rejects(f.run({manifest:undefined}),/terminated|fetch failed|aborted/i);
});
test('malformed local pinned inventory fails before an outbound request',async t=>{
 const f=await fixture(t);f.manifest.assets.delete(shared(hashB));
 await assert.rejects(f.run(),/Invalid fast entry inventory/);assert.deepEqual(f.seen,[]);
});

// Use exact HTML byte inventory too, even when the old desk names identical modules.
test('actual local document pin detects a same-reference stale desk',async t=>{
 const {readFastEntryAssets}=await import('../tools/fast-rollout.mjs');
 const f=await fixture(t);const dir=await mkdtemp(join(tmpdir(),'frwf-doc-pin-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));await mkdir(join(dir,'assets'));
 const files=generation(hashB);files['/']+='<!-- new desk markup -->';
 await Promise.all(Object.entries(files).map(([p,body])=>writeFile(join(dir,p==='/'?'index.html':p.slice(1)),body)));
 const manifest=await readFastEntryAssets(dir);
 await assert.rejects(f.run({manifest}),/Asset digest mismatch|Asset size mismatch/);
});
test('real HTTP receipt includes both exact document digests and retains entry-only scope',async t=>{
 const {readFastEntryAssets}=await import('../tools/fast-rollout.mjs');
 const f=await fixture(t);const dir=await mkdtemp(join(tmpdir(),'frwf-doc-pin-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));await mkdir(join(dir,'assets'));
 await Promise.all(Object.entries(generation(hashB)).map(([p,body])=>writeFile(join(dir,p==='/'?'index.html':p.slice(1)),body)));
 const manifest=await readFastEntryAssets(dir),r=await f.run({manifest});
 assert.deepEqual(r.documentDigests,[...manifest.documents].map(([path,digest])=>({path,...digest})));
 assert.equal(r.moduleDigests.length,3);assert.equal(f.seen.length,7);
});
