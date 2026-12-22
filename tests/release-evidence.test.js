import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, mkdir, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {verifyDeployment,entryAssets,qualifyRollout,readReleaseAssets} from "../tools/release-evidence.mjs";

const main="/assets/index-AZ_01bcd.js",show="/assets/exhibition-Ab_c0123.js",
  shared="/assets/shared-ZX12_0ab.js",css="/assets/index-10abcdef.css";
const mainHtml=`<link rel="modulepreload" crossorigin href="${shared}"><link href="${css}" rel="stylesheet">
  <script crossorigin type="module" src="${main}"></script>`;
const showHtml=`<script src='${show}' type='module'></script><link rel='modulepreload' href='${shared}'>`;
const files={
  [main]:"console.log(1)",[show]:"console.log(2)",[shared]:"export const n=1;",[css]:"a{color:red}"
};
const site="https://frwf2.ja1.io", workerVersion="11111111-2222-3333-4444-555555555555",version="0.5.1",rules=39;
async function fixture(t) {
  const dist=await mkdtemp(join(tmpdir(),"frwf-release-"));
  t.after(()=>rm(dist,{recursive:true,force:true}));
  await mkdir(join(dist,"assets"));
  await Promise.all(Object.entries({...files,"/index.html":mainHtml,"/exhibition.html":showHtml})
    .map(([path,content])=>writeFile(join(dist,path.slice(1)),content)));
  const manifest=await readReleaseAssets(dist);
  const paths=[];
  const fetchImpl=async (url,options)=>{
    const path=url.pathname;
    paths.push(path);
    assert.equal(url.origin,site);
    assert.equal(options.redirect,"manual");
    assert.equal(options.cache,"no-store");
    if (path==="/api/release")return Response.json({workerVersion,version,rules},{headers:{"cache-control":"no-store"}});
    if (path==="/" || path==="/exhibition.html")return new Response(path==="/"?mainHtml:showHtml);
    return new Response(files[path],{headers:{"content-type":path.endsWith(".css")?"text/css":"text/javascript"}});
  };
  return {options:{site,workerVersion,version,rules,manifest,fetchImpl},paths};
}

test("discovers browser modules, shared preload and CSS without treating comments as assets",()=>{
  const html=mainHtml+'<!--<script type="module" src="/assets/old-invalid.js"></script>-->';
  assert.deepEqual(entryAssets(html,"/"),[main,css,shared].sort());
  assert.throws(()=>entryAssets(mainHtml.replace(main,"/assets/old.js"),"/"),/Unversioned/);
  assert.throws(()=>entryAssets('<script type="module" src="https://example.com/index.js"></script>',"/"),/Missing/);
});

test("receipts pin every referenced asset, fetching shared modules only once",async(t)=>{
  const {options,paths}=await fixture(t);
  const receipt=await qualifyRollout(options);
  assert.deepEqual(receipt.entries,["/","/exhibition.html"]);
  assert.equal(receipt.assets.length,4);
  assert.equal(paths.filter(path=>path===shared).length,1);
  assert.deepEqual(paths.filter(path=>path==="/api/release"),["/api/release","/api/release"]);
  assert.equal(paths[0],"/api/release");
  assert.equal(paths.at(-1),"/api/release");
  assert.equal(receipt.origin,site);
  assert.match(receipt.entryAssetDigest,/^[a-f0-9]{64}$/);
  assert.match(receipt.assets.find(a=>a.path===shared)?.sha256,/^[a-f0-9]{64}$/);
});

test("rejects a stale worker without claiming its otherwise-correct assets",async(t)=>{
  const {options,paths}=await fixture(t);
  const fetchImpl=options.fetchImpl;
  options.fetchImpl=(url,opt)=>url.pathname==="/api/release"
    ? Response.json({workerVersion:"another version",version,rules},{headers:{"cache-control":"no-store"}})
    : fetchImpl(url,opt);
  await assert.rejects(qualifyRollout(options),/not the requested release/);
  assert.deepEqual(paths,[]);
});

test("rejects a mixed HTML rollout including a stale shared preload",async(t)=>{
  const {options}=await fixture(t);
  const fetchImpl=options.fetchImpl;
  options.fetchImpl=(url,opt)=>url.pathname==="/exhibition.html"
    ? new Response(showHtml.replace(shared,"/assets/shared-ZX12_0ac.js"))
    : fetchImpl(url,opt);
  await assert.rejects(qualifyRollout(options),/Entry assets do not match.*exhibition/);
});

test("rejects stale bytes at the correct hashed path and MIME, even at the same size",async(t)=>{
  const {options}=await fixture(t);
  const fetchImpl=options.fetchImpl;
  options.fetchImpl=(url,opt)=>url.pathname===shared
    ? new Response(files[shared].replace("n=1","n=2"),{headers:{"content-type":"text/javascript"}})
    : fetchImpl(url,opt);
  await assert.rejects(qualifyRollout(options),/Asset digest mismatch/);
});

