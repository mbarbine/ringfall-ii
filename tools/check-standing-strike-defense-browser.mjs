import {selectDefenseCases} from './standing-strike-defense-audit.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.FRWF_AUDIT_ORIGIN??'http://127.0.0.1:4204';
const out=process.argv[2]??'test-results/standing-strike-defense';
const kind=process.env.FRWF_DEFENSE_KIND??null,batch=process.env.FRWF_DEFENSE_BATCH??'next50';
const expected=selectDefenseCases(batch,kind);
const browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM,headless:true,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
const rows=[];
try{
 await mkdir(out,{recursive:true});
 const page=await browser.newPage({viewport:{width:720,height:450}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const url=new URL('/tests/browser/standing-strike-defense-audit.html',origin);
 url.searchParams.set('batch',batch);
 if(kind)url.searchParams.set('kind',kind);
 await page.goto(url.href);
 await page.waitForFunction(()=>typeof window.captureDefenseAudit==='function',{},{timeout:60000});
 const cases=await page.evaluate(()=>window.defenseAuditCases);
 assert.deepEqual(cases,expected);
 for(const c of cases){
  const r=await page.evaluate(row=>window.captureDefenseAudit(row),c);
  assert.equal(r.move,c.move);assert.equal(r.kind,c.kind);
  assert.equal(r.type,c.type);assert.equal(r.outcome,c.outcome);
  assert.ok(c.kind==='guard'?r.loss<r.untreatedLoss:r.loss===0,JSON.stringify({move:c.move,kind:c.kind,loss:r.loss}));
  assert.ok(r.attackMm>=45&&r.receiveMm>=45,JSON.stringify({move:r.move,kind:r.kind,attack:r.attackMm,receive:r.receiveMm}));
  assert.ok(r.jpeg?.startsWith('data:image/jpeg;base64,')&&r.jpeg.length>10000);
  assert.deepEqual(errors,[]);
  rows.push(r);
  console.log(r.move,r.kind,r.type,r.outcome,r.attackMm,r.receiveMm);
 }
} finally{
 await writeFile(out+'/receipts.json',JSON.stringify(rows));
 await browser.close();
}
