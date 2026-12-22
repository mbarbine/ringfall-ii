// tools/check-ground-strikes.mjs
// Reuse the ground matrix pairings and measure the final pose after constraints.
import assert from 'node:assert/strict';
import {pairs} from './ground-matrix.mjs';
import {auditRig} from './ground-rigs.mjs';
import {groundStrikes} from '../src/ground-strikes.js';

const mode=process.argv[2];
assert.ok(['full','light'].includes(mode),'Use full or light');
const light=mode==='light';
for(const id of Object.keys(groundStrikes)){
  const rows=[];
  for(const [n,ids] of pairs.entries())for(const slot of [0,1]){
    const row=await auditRig(ids,slot,id,light,(n+slot)%2?1:-1);
    assert.equal(row.activeLimbs,light?0:3);
    assert.ok(Number.isFinite(row.gap) && row.gap<100,JSON.stringify(row));
    assert.ok(row.headRise>0 && row.headRise<350,JSON.stringify(row));
    rows.push(row);
  }
  console.log(mode,id,rows.length,'paired contacts, worst gap (mm)',Math.max(...rows.map(row=>row.gap)));
}
