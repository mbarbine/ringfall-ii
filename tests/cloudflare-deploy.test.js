// tests/cloudflare-deploy.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";

const script=fileURLToPath(new URL("../cloudflare-deploy.sh",import.meta.url));
const account="f1ac50e4b31352abecc790ae1cde443a";
const token="fixture-token-never-log";
const version="00000000-1111-2222-3333-444444444444";
const fastPhases=["version","install","build","inventory","deploy","confirm"];
const supported={skip:process.platform==="win32"?"The deployment wrapper requires Bash on a POSIX host.":false};

// All process boundaries are replaced so these contracts cannot install or publish.
const stub=`#!${process.execPath}\n`+String.raw`
const {appendFileSync,existsSync,mkdirSync,readFileSync,writeFileSync}=require("node:fs");
const {basename,dirname,join}=require("node:path");
const command=basename(process.argv[1]),args=process.argv.slice(2);
// Metadata-only probes are separate from the actual deployment phases.
if((command==="node"&&(args[0]==="--version"||args[0]==="-p"))||(command==="npm"&&args[0]==="--version")) {
  console.log("24.11.1");process.exit(0);
}
let phase="unexpected";
if(command==="npm") {
  if(args[0]==="ci")phase="install";
  else if(args[0]==="test")phase="acceptance";
  else if(args[0]==="run")phase=({"verify:art":"art","verify:archive":"archive","build":"build"})[args[1]]||phase;
} else if(command==="node") {
  if(args[0]==="-e"&&args[1].includes("process.versions.node"))phase="version";
  else if(args[0]==="--input-type=module"&&args[2].includes("readDeploymentAssets"))phase="inventory";
  else if(args[0]==="tests/rooms.integration.mjs")phase="rooms";
  else if(args[0]==="tools/confirm-cloudflare.mjs")phase="confirm";
} else if(command==="wrangler")phase="deploy";
appendFileSync(process.env.DEPLOY_FIXTURE_EVENTS,JSON.stringify({
  phase,args,cwd:process.cwd(),locked:existsSync(".frwf-checkout.lock"),
  token:!!process.env.CLOUDFLARE_API_TOKEN,account:process.env.CLOUDFLARE_ACCOUNT_ID??null,
  key:!!process.env.CLOUDFLARE_API_KEY,email:!!process.env.CLOUDFLARE_EMAIL,
  apiBase:process.env.CLOUDFLARE_API_BASE_URL??null,
  wranglerEnv:process.env.WRANGLER_ENV??null,cloudflareEnv:process.env.CLOUDFLARE_ENV??null,
  ci:process.env.CI,metrics:process.env.WRANGLER_SEND_METRICS,dotenv:process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV,
  suiteLock:process.env.FRWF_DEPLOY_LOCK??null
})+"\n");
if(phase==="unexpected")process.exit(90);
if(process.env.DEPLOY_FIXTURE_FAIL===phase)process.exit(23);
if(phase==="build") {
  const files=["index.html","exhibition.html","sw.js","pwa-assets.json","manifest.webmanifest","offline.html",
    "assets/fixture.txt","characters/fixture.txt","portraits/fixture.txt","kit/fixture.txt","audio/fixture.txt"];
  for(const name of files) {
    const path=join("dist",name);
    if(path===process.env.DEPLOY_FIXTURE_MISSING)continue;
    mkdirSync(dirname(path),{recursive:true});
    writeFileSync(path,path===process.env.DEPLOY_FIXTURE_EMPTY?"":"local fixture output\n");
  }
}
if(phase==="deploy")console.log("Current Version ID: 00000000-1111-2222-3333-444444444444");
if(phase==="confirm") {
  if(!readFileSync(args[1],"utf8").includes("Current Version ID: 00000000-1111-2222-3333-444444444444"))process.exit(91);
  console.log("Local confirmation fixture received deployment log.");
}
`;

