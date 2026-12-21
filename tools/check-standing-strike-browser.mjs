import {firstStrikeCases} from './standing-strike-audit.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.FRWF_AUDIT_ORIGIN??'http://127.0.0.1:4204';
const output=process.argv[2]??'test-results/standing-strike-audit';
const rows=[];
const batch=process.env.FRWF_STRIKE_BATCH??'original';
const filter=new Set((process.env.FRWF_STRIKE_MOVES??"").split(",").map(id=>id.trim()).filter(Boolean));
const expected=firstStrikeCases(batch,[...filter]);
const browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM,headless:true,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
try {
 await mkdir(output,{recursive:true});
 const page=await browser.newPage({viewport:{width:720,height:450}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const url=new URL('/tests/browser/standing-strike-audit.html',origin);url.searchParams.set('batch',batch);
 for(const id of filter)url.searchParams.append('move',id);
 await page.goto(url.href);
 await page.waitForFunction(()=>typeof window.captureStrikeAudit==='function',{},{timeout:60000});
 const cases=await page.evaluate(()=>window.strikeAuditCases);
 assert.deepEqual(cases.map(c=>c.move),expected.map(c=>c.move));
 for(const c of cases){
  const row=await page.evaluate(v=>window.captureStrikeAudit(v),c);
  rows.push(row);
  assert.equal(row.move,c.move);
  assert.deepEqual(row.frames.map(f=>f.label),['Windup','Recorded hit','Receiver reaction']);
  assert.ok(row.frames[0].t<row.frames[1].t&&row.frames[1].t<row.frames[2].t);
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
