// tools/tests/combat-motion-review.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script, runInNewContext } from 'node:vm';
import { assemble, currentCatalog, motionCSV, packSample, readArchive } from '../combat-motion-review.mjs';
import { parseCSV } from '../combat-research-reconcile.mjs';
import { validateSources } from '../combat-research-sources.mjs';
import { validateExtensionFixture, probeExtensionCompatibility } from '../combat-extension-research.mjs';
import { environmentalRoutes } from '../combat-research-routes.mjs';
import { createMatch, step } from '../../src/simulation.js';
import { portableStrikePolicy } from '../../src/environment-moves.js';
import { heldPiece } from '../../src/environment.js';
import { callChoices } from '../../src/call-pad.js';
import { venues } from '../../src/league.js';

const read = path => readFileSync(new URL('../../docs/research/combat-atlas/'+path,import.meta.url),'utf8');
const json = path => JSON.parse(read(path));
const spec = json('spec.json'), review = json('semantic-review.json');
const csv = read('../../evidence/move-quality.csv');
const archive = readArchive(read('../../evidence/FRWF2-Roster-Atlas.html'));
const registry = currentCatalog();
const data = assemble(registry,archive,csv,review);
const lookup = id => data.rows.find(row=>row.id===id);

test('current registry, CSV, archive and reverse links agree without promoting research IDs',()=>{
  assert.equal(registry.size,539);
  assert.equal(data.rows.filter(r=>r.registry==='mat').length,11);
  assert.equal(data.rows.filter(r=>r.registry==='league').length,528);
  assert.equal(lookup('ground').registry,'league');
  assert.equal(lookup('leg_drag').registry,'league');
  assert.equal(lookup('leg_drag').category,'grapple');
  assert.equal(lookup('standing_stomp').contact,24);
  assert.equal(lookup('standing_stomp').end,49);
  assert.deepEqual(parseCSV(motionCSV(data.rows)),parseCSV(read('motion-index.csv')));
  for(const item of review.items) {
    assert.equal(registry.has(item.id),false);
    assert.equal(item.promotionStatus,'research-only');
    assert.equal(item.mechanicStatus,'not-established');
    for(const id of [...item.exactNameReferences,...item.relatedFamilyReferences])
      assert.ok(lookup(id).references.some(([key])=>key===item.id));
  }
  assert.deepEqual(review.items.find(x=>x.title==='Spinebuster').exactNameReferences,['spinebuster','signature_thomas']);
  assert.equal(review.items.filter(x=>x.exactNameReferences.length).length,9);
  assert.throws(()=>assemble(registry,[archive[1],...archive.slice(1)],csv,review),/drift/);
  assert.throws(()=>assemble(registry,archive,csv.replace('Double Fist Head Bop','Changed name'),review),/drift/);
});

test('every stored pair preserves all 3D points and recorded actor order',()=>{
  assert.equal(data.summary.samples,5941);
  assert.equal(data.summary.sequences,462);
  assert.equal(data.summary.sharedGroups,16);
  assert.equal(data.summary.sharedEntries,93);
  assert.equal(data.summary.sources['CPU sample'],314);
  for(const [i,row] of data.rows.entries()){
    const original = archive[i].clip ?? archive[i];
    const buf = Buffer.from(data.tracks[row.key],'base64');
    assert.equal(buf.length,row.size*180);
    assert.deepEqual(Array.from({length:buf.length/2},(_,j)=>buf.readInt16LE(j*2)),original.frames.flat(3));
    if (archive[i].clip) assert.equal(row.pair[0], original.ids[original.slot]);
    assert.deepEqual(row.ticks,original.ticks);
    for(const id of row.shared) assert.ok(lookup(id).shared.includes(row.id));
  }
  assert.equal(lookup('exploder_suplex').source,'Staged');
  assert.equal(lookup('exploder_suplex').key,lookup('northern_lights_suplex').key);
  assert.notEqual(lookup('spinebuster').key,lookup('signature_thomas').key);
  assert.equal(lookup('env_chair_leap').sampledAction,'spinebuster');
  assert.equal(lookup('env_chair_leap').source,'Landing proxy');
});