test("rejects cacheable release metadata and a non-JavaScript fallback separately",async(t)=>{
  const {options}=await fixture(t);
  const fetchImpl=options.fetchImpl;
  options.fetchImpl=(url,opt)=>url.pathname==="/api/release"
    ? Response.json({workerVersion,version,rules},{headers:{"cache-control":"public, max-age=300"}})
    : fetchImpl(url,opt);
  await assert.rejects(qualifyRollout(options),/not marked no-store/);
  options.fetchImpl=(url,opt)=>url.pathname===main
    ? new Response("<html>not a bundle</html>",{headers:{"content-type":"text/html"}})
    : fetchImpl(url,opt);
  await assert.rejects(qualifyRollout(options),/Unexpected content type/);
});

test("accepts the known Cloudflare HTML canonicalization, but never follows a cross-origin redirect",async(t)=>{
  const {options}=await fixture(t);
  const fetchImpl=options.fetchImpl;
  let destination="/exhibition";
  options.fetchImpl=(url,opt)=>url.pathname==="/exhibition.html"
    ? new Response(null,{status:307,headers:{location:destination}})
    : url.pathname==="/exhibition" ? new Response(showHtml) : fetchImpl(url,opt);
  assert.equal((await qualifyRollout(options)).assets.length,4);
  destination="https://example.com/exhibition";
  await assert.rejects(qualifyRollout(options),/Unexpected exhibition redirect/);
});

test("rejects a worker rollout or rollback while old assets remain available",async(t)=>{
  const {options}=await fixture(t);
  const fetchImpl=options.fetchImpl;
  let reads=0;
  options.fetchImpl=(url,opt)=>url.pathname==="/api/release" && ++reads===2
    ? Response.json({workerVersion:"a different release",version,rules},{headers:{"cache-control":"no-store"}})
    : fetchImpl(url,opt);
  await assert.rejects(qualifyRollout(options),/Release metadata changed/);
  assert.equal(reads,2);
});

test("rejects changing build timestamps and produces a stable digest for the same entry assets",async(t)=>{
  const {options}=await fixture(t);
  const fetchImpl=options.fetchImpl;
  let builtAt="2026-12-18T21:00:00Z";
  options.fetchImpl=(url,opt)=>url.pathname==="/api/release"
    ? Response.json({workerVersion,version,rules,builtAt},{headers:{"cache-control":"no-store"}})
    : fetchImpl(url,opt);
  const first=await qualifyRollout(options);
  assert.equal(first.builtAt,builtAt);
  const reversed=new Map([...options.manifest.assets].reverse());
  const second=await qualifyRollout({...options,manifest:{...options.manifest,assets:reversed}});
  assert.equal(first.entryAssetDigest,second.entryAssetDigest);
  const stableFetch=options.fetchImpl;
  options.fetchImpl=(url,opt)=>{
    if (url.pathname===main) builtAt="2026-12-18T21:30:00Z";
    return stableFetch(url,opt);
  };
  await assert.rejects(qualifyRollout(options),/Release metadata changed/);
});

test("fast challenge fallback rechecks the entire production Worker and reports the domain gap",async t=>{
  const {options,paths}=await fixture(t);
  const serve=options.fetchImpl;
  const worker="https://plathorm-frwf-2.phear.workers.dev";
  options.fetchImpl=(url,opt)=>{
    if (url.origin===site && url.pathname==="/")
      return new Response(null,{status:403,headers:{"cf-mitigated":"challenge"}});
    if (paths.length) assert.equal(url.origin,worker);
    return serve(new URL(url.pathname,site),opt);
  };
  await assert.rejects(verifyDeployment(options,"full"),/Cloudflare challenge/);
  paths.length=0;
  const result=await verifyDeployment(options,"fast");
  assert.equal(result.origin,worker);
  assert.equal(result.customDomainStatus,"unverified");
  assert.equal(result.assets.length,4);
  assert.equal(paths.filter(p=>p==="/api/release").length,3);
  paths.length=0;
  await assert.rejects(verifyDeployment({...options,fetchImpl:(url,opt)=>
    url.origin===worker ? Response.json({},{headers:{"cache-control":"no-store"}}) : options.fetchImpl(url,opt)
  },"fast"),/not the requested release/);
});

test("ordinary denials never switch origins",async t=>{
  const {options}=await fixture(t);
  options.fetchImpl=url=>{
    assert.equal(url.origin,site);
    return new Response(null,{status:403});
  };
  await assert.rejects(verifyDeployment(options,"fast"),/HTTP 403/);
});
