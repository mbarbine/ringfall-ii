// tests/combat-expression.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {impactPhrase,impactProfile,contactAccent} from "../src/combat-expression.js";
import {contactPose} from "../src/response.js";
import {fullMatchFixtures,summarizeFullMatches} from "../tools/fight-lab-full-match-diversity.mjs";
test("confirmed strike families differentiate and remain seekable",()=>{
 for(const [move,family] of [["jab","jab"],["left_hook","hook"],["uppercut","upper"],["open_slap","palm"],["headbutt","brow"],["side_kick","kick"],["sweep_kick","sweep"],["running_uppercut","drive"]]){
   assert.equal(impactPhrase({move}),family);
   const h={move,zone:"head",side:1,impulse:1.2,duration:15};
   const frames=Array.from({length:41},(_,i)=>i);
   const samples=frames.map(age=>contactAccent(h,age));
   assert.deepEqual(samples,frames.toReversed().map(age=>contactAccent(h,age)).reverse());
   assert.ok(samples.every(a=>Object.values(a).every(Number.isFinite)));
 }
 assert.notEqual(impactProfile({move:"jab"}).crack,impactProfile({move:"headbutt"}).crack);
 for(const outcome of ["miss","block"])assert.equal(contactAccent({outcome},5).camera,0);
 assert.equal(contactAccent({},-1).camera,0);
 const h={zone:"head",side:1,duration:15,impulse:1.2,direct:"palm"};
 assert.notDeepEqual(contactPose(h,6,39),contactPose({...h,direct:"brow"},6,39));
});
test("full-match audit pairs identical fixtures and rejects seat mismatch",()=>{
 const f=fullMatchFixtures(["atlas","nova","dale"],300,6);
 assert.equal(f.length,12);
 for(let i=0;i<f.length;i+=2){assert.deepEqual(f[i].ids,f[i+1].ids.toReversed());assert.equal(f[i].seed,f[i+1].seed);}
 const rows=f.map(x=>({...x,rules:39,strategy:"classic",hits:[4,6],distinct:8,families:5,share:.1,quiet:5,changes:6,seconds:90,issues:[],opening:["jab"],finish:"pin",winner:x.ids[0]}));
 const report=summarizeFullMatches(rows);
 assert.equal(report.bouts,12);assert.equal(report.paired[0].fighter0HitShare,.5);assert.equal(report.paired[0].seat0HitShare,.4);
 assert.throws(()=>summarizeFullMatches([rows[0],{...rows[1],seed:301}]));
});
