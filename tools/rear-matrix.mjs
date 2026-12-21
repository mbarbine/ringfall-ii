// tools/rear-matrix.mjs
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {pairs} from './ground-matrix.mjs';
import {rearMoves,rearSequence,labelFor,scenery} from './rear-sequence.js';

export function stick(angle,forward,side){
 // The completed switch faces opposite the entry direction.
 const a=angle+Math.PI;
 return {act:'throw',x:forward*Math.sin(a)+side*Math.cos(a),z:forward*Math.cos(a)-side*Math.sin(a)};
}
export function validateRelease(r){
 const desc=JSON.stringify([r.id,r.slot,r.ids,r.presses,r.events]);
 assert.ok(r.opening&&r.launch?.act===r.id&&r.launch.reserve===0,desc);
 const hits=r.events.filter(e=>e.type==='throw');
 assert.equal(hits.length,1,desc);
 assert.ok(hits[0].result==='hit'&&hits[0].id===r.id&&hits[0].loss>0&&r.damage>0&&r.falls===1,desc);
 assert.ok(r.hit>r.launch.t&&r.done>r.hit,desc);
 const ends=r.receipts.filter(e=>e.pressId===30&&e.status!=='queued');
 assert.equal(ends.length,1,desc);
 assert.ok(ends[0].status==='started'&&ends[0].move===r.id&&ends[0].tick===44,desc);
 assert.ok(r.seam<=5&&r.peak<160,desc);
 if(r.advertised)assert.equal(r.advertised,labelFor(r.id),desc);
}
export function rearMatrix(){
 const rows=[];
 for(const ids of pairs)for(const slot of [0,1])for(const [j,id] of rearMoves.entries()){
  const angle=(j+slot*2)*Math.PI/4;
  const routes={button:{seatCall:[0,1,3][j]},direction:{angle,inputs:{30:stick(angle,j===1?1:0,j===2?(slot?1:-1):0)}},
    named:{inputs:{30:['smack','kung','slam'][j]}}};
  for(const [route,options] of Object.entries(routes)){
   const r=rearSequence(id,{ids,slot,...options});
   validateRelease(r);
   rows.push({ids,slot,id,route,launch:r.launch.t,hit:r.hit,ready:r.done,loss:r.damage,seam:r.seam,peak:r.peak});
  }
 }
 const outside=[];
 for(const object of Object.keys(scenery))for(const slot of [0,1]){
  const r=rearSequence(rearMoves[0],{slot,object});
  validateRelease(r);
  const events=r.events.filter(e=>e.type==='break');
  assert.deepEqual(events.map(e=>e.prop),[object]);
  assert.equal(r.events.find(e=>e.type==='throw').surface,null);
  outside.push({object,slot,hit:r.hit,broken:events[0].t,loss:r.damage,ready:r.done});
 }
 return {rows,outside};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const matrix=rearMatrix();
 writeFileSync('docs/evidence/rendered/rear/matrix.json',JSON.stringify(matrix)+'\n');
 console.log(matrix.rows.length,'releases,',matrix.outside.length,'breaks');
}
