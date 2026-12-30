import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePixels,inspectAppearance,pairedStills} from '../tools/renaissance/appearance.mjs';
import {observations} from '../tools/renaissance/observations.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const width=160,height=96;
function plane(stripe,shift=0){
 const data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const painted=x>=64&&x<96&&y>=24&&y<56;
  const v=painted?(stripe&&((x+y)>>1)%2?200:60):x<8&&y<8?(x%2?70:120):100;
  data.set([v+shift,v+shift,v+shift,255],4*(y*width+x));
 }
 return data;
}
const compare=(a,b)=>comparePixels(a,b,width,height);
test('a small flat patch can erase a pattern despite low full-frame mean error',()=>{
 const a=plane(true),b=plane(false),loss=compare(a,b),same=compare(a,a);
 assert(loss.meanRgbDelta<5);assert.equal(loss.lost,16);
 assert(loss.adjacent&&loss.hold);assert.equal(loss.worst.length,8);
 assert.equal(same.changed,0);assert.equal(same.lost,0);assert.equal(same.hold,false);
 assert(!compare(a,plane(true,13)).hold);
 assert(!compare(b,a).hold);
});
test('sparse translucent effects share the same backing. Blank or incomplete frames cannot pass',()=>{
 const a=plane(true),b=plane(true);
 a[3]=177;const copy=a.slice();
 assert.deepEqual(compare(a,b).translucent,[1,0]);assert.deepEqual(a,copy);
 assert.throws(()=>compare(a.slice(4),b),/complete/);
 assert.throws(()=>comparePixels(a,b,width,0),/raster/);
 assert.throws(()=>compare(new Uint8Array(b.length).fill(255),b),/Blank/);
 a[3]=0;assert.throws(()=>compare(a,b),/Transparent/);
 for(let i=3;i<a.length;i+=4)a[i]=254;
 assert.throws(()=>compare(a,b),/Transparent/);
});

function frames(){
 return [960,1280].flatMap(width=>['WebGL','WebGPU'].flatMap(backend=>
  [['opening',0],['resolution',12],['after',36]].map(([phase,tick])=>({
   width,height:width*9/16,phase,tick,backend,paired:true,authoritySha256:'e'.repeat(64),
   path:['frwf2',backend,width,phase,'tick',tick].join('-')+'.png',sha256:'a'.repeat(64),bytes:256
  }))));
}
test('pairing enforces both backends, the view, tick, state and bounded file identity',()=>{
 const a=frames();assert.equal(pairedStills(a.reverse()).length,6);
 for(const patch of [{width:1000},{height:12},{paired:false},{authoritySha256:'b'.repeat(64)},
  {bytes:0},{bytes:16*1024*1024+1},{path:'../frame.png'},{sha256:null},{tick:99}]){
  const b=frames();Object.assign(b[0],patch);assert.throws(()=>pairedStills(b));
 }
 assert.throws(()=>pairedStills(a.slice(1)));
 const alternate=frames().map(x=>x.phase!=='resolution'?x:{...x,phase:'exchange',path:x.path.replace('resolution','exchange')});
 assert.equal(pairedStills(alternate).length,6);
});
test('changed files are rejected before image decoding and the offline context closes',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'frwf2-stills-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const s=frames();await writeFile(join(dir,s[0].path),Buffer.alloc(256),{mode:0o600});
 let closed=false;
 const browser={async newContext(options){
  assert.deepEqual(options,{offline:true,serviceWorkers:'block'});
  return {async newPage(){return {evaluate:()=>assert.fail('Unexpected decode')};},async close(){closed=true;}};
 }};
 await assert.rejects(inspectAppearance(browser,dir,s),/Still bytes changed/);assert(closed);
});
test('the evidence desk shows the six views separately, keeping private files out',()=>{
 const revision='d'.repeat(40);
 const pairs=pairedStills(frames()).map(([x],i)=>({...x,reference:x.sha256,candidate:x.sha256,
   hold:i===1,adjacent:false,lost:i===1?4:0,meanRgbDelta:2.5,worst:[{privatePath:'/private/take.png'}]}));
 const rows=observations({kind:'renaissance-render',schema:1,revision,authorityHz:60,fixture:'dome-arena-v1',
  profile:'balanced',runs:[],appearance:{method:'paired-screen-detail-v1',pairs}},revision,'a'.repeat(64));
 assert.equal(rows.length,6);assert.equal(rows.filter(r=>r.state==='Review hold').length,1);
 assert(!JSON.stringify(rows).includes('private/'));assert(rows.every(r=>r.metrics['Visual review']==='pending'));
});
