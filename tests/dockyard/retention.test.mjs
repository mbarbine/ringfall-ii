import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,lstat,link,symlink,unlink,rm,writeFile,readFile} from 'node:fs/promises';
import {fresh,save} from '../../tools/dockyard/workspace.mjs';
import {retire,sealJob} from '../../tools/dockyard/retention.mjs';

async function synthetic(t){
  const root=await mkdtemp(join(tmpdir(),'frwf-export-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const dir=await fresh(join(root,'job'));
  await save(join(root,'input.mp4'),'never eligible');
  await save(join(dir,'take.frwm'),'temporary test take');
  await save(join(dir,'review.json'),'{}');
  return {dir,root,end:new Date(Date.now()+120000).toISOString()};
}

test('a withdrawn private export can retire before expiry only with its exact seal',async t=>{
  const {dir,root,end}=await synthetic(t);
  const seal=await sealJob(dir,'camera',end);
  const preview=await retire(dir);
  assert.equal(preview.seal,seal);
  assert.equal(preview.removed,false);
  assert.equal(preview.expired,false);
  assert.deepEqual(preview.files,['review.json','take.frwm']);
  await assert.rejects(retire(dir,'0'.repeat(64)),/digest/);
  assert.equal((await retire(dir,seal)).removed,true);
  await assert.rejects(lstat(dir),{code:'ENOENT'});
  assert.equal(await readFile(join(root,'input.mp4'),'utf8'),'never eligible');
});

test('unknown content, links, invalid expiry or modified exports hold cleanup',async t=>{
  const {dir,root,end}=await synthetic(t);
  await assert.rejects(sealJob(dir,'camera',new Date(0).toISOString()),/deadline/);
  const foreign=join(dir,'calibration-0.mp4');
  for(const create of [symlink,link]){
    await create(join(root,'input.mp4'),foreign);
    await assert.rejects(sealJob(dir,'camera',end),/regular/);
    await unlink(foreign);
  }
  const seal=await sealJob(dir,'camera',end);
  const other=join(dir,'source.mov');
  await save(other,'never eligible');
  await assert.rejects(retire(dir,seal),/Unexpected/);
  await unlink(other);
  await writeFile(join(dir,'take.frwm'),'unexpected');
  await assert.rejects(retire(dir,seal),/differs/);
  assert.equal(await readFile(join(dir,'review.json'),'utf8'),'{}');
});
