// tests/confirm-cloudflare.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {verifyFastRollout,fastOrigin} from "../tools/confirm-cloudflare.mjs";

const main="/assets/index-AZ_01bcd.js",show="/assets/exhibition-Ab_c0123.js",
  shared="/assets/shared-ZX12_0ab.js",css="/assets/index-10abcdef.css";
const mainHtml=`<link rel="modulepreload" crossorigin href="${shared}"><link href="${css}" rel="stylesheet">
  <script crossorigin type="module" src="${main}"></script>`;
const showHtml=`<script src='${show}' type='module'></script><link rel='modulepreload' href='${shared}'>`;
const workerVersion="11111111-2222-3333-4444-555555555555",version="0.5.1",rules=39;
const modules={[main]:"console.log(1)",[show]:"console.log(2)",[shared]:"export const n=1;"};

function fixture(overrides={}) {
  const calls=[];
  const fetchImpl=async (url,options)=>{
    calls.push(url.href);
    assert.equal(options.cache,"no-store");
    assert.equal(options.redirect,"manual");
    const path=url.pathname;
    if (path==="/api/release")
      return Response.json(overrides.release??{workerVersion,version,rules,builtAt:"2026-12-25T00:00:00.000Z"},
        {headers:{"cache-control":"no-store"}});
    if (path==="/" || path==="/exhibition.html")
      return new Response(path==="/"?mainHtml:showHtml,{headers:{"content-type":"text/html"}});
    if (Object.hasOwn(modules,path)) {
      const module=overrides.modules?.[path];
      if (module?.status) return new Response("missing",{status:module.status});
      return new Response(modules[path],
        {headers:{"content-type":module?.type??"text/javascript"}});
    }
    return new Response("missing",{status:404});
  };
  return {calls,options:{workerVersion,version,rules,fetchImpl}};
}

test("fast confirmation verifies release metadata and every entry module on workers.dev",async ()=>{
  const {options,calls}=fixture();
  const receipt=await verifyFastRollout(options);
  assert.equal(receipt.origin,fastOrigin);
  assert.equal(receipt.workerVersion,workerVersion);
  assert.equal(receipt.version,version);
  assert.equal(receipt.rules,rules);
  assert.deepEqual(receipt.entries,["/","/exhibition.html"]);
  assert.deepEqual(receipt.modules,[main,show,shared].sort());
  assert.ok(calls.length>0);
});

test("fast confirmation never contacts the custom domain",async ()=>{
  const {options,calls}=fixture();
  await verifyFastRollout(options);
  assert.ok(calls.every(href=>new URL(href).origin===fastOrigin));
  assert.ok(!calls.some(href=>href.includes("frwf2.ja1.io")));
});

test("fast confirmation fails when an entry module is missing",async ()=>{
  const {options}=fixture({modules:{[shared]:{status:404}}});
  await assert.rejects(verifyFastRollout(options),new RegExp(shared.replaceAll("/","\\/")+" HTTP 404"));
});

test("fast confirmation fails when an entry module is served as HTML",async ()=>{
  const {options}=fixture({modules:{[main]:{type:"text/html"}}});
  await assert.rejects(verifyFastRollout(options),/Unexpected content type/);
});

test("fast confirmation fails when the live Worker is not the requested release",async ()=>{
  const {options}=fixture({release:{workerVersion:"99999999-8888-7777-6666-555555555555",version,rules}});
  await assert.rejects(verifyFastRollout(options),/not the requested release/);
});

test("fast confirmation fails when release metadata is cacheable",async ()=>{
  const {options}=fixture();
  const fetchImpl=options.fetchImpl;
  options.fetchImpl=(url,opt)=>url.pathname==="/api/release"
    ? Response.json({workerVersion,version,rules})
    : fetchImpl(url,opt);
  await assert.rejects(verifyFastRollout(options),/not marked no-store/);
});
