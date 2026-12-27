// tests/workstream-ownership.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,renameSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {compileOwnership,checkPaths,checkCommit} from '../tools/check-workstream.mjs';
const manifest=JSON.parse(readFileSync(new URL('../docs/workstreams/ownership.json',import.meta.url),'utf8'));
const route=compileOwnership(manifest).ownerFor;
test('the actual ownership contract routes shared, authority, presentation and intelligence paths exclusively',()=>{
  for(const [path,owner] of Object.entries({'package.json':'coordinator','src/main.js':'coordinator','src/replay-library.js':'coordinator','src/simulation.js':'gameplay','src/input.js':'gameplay','edge/room.js':'gameplay','src/cloth-sweep.js':'presentation','src/arena.js':'presentation','edge/admission.js':'presentation','src/cpu-brain.js':'intelligence','tools/refinement-local-driver.mjs':'intelligence','tests/standard-gamepad-reconnect.test.js':'gameplay','tests/replay-library-expiry-race.test.js':'coordinator','docs/workstreams/ownership.json':'coordinator'}))assert.equal(route(path),owner,path);
});
test('a mixed-owner change holds; empty and duplicate inventories are deterministic',()=>{
  assert.equal(checkPaths(manifest,'gameplay',[]).status,'pass');
  const r=checkPaths(manifest,'gameplay',['src/input.js','package.json','src/input.js']);
  assert.equal(r.status,'hold');assert.equal(r.files.length,2);assert.deepEqual(r.violations,[{path:'package.json',owner:'coordinator'}]);
});
test('frozen archive and heritage changes hold even for their owner',()=>{
  const r=checkPaths(manifest,'coordinator',['public/archive/old.js','heritage']);
  assert.equal(r.status,'hold');assert.deepEqual(r.violations.map(x=>x.reason),['frozen','frozen']);
  assert.equal(route('public/_headers'),'coordinator');assert.equal(route('public/pwa/icon.png'),'coordinator');
});
test('duplicate rules, duplicate branches, unknown owners and unsafe paths fail closed',()=>{
  const duplicate=structuredClone(manifest);duplicate.owners.gameplay.files.push('src/main.js');
  assert.throws(()=>compileOwnership(duplicate),/duplicate ownership selector/);
  const branch=structuredClone(manifest);branch.owners.gameplay.branch=branch.owners.presentation.branch;
  assert.throws(()=>compileOwnership(branch),/duplicate workstream/);
  assert.throws(()=>checkPaths(manifest,'other',[]),/Unknown owner/);
  for(const path of ['../src/input.js','/src/input.js','src//input.js','src/../input.js','src/.git/config','src\\input.js','src/a\n.js'])assert.throws(()=>route(path),/Invalid repository path/);
});
function repo(t){
  const cwd=mkdtempSync(join(tmpdir(),'frwf-scope-'));t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q');git('config','user.email','fixture@example.invalid');git('config','user.name','fixture');
  const put=(path,content)=>{const file=join(cwd,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,content);};
  const commit=message=>{git('add','-A');git('commit','-qm',message);return git('rev-parse','HEAD');};
  put('docs/workstreams/ownership.json',JSON.stringify(manifest));put('src/input.js','original');put('src/main.js','shared');
  const base=commit('base');return {cwd,git,put,commit,base};
}
test('real Git diff admits an owned file but not a shared-file edit',t=>{
  const f=repo(t);f.put('src/input.js','changed');const head=f.commit('owned');
  assert.equal(checkCommit({...f,owner:'gameplay',head}).status,'pass');
  f.put('src/main.js','changed');const mixed=f.commit('mixed');
  assert.deepEqual(checkCommit({...f,owner:'gameplay',head:mixed}).violations,[{path:'src/main.js',owner:'coordinator'}]);
});
test('candidate cannot rewrite base policy to authorize its own cross-owner edit',t=>{
  const f=repo(t),altered=structuredClone(manifest);altered.owners.coordinator.files=altered.owners.coordinator.files.filter(p=>p!=='src/main.js');
  f.put('docs/workstreams/ownership.json',JSON.stringify(altered));f.put('src/main.js','changed');const head=f.commit('scope rewrite');
  assert.equal(checkCommit({...f,owner:'gameplay',head}).violations.length,2);
});
test('renames count both paths and divergent or symbolic references are rejected',t=>{
  const f=repo(t);renameSync(join(f.cwd,'src/input.js'),join(f.cwd,'src/visual-input.js'));const head=f.commit('rename');
  const r=checkCommit({...f,owner:'gameplay',head});assert.equal(r.status,'hold');assert.deepEqual(r.files.map(x=>x.path),['src/input.js','src/visual-input.js']);
  f.git('checkout','--detach',f.base);f.put('src/input.js','parallel');const other=f.commit('other');
  assert.throws(()=>checkCommit({...f,base:head,owner:'gameplay',head:other}),/does not descend/);
  assert.throws(()=>checkCommit({...f,owner:'gameplay',head:'HEAD'}),/exact 40-character/);
});
