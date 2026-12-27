// tests/release-generated-headers.test.js — Release verification must match the actual generated static policy.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,rm,writeFile,readFile,unlink,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {extendStaticCacheHeaders} from '../tools/static-cache-policy.mjs';
import {readDeploymentAssets} from '../tools/release-evidence.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const authored='/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/\n  Cache-Control: public, max-age=0, must-revalidate\n';
async function fixture(t,{headers=authored,pinned=true}={}){
  const root=await mkdtemp(join(tmpdir(),'frwf-headers-')),source=join(root,'public'),dist=join(root,'dist');
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(source,'audio'),{recursive:true});await mkdir(join(dist,'audio'),{recursive:true});await mkdir(join(dist,'assets'));
  const bytes=Buffer.from('fixture-audio'),url='/audio/sound.'+(pinned?hash(bytes).slice(0,12):'aaaaaaaaaaaa')+'.mp3';
  for(const folder of [source,dist])await writeFile(join(folder,url),bytes);
  if(headers!==null)await writeFile(join(source,'_headers'),headers);
  const script='/assets/index-abcdefgh.js',html='<script type="module" src="'+script+'"></script>';
  for(const page of ['index.html','exhibition.html'])await writeFile(join(dist,page),html);
  await writeFile(join(dist,script),'export {};');
  const policy=extendStaticCacheHeaders(headers??'',[{url,bytes:bytes.length,integrity:'sha256-'+Buffer.from(hash(bytes),'hex').toString('base64')}]);
  if(headers!==null||policy.added.length)await writeFile(join(dist,'_headers'),policy.headers);
  return {source,dist,url,bytes,policy,verify:()=>readDeploymentAssets(dist,source),built:join(dist,'_headers')};
}
test('accepts the exact generated header policy and preserves public asset receipts',async t=>{
  const f=await fixture(t);assert.deepEqual(f.policy.added,[f.url]);const r=await f.verify();assert.equal(r.files.get(f.url).sha256,hash(f.bytes));assert(!r.files.has('/_headers'));
});
test('rejects absent generated rules and edits to an authored cache policy',async t=>{
  const f=await fixture(t);await writeFile(f.built,authored);await assert.rejects(f.verify(),/headers/);
  await writeFile(f.built,f.policy.headers.replace('max-age=0','max-age=60'));await assert.rejects(f.verify(),/headers/);
  await unlink(f.built);await assert.rejects(f.verify(),/headers/);
});
test('rejects arbitrary extra rules and immutable caching for an unpinned asset',async t=>{
  const f=await fixture(t,{pinned:false});assert.equal(f.policy.added.length,0);await f.verify();
  await writeFile(f.built,authored+'\n'+f.url+'\n  Cache-Control: public, max-age=31536000, immutable\n');await assert.rejects(f.verify(),/headers/);
});
test('still rejects altered source media even if generated header bytes match the new output',async t=>{
  const f=await fixture(t);await writeFile(join(f.dist,f.url),'other-content');await assert.rejects(f.verify(),/Missing or altered public file.*audio/);
});
test('accepts generated policy without an authored file but rejects arbitrary replacement',async t=>{
  const f=await fixture(t,{headers:null});await f.verify();await writeFile(f.built,'/\n  Cache-Control: public, max-age=31536000, immutable\n');await assert.rejects(f.verify(),/headers/);
});
test('no authored or generated policy requires absence, not an arbitrary configuration file',async t=>{
  const f=await fixture(t,{headers:null,pinned:false});await f.verify();await writeFile(f.built,'/\n  Cache-Control: public, max-age=3600\n');await assert.rejects(f.verify(),/headers/);
});
test('preserves unchanged authored policy when no generated rules are eligible, including original whitespace',async t=>{
  const f=await fixture(t,{headers:'/*',pinned:false});await f.verify();await writeFile(f.built,'/*');await f.verify();
});
test('rejects a symlink in place of the generated configuration',async t=>{
  const f=await fixture(t);const target=join(f.dist,'../external-headers');await writeFile(target,await readFile(f.built));await unlink(f.built);await symlink(target,f.built);await assert.rejects(f.verify(),/headers/);
});
