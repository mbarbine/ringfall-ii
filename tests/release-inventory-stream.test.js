// tests/release-inventory-stream.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,rm,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readDeploymentAssets,readReleaseAssets} from '../tools/release-evidence.mjs';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function fixture(t) {
  const root=await mkdtemp(join(tmpdir(),'frwf-inventory-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const source=join(root,'public'),dist=join(root,'dist');
  await mkdir(source);await mkdir(join(dist,'assets'),{recursive:true});
  const entry='/assets/index-abcdefgh.js',html='<script type="module" src="'+entry+'"></script>';
  await writeFile(join(dist,'index.html'),html);await writeFile(join(dist,'exhibition.html'),html);
  await writeFile(join(dist,entry),'export {};');
  return {root,source,dist,entry,verify:()=>readDeploymentAssets(dist,source)};
}
test('streamed multi-chunk inventory preserves exact entry and public media digests',async t=>{
  const f=await fixture(t);
  for(const size of [1,256*1024-1,256*1024,256*1024+1,9*1024*1024+17]){
    const bytes=Buffer.alloc(size,0x41);bytes[size-1]=0x5a;
    const path='/media-'+size+'.glb';
    await writeFile(join(f.source,path),bytes);await writeFile(join(f.dist,path),bytes);
    const actual=(await f.verify()).files.get(path);
    assert.deepEqual(actual,{bytes:size,sha256:hash(bytes)});
  }
  const receipt=await f.verify();assert.deepEqual(receipt.assets.get(f.entry),receipt.files.get(f.entry));
});
test('entry fingerprint rejects oversized or empty bundles',async t=>{
  const f=await fixture(t);
  for(const size of [0,16*1024*1024+1]){
    await writeFile(join(f.dist,f.entry),Buffer.alloc(size));
    await assert.rejects(readReleaseAssets(f.dist),/Unexpected build size/);
  }
});
test('rejects symlinked public and output assets instead of silently omitting them',async t=>{
  const f=await fixture(t),external=join(f.root,'external.glb');await writeFile(external,'data');
  for(const folder of [f.source,f.dist]){
    const path=join(folder,'hidden.glb');await symlink(external,path);
    await assert.rejects(f.verify(),/symbolic link/i);await rm(path);
  }
});
test('rejects symlinked public and output directories instead of hiding their descendants',async t=>{
  const f=await fixture(t),external=join(f.root,'external');await mkdir(external);await writeFile(join(external,'hidden.glb'),'data');
  for(const folder of [f.source,f.dist]){
    const path=join(folder,'hidden');await symlink(external,path,'dir');
    await assert.rejects(f.verify(),/symbolic link/i);await rm(path);
  }
});
test('same-size changed public media and empty output files still fail closed',async t=>{
  const f=await fixture(t);await writeFile(join(f.source,'media.glb'),'abc');await writeFile(join(f.dist,'media.glb'),'abd');
  await assert.rejects(f.verify(),/Missing or altered public file/);
  await writeFile(join(f.dist,'media.glb'),'');await assert.rejects(f.verify(),/Empty build file/);
});
