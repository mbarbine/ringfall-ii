// tools/tests/combat-research-atlas.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderSheet,layoutFor,scenariosFor,buildIndex,metricsFor} from '../combat-research-atlas-render.mjs';
import {validateResearchSpec} from '../combat-research-atlas-validate.mjs';
import {validateExtensionFixture,probeExtensionCompatibility} from '../combat-extension-research.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../../docs/research/combat-atlas/'+name,import.meta.url),'utf8'));
const spec=read('spec.json'),fixture=read('extension-fixture.json');
test('research-only index and deterministic arena/body schedule',()=>{
 const counts=validateResearchSpec(spec),ids=new Set(),context=new Set(),index=buildIndex(spec);
 assert.equal(index.length,counts.moves);
 for(const [i,m] of spec.moves.entries()){
  const rows=scenariosFor(spec,m,i);
  assert.equal(rows.length,counts.arenas*counts.pairs);
  assert.equal(new Set(rows.map(r=>r.arena+'/'+r.pair)).size,rows.length);
  for(const row of rows){assert.ok(!ids.has(row.id));ids.add(row.id);context.add(row.context);assert.equal(row.status,'design-reference-only');}
 }
 assert.equal(ids.size,counts.panels);
 assert.equal(context.size,spec.runtimeContextReference.count);
});
test('sheet identity and use targets are complete',()=>{
 const sheet=layoutFor(spec)[0],svg=renderSheet(spec,sheet);
 assert.equal(svg,renderSheet(spec,sheet));
 const ids=[...svg.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const m of svg.matchAll(/href="#([^"]+)"/g))assert.ok(ids.includes(m[1]));
 assert.equal((svg.match(/data-case="1"/g)||[]).length,sheet.moves.length*metricsFor(spec).panels);
});
test('add move, arena and asymmetric body pair without a fixed panel count',()=>{
 const ext=structuredClone(spec);
 ext.arenas.push({...ext.arenas.at(-1),id:'custom-next',label:'Proposed extra'});
 ext.bodies.push({...ext.bodies[0],id:'custom-next',height:1.2,arm:.8,leg:1.3});
 ext.pairs.push({id:'pair-next',actor:'custom-next',receiver:'balanced'});
 ext.moves.push({...ext.moves[0],id:'research-next-move',title:'Next research move'});
 validateResearchSpec(ext);
 const s=layoutFor(ext).at(-1),svg=renderSheet(ext,s);
 assert.equal((svg.match(/data-case="1"/g)||[]).length,s.moves.length*ext.arenas.length*ext.pairs.length);
 assert.ok(metricsFor(ext).height>metricsFor(spec).height);
});
test('reject duplicate, invalid body and unknown reference',()=>{
 for(const mutate of [x=>x.moves.push(x.moves[0]),x=>x.bodies[0].arm=Infinity,x=>x.pairs[0].actor='unknown',x=>x.moves[0].nameMatch=['not-in-register']]){
  const x=structuredClone(spec);mutate(x);assert.throws(()=>validateResearchSpec(x));
 }
});
test('custom body / arena contract returns conservative design refusals',()=>{
 const {moves,bodies,arenas}=validateExtensionFixture(fixture,spec),m=moves.get('fixture-pair-transfer'),b=bodies.get('fixture-balanced'),c=bodies.get('fixture-compact'),t=bodies.get('fixture-tall'),a=arenas.get('fixture-open'),small=arenas.get('fixture-compact-arena');
 assert.equal(probeExtensionCompatibility(m,[b,b],a).status,'requires-runtime-fit-and-qualification');
 assert.ok(probeExtensionCompatibility(m,[c,t],a).reasons.includes('body-height-ratio'));
 assert.ok(probeExtensionCompatibility(m,[t,c],a).reasons.includes('body-height-ratio'));
 assert.ok(probeExtensionCompatibility(m,[b,b],small).reasons.includes('arena-clearance'));
 assert.ok(probeExtensionCompatibility(m,[b],a).reasons.includes('role-count'));
 assert.ok(probeExtensionCompatibility({...m,requiredCapabilities:['vertical']},[b,b],a).reasons.includes('arena-capability'));
});
test('versioned new move accepted by design fixture, invalid phases rejected',()=>{
 const next=structuredClone(fixture);next.moves.push({...next.moves[0],id:'fixture-new-move',catalogVersion:2});assert.equal(validateExtensionFixture(next,spec).moves.size,2);
 next.moves[1].phaseMarkers.contact=.9;assert.throws(()=>validateExtensionFixture(next,spec));
});
