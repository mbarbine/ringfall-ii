import {selectNamedChains,chainWindows} from './standing-strike-chain-audit.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.FRWF_AUDIT_ORIGIN??'http://127.0.0.1:4204',out=process.argv[2]??'test-results/standing-strike-chains';
const batch=process.env.FRWF_COMBO_BATCH??'next50',expected=selectNamedChains(batch);
const recorded=process.env.FRWF_CHAIN_SOURCE==='recorded';
const browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM,headless:true,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
const rows=[];
try {
 await mkdir(out,{recursive:true});
 const page=await browser.newPage({viewport:{width:720,height:450}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const url=new URL('/tests/browser/standing-strike-chain-audit.html',origin);url.searchParams.set('batch',batch);
 if(recorded){
  url.searchParams.set('source','recorded');
  const chains=[...chainWindows(expected)].map(([id,frames])=>[id,[...frames]]);
  await page.route('**/__standing-strike-chain-proof.json',r=>r.fulfill({
   contentType:'application/json',body:JSON.stringify({batch,chains})
  }));
 }
 await page.goto(url.href);
 await page.waitForFunction(()=>typeof window.captureMoveChain==='function',{},{timeout:60000});
 const ids=await page.evaluate(()=>window.namedMoveChains);
 assert.deepEqual(ids,expected.map(c=>c.id));
 assert.ok(ids.length);
 for(const id of ids){
  const r=await page.evaluate(id=>window.captureMoveChain(id),id);
  assert.equal(r.source,recorded?'recorded':'browser-engine');
  assert.equal(r.steps.map(s=>s.key).join(''),r.code);
  assert.equal(r.steps.at(-1)?.t,r.t);
  assert.equal(new Set(r.steps.map(s=>s.instance)).size,r.steps.length);
  for(const s of r.steps){
   assert.ok(s.attackMm>=45&&s.receiveMm>=35,JSON.stringify({...s,jpeg:undefined,chain:r.combo}));
   assert.ok(s.jpeg?.length>10000&&s.loss>0);
  }
  assert.deepEqual(errors,[]);
  rows.push(r);
  console.log(r.seed,r.code,r.combo,r.steps.map(s=>s.move).join(' → '));
 }
} finally{
 await writeFile(out+'/receipts.json',JSON.stringify(rows));
 await browser.close();
}
