import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {collectQualificationBaseline,qualifySourceRange} from "../tools/qualification-baseline.mjs";

const cli=fileURLToPath(new URL("../tools/qualification-baseline.mjs",import.meta.url));
function fixture(t) {
  const cwd=mkdtempSync(join(tmpdir(),"ringfall-qualification-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
  git("init","--initial-branch=main");git("config","user.name","Fixture");git("config","user.email","fixture@example.invalid");
  const put=(path,data)=>{
    const file=join(cwd,path);
    mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data);
  };
  const commit=label=>{git("add","--all","--","src","preservation","public","package.json");git("commit","-m",label);return git("rev-parse","HEAD");};
  put("src/legacy/rules38/src/simulation.js","fixed");
  put("preservation/source-tree.tsv","pinned");
  put("src/simulation.js","authority");
  put("public/venue/灯\tlight.glb","art");
  put("package.json","{}");
  const parent=commit("baseline files");
  git("update-index","--add","--cacheinfo","160000,"+parent+",heritage");
  git("commit","-m","pin heritage");
  const baseline=git("rev-parse","HEAD");
  return {cwd,git,put,commit,baseline};
}

test("inventory ties committed file modes, gitlinks and Unicode/tab paths to an exact revision",t=>{
  const {cwd,put,baseline}=fixture(t);
  const inventory=collectQualificationBaseline(cwd,baseline);
  assert.equal(inventory.groups.frozenReplay.count,3);
  assert.equal(inventory.groups.replayRuntime.count,1);
  assert.equal(inventory.groups.publicAssets.blobBytes,3);
  assert.equal(inventory.entries.find(row=>row.path==="heritage")?.type,"commit");
  assert.equal(inventory.entries.find(row=>row.path==="heritage")?.bytes,null);
  assert.equal(inventory.entries.find(row=>row.path.startsWith("public/"))?.path,"public/venue/灯\tlight.glb");
  put("src/legacy/rules38/src/simulation.js","dirty but not qualifying");
  put("public/venue/untracked.glb","untracked but not qualifying");
  assert.deepEqual(collectQualificationBaseline(cwd,baseline),inventory);
  assert.throws(()=>collectQualificationBaseline(cwd,"HEAD"),/full lowercase/);
  assert.throws(()=>collectQualificationBaseline(cwd,inventory.tree),/identify a commit/);
});

test("new preservation and live assets are inventoried without changing old frozen objects",t=>{
  const {cwd,put,commit,baseline}=fixture(t);
  put("src/legacy/rules39/src/simulation.js","new authority snapshot");
  put("public/venue/fresh.glb","fresh");
  put("src/simulation.js","runtime edit");
  const candidate=commit("new files");
  const result=qualifySourceRange(cwd,baseline,candidate);
  assert.equal(result.passesSourceGuard,true);
  assert.deepEqual(result.frozenDrift,[]);
  assert.equal(result.candidate.groups.frozenReplay.count,4);
  assert.notEqual(result.baseline.digest,result.candidate.digest);
  assert.deepEqual(result.changes.map(c=>[c.path,c.status]),[
    ["public/venue/fresh.glb","added"],["src/legacy/rules39/src/simulation.js","added"],["src/simulation.js","modified"]
  ]);
});

test("frozen file content changes, mode changes and deletions are distinct actionable drift",t=>{
  const {cwd,git,put,baseline}=fixture(t);
  put("src/legacy/rules38/src/simulation.js","silently rewritten");
  git("add","src/legacy/rules38/src/simulation.js");
  git("update-index","--chmod=+x","preservation/source-tree.tsv");
  git("update-index","--force-remove","heritage");
  git("commit","-m","break archive pin");
  const candidate=git("rev-parse","HEAD");
  const result=qualifySourceRange(cwd,baseline,candidate);
  assert.equal(result.passesSourceGuard,false);
  assert.deepEqual(result.frozenDrift.map(c=>[c.path,c.status]),[
    ["heritage","removed"],["preservation/source-tree.tsv","modified"],["src/legacy/rules38/src/simulation.js","modified"]
  ]);
  assert.deepEqual(result.frozenDrift[1].before.objectId,result.frozenDrift[1].after.objectId);
  assert.equal(result.frozenDrift[1].after.mode,"100755");
  const run=spawnSync(process.execPath,[cli,"--baseline",baseline,"--candidate",candidate,"--guard"],{cwd,encoding:"utf8"});
  assert.equal(run.status,1,run.stderr);
  assert.equal(JSON.parse(run.stdout).candidate.revision,candidate);
});

test("does not qualify a revision that is outside the baseline ancestry",t=>{
  const {cwd,git,baseline}=fixture(t);
  const candidate=git("rev-parse","HEAD^");
  const result=qualifySourceRange(cwd,baseline,candidate);
  assert.equal(result.guards.descendsFromBaseline,false);
  assert.equal(result.passesSourceGuard,false);
});