function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),"frwf deploy-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const entry=join(dir,"cloudflare-deploy.sh"),events=join(dir,"events.jsonl"),temp=join(dir,"tmp");
  copyFileSync(script,entry);
  mkdirSync(temp);
  for(const path of ["bin/node","bin/npm","node_modules/.bin/wrangler"]) {
    const target=join(dir,path);
    mkdirSync(dirname(target),{recursive:true});
    writeFileSync(target,stub,{mode:0o755});
  }
  return {
    dir,temp,
    run(args=[],overrides={}) {
      const result=spawnSync("bash",[entry,...args],{
        // A different working directory also checks the wrapper's own checkout selection.
        cwd:temp,encoding:"utf8",timeout:20000,
        env:{...process.env,PATH:join(dir,"bin")+":"+process.env.PATH,TMPDIR:temp,
          DEPLOY_FIXTURE_EVENTS:events,DEPLOY_FIXTURE_FAIL:"",DEPLOY_FIXTURE_MISSING:"",DEPLOY_FIXTURE_EMPTY:"",
          CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account,
          CLOUDFLARE_API_KEY:"fixture-legacy-key",CLOUDFLARE_EMAIL:"fixture@example.invalid",
          CLOUDFLARE_API_BASE_URL:"https://fixture.invalid",WRANGLER_ENV:"preview",CLOUDFLARE_ENV:"preview",
          FRWF_DEPLOY_LOCK:"",...overrides}
      });
      assert.ifError(result.error);
      assert.equal(result.signal,null);
      assert.ok(!(result.stdout+result.stderr).includes(token),"deploy token must never be printed");
      return {...result,events:existsSync(events)?readFileSync(events,"utf8").trim().split("\n").map(JSON.parse):[]};
    }
  };
}

function assertClean({dir,temp}) {
  assert.equal(existsSync(join(dir,".frwf-checkout.lock")),false,"owned checkout lock must be released");
  assert.deepEqual(readdirSync(temp),[],"temporary deploy logs must be removed");
}

function assertPhases(result,phases,status=0) {
  assert.equal(result.status,status,result.stderr);
  assert.deepEqual(result.events.map(event=>event.phase),phases);
}

test("fast mode builds, inventories and confirms production without acceptance tests",supported,t=>{
  const f=fixture(t),result=f.run(["--fast"]);
  assertPhases(result,fastPhases);
  assert.equal(statSync(script).mode&0o111,0o111,"the deploy script must stay executable");
  const byPhase=Object.fromEntries(result.events.map(event=>[event.phase,event]));
  assert.deepEqual(byPhase.install.args,["ci","--include=dev","--no-audit","--no-fund"]);
  assert.deepEqual(byPhase.build.args,["run","build"]);
  assert.match(byPhase.inventory.args[2],/readDeploymentAssets\("dist","public"\)/);
  assert.deepEqual(byPhase.deploy.args,["deploy","--config","wrangler.jsonc","--env",""]);
  assert.deepEqual(byPhase.confirm.args,["tools/confirm-cloudflare.mjs",byPhase.confirm.args[1],"fast"]);
  assert.match(result.stdout,/Acceptance checks: skipped \(fast; run locally before deployment\)/);
  assert.match(result.stdout,new RegExp(version));
  for(const event of result.events) {
    assert.equal(event.cwd,f.dir);
    assert.equal(event.locked,event.phase!=="version");
    assert.equal(event.key,false);
    assert.equal(event.email,false);
    assert.equal(event.apiBase,null);
    assert.equal(event.wranglerEnv,null);
    assert.equal(event.cloudflareEnv,null);
    assert.equal(event.ci,"1");
    assert.equal(event.metrics,"false");
    assert.equal(event.dotenv,"false");
  }
  for(const phase of ["install","build","inventory","confirm"]) {
    assert.equal(byPhase[phase].token,false,phase+" must not receive deployment credentials");
    assert.equal(byPhase[phase].account,null);
  }
  assert.equal(byPhase.deploy.token,true);
  assert.equal(byPhase.deploy.account,account);
  assertClean(f);
});

test("default mode retains the complete local acceptance sequence and shared lock",supported,t=>{
  const f=fixture(t),result=f.run();
  assertPhases(result,["version","install","art","archive","acceptance","build","rooms","inventory","deploy","confirm"]);
  assert.equal(result.events.find(event=>event.phase==="acceptance").suiteLock,"held");
  for(const event of result.events.filter(event=>["art","archive","acceptance","rooms"].includes(event.phase))) {
    assert.equal(event.token,false);
    assert.equal(event.account,null);
    assert.equal(event.locked,true);
  }
  assert.equal(result.events.at(-1).args.at(-1),"full");
  assertClean(f);
});

