// tests/build-observe.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,readFileSync,statSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('../scripts/build-observe.mjs',import.meta.url));
const invoke=(args,cwd)=>spawnSync(process.execPath,[script,...args],{cwd,encoding:'utf8'});
const fixture=t=>{const cwd=mkdtempSync(join(tmpdir(),'build-observe-'));t.after(()=>rmSync(cwd,{recursive:true,force:true}));return cwd;};
function repo(t){
  const cwd=fixture(t),git=(...args)=>{const r=spawnSync('git',args,{cwd,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
  git('init','-q');git('config','user.name','fixture');git('config','user.email','fixture@example.invalid');git('config','commit.gpgsign','false');
  writeFileSync(join(cwd,'file'),'old');git('add','.');git('commit','-qm','base');
  const base=git('rev-parse','HEAD');return {cwd,git,base};
}
const compare=(cwd,base,head)=>{const r=invoke(['compare','--base',base,'--head',head],cwd);assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);};
test('same commit is current and never certifies build reuse',t=>{const {cwd,base}=repo(t);const r=compare(cwd,base,base);assert.equal(r.action,'current');assert.equal(r.sameTree,true);assert.equal(r.buildReuse,'not-established');});
test('same tree at a later commit still identifies ancestry without authorizing reuse',t=>{const {cwd,git,base}=repo(t);git('commit','--allow-empty','-qm','metadata');const head=git('rev-parse','HEAD'),r=compare(cwd,head,base);assert.equal(r.action,'fast-forward-eligible');assert.equal(r.behind,1);assert.equal(r.sameTree,true);assert.equal(r.buildReuse,'not-established');});
test('divergence preserves unique changes even when trees match',t=>{const {cwd,git,base}=repo(t);git('commit','--allow-empty','-qm','one');const a=git('rev-parse','HEAD');git('checkout','--detach',base);git('commit','--allow-empty','-qm','two');const b=git('rev-parse','HEAD'),r=compare(cwd,a,b);assert.equal(r.ahead,1);assert.equal(r.behind,1);assert.equal(r.sameTree,true);assert.equal(r.action,'reconcile');});
test('symbolic or unknown revisions fail closed',t=>{const {cwd,base}=repo(t);for(const head of ['HEAD','a'.repeat(40)])assert.equal(invoke(['compare','--base',base,'--head',head],cwd).status,2);});
test('debug receipt records duration and status without echoing arguments',t=>{const cwd=fixture(t),receipt=join(cwd,'receipt.json'),secret='fixture-sensitive-argument';const r=invoke(['run','--stage','build','--log-level','debug','--receipt',receipt,'--',process.execPath,'-e','process.exit(0)',secret],cwd);assert.equal(r.status,0,r.stderr);assert.match(r.stderr,/BUILD_DEBUG node=/);const raw=readFileSync(receipt,'utf8'),v=JSON.parse(raw);assert.equal(v.status,'passed');assert.equal(v.exitCode,0);assert.ok(v.elapsedMs>=0);assert.ok(!(raw+r.stderr+r.stdout).includes(secret));if(process.platform!=='win32')assert.equal(statSync(receipt).mode&0o777,0o600);});
test('quiet mode still reports a failed stage and preserves its exit code',t=>{const cwd=fixture(t),r=invoke(['run','--stage','install','--log-level','quiet','--',process.execPath,'-e','process.exit(23)'],cwd);assert.equal(r.status,23);assert.match(r.stderr,/stage=install status=failed exit=23/);assert.doesNotMatch(r.stderr,/status=started/);});
test('existing receipt prevents command execution and is never replaced',t=>{const cwd=fixture(t),receipt=join(cwd,'receipt.json');writeFileSync(receipt,'original');const r=invoke(['run','--stage','build','--receipt',receipt,'--',process.execPath,'-e',"require('fs').writeFileSync('ran','yes')"],cwd);assert.equal(r.status,2);assert.equal(readFileSync(receipt,'utf8'),'original');assert.equal(existsSync(join(cwd,'ran')),false);});
test('missing executable is a failed stage, not a successful observation',t=>{const cwd=fixture(t),r=invoke(['run','--stage','build','--','missing-build-observe-fixture-command'],cwd);assert.equal(r.status,127);assert.match(r.stderr,/status=failed exit=127/);});
test('invalid stage and verbosity fail before executing',t=>{const cwd=fixture(t);for(const args of [['--stage','bad\nname'],['--stage','build','--log-level','trace']])assert.equal(invoke(['run',...args,'--',process.execPath,'-e',"require('fs').writeFileSync('ran','yes')"],cwd).status,2);assert.equal(existsSync(join(cwd,'ran')),false);});
test('shallow checkout never authorizes a fast-forward comparison',t=>{const {cwd,git,base}=repo(t);git('commit','--allow-empty','-qm','next');const head=git('rev-parse','HEAD');writeFileSync(join(cwd,'.git','shallow'),head+'\n');assert.equal(invoke(['compare','--base',head,'--head',base],cwd).status,2);});
