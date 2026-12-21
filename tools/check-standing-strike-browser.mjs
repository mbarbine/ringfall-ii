import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.FRWF_AUDIT_ORIGIN??'http://127.0.0.1:4204';
const output=process.argv[2]??'test-results/standing-strike-audit';
const browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM,headless:true,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
const rows=[];
try {
 await mkdir(output,{recursive:true});
 const page=await browser.newPage({viewport:{width:720,height:450}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(new URL('/tests/browser/standing-strike-audit.html',origin).href);
 await page.waitForFunction(()=>typeof window.captureStrikeAudit==='function',{},{timeout:60000});
 const cases=await page.evaluate(()=>window.strikeAuditCases);
 assert.equal(cases.length,20);
 const filter=new Set((process.env.FRWF_STRIKE_MOVES??"").split(",").filter(Boolean));
 for(const c of cases.filter(c=>!filter.size||filter.has(c.move))){
  const row=await page.evaluate(v=>window.captureStrikeAudit(v),c);
  rows.push(row);
  assert.equal(row.move,c.move);
  assert.equal(row.frames.length,3);
  if(row.receiverMode==="down")assert.ok(row.fittedOnHit,"knockdown lost impact fit on "+row.move);
  assert.ok(row.attackMm>=55,`No attack articulation for ${row.move}: ${row.attackMm} mm`);
  assert.ok(row.receiveMm>=45,`No receiver articulation for ${row.move}: ${row.receiveMm} mm`);
  assert.equal(new Set(row.frames.map(f=>f.jpeg)).size,3);
  assert.ok(row.frames.every(f=>f.jpeg.length>10000),'blank or incomplete browser frame');
  assert.deepEqual(errors,[]);
  console.log(row.move,row.attackMm,row.receiveMm);
 }
}finally{
 await writeFile(output+'/receipts.json',JSON.stringify(rows));
 await browser.close();
}