test("legacy skip-tests preserves its confirmation mode and stored-login deployment",supported,t=>{
  const f=fixture(t),result=f.run(["--skip-tests"],{CLOUDFLARE_API_TOKEN:"",CLOUDFLARE_ACCOUNT_ID:""});
  assertPhases(result,fastPhases);
  const deploy=result.events.find(event=>event.phase==="deploy");
  assert.equal(deploy.token,false);
  assert.equal(deploy.account,account);
  assert.equal(result.events.at(-1).args.at(-1),"skip-tests");
  assertClean(f);
});

test("fast dry-run still builds and inventories but bundles without credentials or live confirmation",supported,t=>{
  const f=fixture(t),result=f.run(["--fast","--dry-run"]);
  assertPhases(result,fastPhases.slice(0,-1));
  const deploy=result.events.at(-1);
  assert.deepEqual(deploy.args,["deploy","--config","wrangler.jsonc","--env","","--dry-run"]);
  assert.equal(deploy.token,false);
  assert.equal(deploy.account,null);
  assertClean(f);
});

test("help, unknown arguments and conflicting modes stop before installation",supported,async t=>{
  for(const [args,status] of [[["--help"],0],[["-h"],0],[["--unknown"],2],[["--fast","--skip-tests"],2],[["--skip-tests","--fast"],2]]) {
    await t.test(args.join(" "),t=>{
      const f=fixture(t),result=f.run(args);
      assertPhases(result,[],status);
      if(status===0) {
        assert.match(result.stdout,/stored login/);
        assert.match(result.stdout,/CLOUDFLARE_API_TOKEN/);
        assert.match(result.stdout,/Build and deploy only/);
      }
      assertClean(f);
    });
  }
});

test("account conflicts and an occupied checkout cannot start deployment work",supported,async t=>{
  await t.test("conflicting account",t=>{
    const f=fixture(t),result=f.run(["--fast"],{CLOUDFLARE_ACCOUNT_ID:"another-account"});
    assertPhases(result,[],1);
    assert.match(result.stderr,/different account/);
    assertClean(f);
  });
  await t.test("existing lock remains owned by its original process",t=>{
    const f=fixture(t),lock=join(f.dir,".frwf-checkout.lock");
    mkdirSync(lock);
    writeFileSync(join(lock,"owner"),"other-process");
    const result=f.run(["--fast"]);
    assertPhases(result,["version"],1);
    assert.match(result.stderr,/Cannot lock checkout/);
    assert.equal(readFileSync(join(lock,"owner"),"utf8"),"other-process");
    assert.deepEqual(readdirSync(f.temp),[]);
  });
});

test("failure at each deployment boundary stops later stages and releases owned resources",supported,async t=>{
  for(const phase of fastPhases.slice(1)) {
    await t.test(phase,t=>{
      const f=fixture(t),result=f.run(["--fast"],{DEPLOY_FIXTURE_FAIL:phase});
      assertPhases(result,fastPhases.slice(0,fastPhases.indexOf(phase)+1),23);
      assertClean(f);
    });
  }
});

test("missing entry or PWA build outputs cannot reach inventory or Wrangler",supported,async t=>{
  for(const path of ["dist/exhibition.html","dist/sw.js","dist/pwa-assets.json","dist/manifest.webmanifest","dist/offline.html"]) {
    await t.test(path,t=>{
      const f=fixture(t),result=f.run(["--fast"],{DEPLOY_FIXTURE_MISSING:path});
      assertPhases(result,["version","install","build"],1);
      assert.ok(result.stderr.includes("Missing build output "+path));
      assertClean(f);
    });
  }
  await t.test("empty generated worker",t=>{
    const f=fixture(t),result=f.run(["--fast"],{DEPLOY_FIXTURE_EMPTY:"dist/sw.js"});
    assertPhases(result,["version","install","build"],1);
    assert.match(result.stderr,/Missing build output dist\/sw.js/);
    assertClean(f);
  });
});