test('invalid actor, coordinate, timing or identity cannot create a motion reference',()=>{
  const original = archive.find(r=>r.clip);
  for (const mutate of [
    c=>c.frames[0].pop(),c=>c.frames[0][0].pop(),c=>c.frames[0][1][0][0]=Infinity,
    c=>c.frames[0][1][0][0]=32768,c=>c.frames[0][1][0][0]=.5,c=>c.ticks[1]=c.ticks[0],
    c=>c.ticks.pop(),c=>c.slot=2,c=>c.id='wrong'
  ]) {
    const row = structuredClone(original);
    mutate(row.clip);
    assert.throws(()=>packSample(row),/Invalid paired sample/);
  }
  assert.throws(()=>readArchive('<script>throw Error("never run")</script>'),/Unrecognized/);
});

test('term citations carry bounded scope and cover each exact overlap',()=>{
  const input = json('provenance.json');
  assert.deepEqual(validateSources(spec,input),{styles:53, terms:178, backlog:5});
  for(const move of spec.moves.filter(x=>x.nameMatch.length)) assert.ok(input.terms.some(t=>t.id===move.id));
  for(const modify of [x=>x.styles.pop(),x=>x.styles[0].url='javascript:bad',x=>x.terms.push(x.terms[0]),
    x=>x.terms[0].source='sumo',x=>x.terms[0].id='unknown',x=>x.indexChecks[0].referenceCount++]) {
    const copy = structuredClone(input);
    modify(copy);
    assert.throws(()=>validateSources(spec,copy));
  }
});

test('role-specific limits and anchors reject only incompatible combinations',()=>{
  const fixture = json('extension-fixture.json');
  const {bodies,arenas,moves} = validateExtensionFixture(fixture,spec);
  const move = [...moves.values()][0], base = bodies.get('fixture-balanced'), arena = arenas.get('fixture-open');
  const short = {...base,forearmRatio:.79}, wide = {...base,shoulderWidthRatio:1.21};
  const probe = (a,b,scene=arena) => probeExtensionCompatibility(move,[a,b],scene).reasons;
  assert.deepEqual(probe(short,wide),['role-0:forearmRatio','role-1:shoulderWidthRatio']);
  assert.deepEqual(probe(wide,short),[]);
  assert.deepEqual(probe({...base,forearmRatio:.8},{...base,shoulderWidthRatio:1.2}),[]);
  assert.deepEqual(probe(base,base,{...arena,anchorIds:[]}),['missing-anchor:anchor-floor']);
  assert.deepEqual(probeExtensionCompatibility({...move,requiredCapabilities:['ring']},[base,base],arena).reasons,['arena-capability']);
  for (const change of [f=>f.moves[0].bodyFit.roles.pop(),f=>f.moves[0].bodyFit.roles[0].forearmRatio=[1,.8],
    f=>f.arenas[0].anchorIds=[12],f=>f.moves[0].bodyFit.roles[1].script='unexpected',
    f=>f.bodies[0].id=12,f=>f.moves[0].sceneFit.requiredAnchors=['x1','x1'],f=>f.gameplay=true]){
    const bad=structuredClone(fixture);
    change(bad);
    assert.throws(()=>validateExtensionFixture(bad,spec));
  }
});

test('archive display code parses and projects recorded coordinates in all five views',()=>{
  const scripts = [...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length);
  for(const [,script] of scripts) new Script(script);
  const motion = read('motion.js');
  new Script(motion);
  // Exercise the SVG geometry with a minimal node sink, without a browser or rendering dependency.
  const document = {createElementNS:(_,tag)=>({tag,children:[],attrs:{},
    append(child){this.children.push(child)},setAttribute(k,v){this.attrs[k]=v}})};
  const draw = runInNewContext(motion.slice(0,motion.indexOf('function start()'))+'\ndraw',
    {document,atob,samples:data.tracks});
  for(const view of ['oblique','side','reverse','front','top']){
    for (const source of Object.keys(data.summary.sources)){
      const row=data.rows.find(x=>x.source===source);
      const svg=draw(row,row.size-1,view);
      assert.equal(svg.children.filter(node=>node.tag==='g').length,6);
      assert.ok(!/NaN|Infinity|undefined/.test(JSON.stringify(svg)));
    }
  }
});

