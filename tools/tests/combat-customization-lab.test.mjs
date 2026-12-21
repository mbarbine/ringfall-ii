// tools/tests/combat-customization-lab.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reportLab,probeEnvelope,validateLab} from '../combat-customization-lab.mjs';
const read=n=>JSON.parse(readFileSync(new URL('../../docs/research/combat-atlas/'+n,import.meta.url),'utf8'));
const data=read('customization-lab.json'),spec=read('spec.json'),body=id=>data.bodies.find(x=>x.id===id),carry=data.envelopes.find(e=>e.move.category==='carry'),rope=data.envelopes.find(e=>e.move.category==='rope'),a=data.arenas[0],b=body('fixture-balanced');
test('complete ordered profile and scene matrix is deterministic',()=>{
 const r=reportLab(data,spec);assert.equal(r.counts.caseRows,data.bodies.length**2*data.arenas.length*spec.categories.length);assert.deepEqual(r,reportLab(data,spec));assert.deepEqual(r,read('customization-lab-report.json'));
});
test('same-height/mass independent segment differences are not ignored',()=>{
 const s=body('fixture-short-arms'),l=body('fixture-long-arms');assert.equal(s.heightM,l.heightM);assert.equal(s.massKg,l.massKg);assert.ok(probeEnvelope(carry,[s,l],a).reasons.includes('segment-ratio:upperArmRatio'));
 assert.ok(probeEnvelope(carry,[body('fixture-short-legs'),body('fixture-long-legs')],a).reasons.includes('segment-ratio:thighRatio'));
});
test('capability alone cannot substitute an anchor, and clearance is checked',()=>{
 assert.ok(probeEnvelope(rope,[b,b],data.arenas.at(-1)).reasons.includes('missing-semantic-anchor'));assert.ok(probeEnvelope(carry,[b,b],data.arenas.at(-2)).reasons.includes('arena-clearance'));
});
test('different rigs require review; matching envelopes still require actual runtime fit',()=>{
 assert.ok(probeEnvelope(carry,[b,body('fixture-alternate-rig')],a).reasons.includes('rig-profile-review'));assert.equal(probeEnvelope(carry,[b,b],a).status,'requires-runtime-fit-and-qualification');
});
test('reject an invalid independent segment and omitted category',()=>{
 const x=structuredClone(data);x.bodies[0].forearmRatio=NaN;assert.throws(()=>validateLab(x,spec));const y=structuredClone(data);y.envelopes.pop();assert.throws(()=>validateLab(y,spec));
});
