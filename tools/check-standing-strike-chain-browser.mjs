import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.FRWF_AUDIT_ORIGIN??'http://127.0.0.1:4204',out=process.argv[2]??'test-results/standing-strike-chains';
const browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM,headless:true,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
const rows=[];
try {
 await mkdir(out,{recursive:true});
 const page=await browser.newPage({viewport:{width:720,height:450}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(new URL('/tests/browser/standing-strike-chain-audit.html',origin).href);
 await page.waitForFunction(()=>typeof window.captureMoveChain==='function',{},{timeout:60000});
 const ids=await page.evaluate(()=>window.namedMoveChains);
 assert.equal(ids.length,12);
 for(const id of ids){
  const r=await page.evaluate(id=>window.captureMoveChain(id),id);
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