test('environment mappings distinguish selectors, fixture availability and landing tags',()=>{
  assert.deepEqual(data.summary.environment,{held:8,unmapped:27,impact:20,'no-portable-fixture':21});
  assert.deepEqual(data.rows.filter(r=>r.status==='Route unclear'&&r.route!=='unmapped').map(r=>r.id),
    ['ground_head_bop','ground','ground_punch','env_chair_thrust','env_bin_thrust']);
  assert.equal(lookup('env_chair_thrust').route,'held');
  assert.equal(lookup('env_case_hurl').route,'no-portable-fixture');
  assert.equal(lookup('env_table_crash').route,'impact');
});

function pickup(venue,seat,kind){
  const m=createMatch({mode:'singles',ids:['chad','dale'],venue,seed:17,portableStrikes:portableStrikePolicy});
  const p=m.objects.find(x=>x.kind===kind);
  const a=m.players[seat],b=m.players[1-seat];
  Object.assign(a,{x:p.x,z:p.z-.5,outside:p.outside,angle:0,stamina:100});
  Object.assign(b,{x:p.x,z:p.z+1,outside:p.outside,angle:Math.PI,stamina:100});
  const tick=(cmd={})=>step(m,{[seat]:cmd,[1-seat]:{}});
  const choose=(id,guard=false)=>{
    const call=callChoices(m,a,b,{},guard).find(c=>c.id===id);
    assert.ok(call&&call.enabled!==false,venue+' '+id);
    return call.command;
  };
  tick(choose('pickup:'+kind));
  assert.equal(a.mode,'pickup');
  for(let i=0;i<20;i++)tick();
  assert.equal(heldPiece(m,seat)?.kind,kind);
  return {m,a,b,tick,choose};
}

test('Drop and Set release gear without an attack, landing ID or damage',()=>{
  for(const kind of ['chair','bin'])for(const venue of Object.keys(venues))
    for(const seat of [0,1])for(const guard of [true,false]){
      const {m,a,b,tick,choose}=pickup(venue,seat,kind);
      const hp=b.hp,verb=guard?'set':'drop';
      tick(choose('object:'+kind+':'+verb,guard));
      assert.ok(!heldPiece(m,seat));
      assert.equal(m.objects.find(x=>x.kind===kind).braced,guard);
      assert.equal(m.events.filter(e=>e.type==='gear-'+verb&&e.slot===seat).length,1);
      for(let i=0;i<30;i++)tick();
      assert.equal(b.hp,hp);
      assert.equal(a.mode,'ready');
      assert.ok(!m.events.some(e=>e.moveId||e.type==='gear-hit'||e.move==='env_'+kind+'_drop'));
    }
});

const actions={'Swing':'sweep','Guarded swing':'close','Hurl':'throw'};
for(const [id, route] of environmentalRoutes()){
  if(route.route!=='held')continue;
  const kind=id.split('_')[1];
  test(id+' resolves from pickup through one contact and recovery in both seats in all presets',()=>{
    assert.deepEqual(route.heldVenues,Object.keys(venues));
    for(const venue of route.heldVenues)for(const seat of [0,1]){
      const {m,a,b,tick,choose}=pickup(venue,seat,kind);
      const hp=b.hp;
      tick(route.selector==='Thrust'?{act:'headbutt'}:choose('object:'+kind+':'+actions[route.selector],route.selector==='Guarded swing'));
      if(id==='env_chair_overhead')assert.equal(a.objectMove.style,'chair_thrust');
      const start=m.tick;
      assert.equal(a.mode,'attack');
      assert.equal(a.objectMove?.moveId,id);
      for(let i=0;i<100;i++)tick();
      const hits=m.events.filter(e=>e.type==='gear-hit'&&e.slot===seat&&e.t>=start);
      assert.equal(hits.length,1);
      assert.equal(hits[0].moveId??hits[0].move,id);
      assert.equal(hits[0].target,1-seat);
      assert.equal(hits[0].outcome,'hit');
      assert.ok(b.hp<hp);
      assert.equal(a.mode,'ready');
      assert.equal(!!heldPiece(m,seat),route.selector!=='Hurl');
    }
  });
}
