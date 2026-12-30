// tests/refinement-video-pipeline/runtime-source-boundary.test.mjs — Reject aliased source paths even when bytes match.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {link,mkdir,mkdtemp,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifySourceClosure} from '../../tools/refinement-video/runtime-adapter.mjs';

const bytes=Buffer.from('export const fixture = true;\n');
const gitBlob=createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const roots=['src/simulation.js','src/match-telemetry.js'];
async function fixture(t,kind){
  const base=await mkdtemp(join(tmpdir(),'frwf2-source-boundary-'));
  t.after(()=>rm(base,{recursive:true,force:true}));
  const root=join(base,'checkout'),outside=join(base,'outside');
  await mkdir(root);await mkdir(outside);
  await writeFile(join(outside,'simulation.js'),bytes);
  await writeFile(join(outside,'match-telemetry.js'),bytes);
  if(kind==='directory')await symlink(outside,join(root,'src'),'dir');
  else{
    await mkdir(join(root,'src'));
    const target=join(root,roots[0]);
    if(kind==='leaf')await symlink(join(outside,'simulation.js'),target);
    else if(kind==='hardlink')await link(join(outside,'simulation.js'),target);
    else await writeFile(target,bytes);
    await writeFile(join(root,roots[1]),bytes);
  }
  const manifest=join(base,'manifest.json');
  await writeFile(manifest,JSON.stringify({schema:'frwf2.exact-source-runtime-fixture.v1',revision:'a'.repeat(40),tree:'b'.repeat(40),roots,modules:roots.map(path=>({path,gitBlob}))}));
  return {root,manifest};
}
for(const kind of ['leaf','directory','hardlink'])test(`rejects ${kind} aliases despite identical Git blob bytes`,async t=>{
  const {root,manifest}=await fixture(t,kind);
  await assert.rejects(verifySourceClosure(root,manifest),/regular unaliased source|symbolic link/i);
});
test('ordinary pinned regular files still verify exactly',async t=>{
  const {root,manifest}=await fixture(t,'regular');
  const verified=await verifySourceClosure(root,manifest);
  assert.equal(verified.verifiedModules,2);
  assert.deepEqual(verified.modules,roots.map(path=>({path,gitBlob,bytes:bytes.length})));
});
