// tools/tests/combat-route-audit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext, Script} from 'node:vm';
import {auditCSV, routeAudit} from '../combat-route-audit.mjs';
import {probeRoutes,probeMatDefenses} from '../combat-route-probes.mjs';
import {parseCSV, reconcile, verifyReviewSources} from '../combat-research-reconcile.mjs';
import {envFamilies,envImpactMove,envSwingMove,envThrustMove,envThrowMove} from '../../src/environment-moves.js';
import {setPieces} from '../../src/environment.js';
import {venues} from '../../src/league.js';

const read=name=>readFileSync(new URL('../../docs/research/combat-atlas/'+name,import.meta.url),'utf8');
const json=name=>JSON.parse(read(name));
const rows=JSON.parse(runInNewContext(read('motion-data.js')+'\nJSON.stringify(catalogRows)'));
const observations=probeRoutes();
const checks=routeAudit(rows,observations);
const spec=json('spec.json'),config=json('semantic-review-rules.json'),report=json('semantic-review.json');
const csv=read('../../evidence/move-quality.csv');
const reviewed=report.items.filter(x=>x.review);
const ids=result=>[...checks].filter(([,a])=>a.result===result).map(([id])=>id);

test('all routes and shared sequences are covered once, including the one distinct bin thrust',()=>{
  const ambiguous=rows.filter(r=>r.status==='Route unclear');
  const shared=rows.filter(r=>r.shared.length);
  assert.equal(ambiguous.length,32);
  assert.equal(shared.length,93);
  assert.equal(ambiguous.filter(r=>r.shared.length).length,28);
  assert.equal(checks.size,97);
  assert.deepEqual(new Set(checks.keys()),new Set([...ambiguous,...shared].map(r=>r.id)));
  assert.deepEqual(ids('observed-held').sort(),['env_bin_thrust','env_chair_thrust']);
  assert.equal(auditCSV(rows,checks),read('route-audit.csv'));
  for(const r of rows)assert.deepEqual(r.audit,checks.get(r.id));
});

test('thrust, drop and leap stay distinct from held and breakage selectors',()=>{
  const missing=ids('no-selector');
  assert.equal(missing.length,27);
  const outputs=new Set();
  for(const family of [...envFamilies,'table','speakerLeft','speakerRight']){
    outputs.add(envThrustMove(family));
    outputs.add(envThrowMove(family));
    for(const flag of [true,false]){
      outputs.add(envSwingMove(family,flag));
      outputs.add(envImpactMove(family,flag));
    }
  }
  for(const id of missing){
    assert.match(id,/_(thrust|drop|leap)$/);
    assert.equal(outputs.has(id),false);
    const a=checks.get(id);
    assert.equal(!!a.steps,!!a.comparisons.length);
    assert.ok(!a.comparisons.includes(id));
  }
  assert.equal(envSwingMove('chair',true),'env_chair_overhead');
  assert.equal(ids('no-held-fixture').length,21);
  for(const id of ids('no-impact-fixture')){
    const family=id.split('_')[1];
    for(const venue of Object.keys(venues))
      assert.ok(!setPieces(venue).some(p=>p.kind===family));
  }
});

test('the 32 archived uncertainties separate five direct recordings from 27 open routes',()=>{
  const entries=rows.filter(r=>r.status==='Route unclear').map(r=>[r.id,checks.get(r.id)]);
  assert.equal(entries.length,32);
  const count=key=>entries.filter(([,a])=>a.disposition===key).length;
  assert.deepEqual(['other-ground-action','surface-comparison','not-portable','no-preset-piece'].map(count),
    [0,14,4,9]);
  for(const [id,a] of entries){
    if(['observed-held','observed-mat'].includes(a.result)){
      const type=a.result==='observed-held'?'held':'mat';
      assert.deepEqual(observations.filter(o=>o.id===id&&o.type===type).map(o=>o.seat),[0,1]);
      assert.ok(!a.disposition);
      continue;
    }
    assert.ok(!observations.some(o=>o.id===id));
    for(const other of a.comparisons){
      const matches=observations.filter(o=>o.id===other);
      assert.deepEqual(new Set(matches.map(o=>o.seat)),new Set([0,1]));
      if(a.disposition==='surface-comparison')assert.ok(matches.every(o=>o.action==='powerbomb' && o.type==='impact'));
    }
  }
  assert.throws(()=>routeAudit(rows,observations.filter(o=>o.id!=='env_chair_thrust')));
});

test('every remaining gap has either a distinct comparison or a tested fixture limit',()=>{
  const gaps=[...checks].filter(([,a])=>a.disposition);
  assert.equal(gaps.length,61);
  assert.deepEqual(new Set(gaps.map(([id])=>id)),new Set(rows.filter(r=>
    (r.status==='Route unclear' || r.shared.length) && !observations.some(o=>
      o.id===r.id && ['action','impact','held','mat'].includes(o.type))).map(r=>r.id)));
  const count=key=>gaps.filter(([,a])=>a.disposition===key).length;
  assert.deepEqual(['no-preset-piece','not-portable','break-only','different-event'].map(count),[24,16,4,3]);
  for(const [id,a] of gaps){
    assert.equal(!a.comparisons.length,['no-preset-piece','not-portable'].includes(a.disposition),id);
    assert.ok(!a.comparisons.includes(id));
    if(a.disposition==='break-only')assert.deepEqual(a.comparisons,[id.replace(/_slam$/,'_crash')]);
  }
  assert.deepEqual(checks.get('leg_drag').comparisons,['event:drag','pull_out']);
  assert.throws(()=>routeAudit(rows,observations.filter(o=>o.id!=='pull_out')));
  assert.throws(()=>routeAudit(rows,observations.filter(o=>o.id!=='clutch'||o.seat!==1)));
  assert.throws(()=>routeAudit(rows,observations.map(o=>o.id==='leg_drag'?{...o,comparison:'leg_drag'}:o)));
});

test('league strikes have exact routes separate from all eleven alternate mat entries',()=>{
  assert.deepEqual(ids('observed-mat').sort(),['ground','ground_head_bop','ground_punch']);
  const alternatives=observations.filter(x=>x.type==='alternative');
  assert.equal(alternatives.length,22);
  assert.equal(new Set(alternatives.map(x=>x.id)).size,11);
  for(const [id,direction] of [['ground','Right'],['ground_punch','Neutral'],['ground_head_bop','Up']]){
    assert.ok(checks.get(id).steps.includes(direction+' + Throw'));
    assert.throws(()=>routeAudit(rows,observations.filter(o=>o.id!==id||o.seat!==1)));
    assert.throws(()=>routeAudit(rows,observations.map(o=>o.id===id?{...o,comparison:'standing_stomp'}:o)));
  }
  for(const {id} of alternatives)assert.ok(!ids('observed-mat').includes(id));
});

test('commands land 21 exact actions and exercise defense from a fresh setup in both seats',()=>{
  const actions=ids('observed-action');
  assert.equal(actions.length,21);
  for(const id of actions){
    for(const type of ['action','defense'])
      assert.deepEqual(observations.filter(o=>o.id===id&&o.type===type).map(x=>x.seat),[0,1]);
  }
  const matching=term=>actions.filter(id=>checks.get(id).defense.includes(term)).length;
  assert.equal(matching('reversed'),9);
  assert.equal(matching('No lift window'),9);
  assert.equal(matching('reduced damage'),2);
  assert.equal(matching('evaded'),1);
  assert.deepEqual(ids('different-event').sort(),['clutch','leg_drag','slam']);
  assert.throws(()=>routeAudit(rows,observations.filter(o=>o.id!=='michi_driver'||o.seat!==1)));
});

test('a surface event never counts as the initiating action',()=>{
  const tags=ids('observed-impact');
  assert.equal(tags.filter(id=>id.endsWith('_crash')).length,7);
  assert.equal(tags.filter(id=>id.endsWith('_slam')).length,3);
  assert.equal(observations.filter(o=>o.type==='impact').length,24);
  assert.equal(ids('no-impact-fixture').length,6);
  assert.equal(ids('impact-unobserved').length,4);
  const table=observations.filter(o=>o.id==='env_table_crash');
  assert.deepEqual(table.map(o=>o.lag),[14,14]);
  assert.deepEqual(table.map(o=>o.material),['table','table']);
  assert.match(checks.get('env_table_crash').detail,/Material lookup = table/);
  assert.ok(observations.filter(o=>o.material&&o.id!=='env_table_crash').every(o=>o.material!=='unmatched'));
});

test('only observed throws and kicks receive component comparisons within their own group',()=>{
  const samples=rows.filter(r=>r.audit?.component);
  assert.equal(samples.length,20);
  assert.equal(new Set(samples.map(r=>r.audit.component)).size,8);
  for(const r of samples){
    assert.equal(r.audit.result,'observed-action');
    assert.ok(r.audit.peers.length>0);
    for(const id of r.audit.peers){
      assert.ok(r.shared.includes(id));
      assert.equal(checks.get(id).component,r.audit.component);
      assert.ok(checks.get(id).peers.includes(r.id));
    }
  }
  assert.deepEqual(checks.get('corner_smash').peers,[]);
});

test('all 382 previously unlinked candidates get an inspection target, only 41 get family anchors',async()=>{
  const prior=reconcile(spec,csv,{...config,reviewGroups:[]},report.source);
  const previous=prior.items.filter(r=>r.classification==='unresolved-semantic-gap');
  assert.equal(previous.length,382);
  assert.deepEqual(previous.map(x=>x.id),reviewed.map(x=>x.id));
  assert.deepEqual(report.comparison.workCounts,{family:41,state:125,motion:131,scene:46,roles:13,terminology:26});
  assert.equal(await verifyReviewSources(config.reviewGroups),37);
  for(const item of reviewed){
    assert.equal(item.inspectionPaths[0],item.review.source);
    assert.equal(item.relatedFamilyReferences.length>0,item.review.work==='family');
    assert.equal(item.mechanicStatus,'not-established');
    assert.equal(item.promotionStatus,'research-only');
  }
  const terms=new Set(json('provenance.json').terms.map(t=>t.id));
  assert.equal(reviewed.filter(r=>terms.has(r.id)).length,136);
  assert.equal(parseCSV(read('semantic-review.csv')).length,669);
});

test('duplicate targets, orphan anchors and invented declarations cannot qualify',async()=>{
  for(const change of [g=>g.candidates.push(g.candidates[0]),g=>g.candidates.push('unknown-id'),
    g=>g.existingIds.push('ground'),g=>g.work='approved',g=>g.source='../simulation.js',
    g=>{g.work='family';g.existingIds=['invented-action']}]){
    const copy=structuredClone(config);
    change(copy.reviewGroups[0]);
    assert.throws(()=>reconcile(spec,csv,copy,report.source));
  }
  await assert.rejects(verifyReviewSources([{source:'src/environment.js',symbol:'unregisteredMove'}]),/declaration/);
});

test('both offline galleries expose the review queues and retain existing deep links',()=>{
  const script=read('motion.js'),html=read('motion.html');
  new Script(script);
  const matches=runInNewContext(script.slice(0,script.indexOf('function start()'))+'\ninQueue');
  for(const [key,count] of Object.entries({audited:97,component:20,shared:93,unclear:32,unseen:10,gaps:61,nearby:21,blocked:40,
    'no-preset-piece':24,'not-portable':16,'break-only':4,'surface-comparison':14,'observed-held':2,
    'observed-action':21,'observed-impact':10,'different-event':3,'observed-mat':3})){
    assert.ok(html.includes('value="'+key+'"'));
    assert.equal(rows.filter(row=>matches(row,key)).length,count,key);
  }
  const gallery=read('index.html');
  const engine=gallery.split('<script>').at(-1).split('</script>')[0];
  new Script(engine);
  const reviewById=new Map(report.items.map(x=>[x.id,x]));
  const filter=runInNewContext(engine.slice(engine.indexOf('function matchesWork('),engine.indexOf('function filter(){const q='))+'\nmatchesWork',{reviewById});
  assert.equal(spec.moves.filter(m=>filter(m,'assigned')).length,382);
  for(const [key,count] of Object.entries(report.comparison.workCounts)){
    assert.ok(gallery.includes('value="'+key+'"'));
    assert.equal(spec.moves.filter(m=>filter(m,key)).length,count);
  }
  assert.ok(gallery.includes("id('work').value=''"));
});

// Packed samples put the receiver second. Compare the same joint at the
// outcome tick, independent of the number of frames in either recovery.
function receiverDelta(hit,defense,joint){
  const point=run=>{
    const bytes=Buffer.from(run.data,'base64');
    const offset=(run.ticks.indexOf(run.tick)*30+15+joint)*6;
    return [0,2,4].map(i=>bytes.readInt16LE(offset+i));
  };
  const a=point(hit),b=point(defense);
  return Math.hypot(...a.map((v,i)=>v-b[i]));
}

test('fitted sources preserve initiator, event and recovery across the 162 command runs',()=>{
  const runs=JSON.parse(runInNewContext(read('fitted-data.js')+'\nJSON.stringify(fittedRuns)'));
  const wanted=observations.filter(o=>['action','held','mat','alternative','impact','other','apron'].includes(o.type));
  assert.equal(wanted.length,118);
  const defenses=probeMatDefenses();
  assert.equal(defenses.length,44);
  wanted.push(...defenses);
  assert.equal(runs.length,162);
  assert.equal(runs.filter(r=>!['other','apron','defended'].includes(r.type)).length,110);
  assert.equal(runs.length,wanted.length);
  assert.equal(new Set(runs.map(r=>r.id)).size,57);
  assert.equal(rows.filter(row=>row.shared.length&&runs.some(r=>r.id===row.id)).length,32);
  for(const [i,run] of runs.entries()){
    const o=wanted[i];
    assert.deepEqual([run.id,run.type,run.seat,run.command,run.tick,run.action,run.contact],
      [o.comparison??o.id,o.type,o.seat,o.path,o.tick,o.action??o.comparison??o.id,o.tick+(o.lag??0)]);
    if(o.type==='defended'){
      assert.deepEqual([run.inputTick,run.outcome],[o.inputTick,o.outcome]);
      assert.ok(run.inputTick<run.tick && run.ticks.includes(run.inputTick));
      const takes=runs.filter(r=>r.id===run.id && r.seat===run.seat);
      assert.deepEqual(takes.map(t=>t.outcome??'hit'),['hit','block','evade']);
      assert.ok(takes.every(t=>t.tick===run.tick));
      assert.equal(new Set(takes.map(t=>t.key)).size,3);
      const [hit]=takes;
      if(run.outcome==='evade'){
        // The full lateral roll is 920 mm, allowing joint quantization.
        assert.ok(Math.abs(receiverDelta(hit,run,2)-920)<=2,run.id+' pelvis');
      }else{
        assert.ok(Math.max(receiverDelta(hit,run,5),receiverDelta(hit,run,8))>150,run.id+' guard');
      }
    }
    if(o.type==='other'){
      assert.equal(run.comparedFor,o.id);
      assert.notEqual(run.id,o.id);
      assert.equal(checks.get(o.id).comparisons[0],run.id);
    }
    assert.equal(run.pair[1],'dale');
    assert.ok(run.ready>=run.contact);
    assert.equal(run.ticks.length,run.size);
    assert.ok(run.size<=101 && run.ticks.every((t,i)=>Number.isInteger(t)&&(!i||t>run.ticks[i-1])));
    for(const t of [run.tick,run.contact,run.ready])assert.ok(run.ticks.includes(t));
    assert.ok(run.ticks.at(-1)>=run.contact+12);
    const bytes=Buffer.from(run.data,'base64');
    assert.equal(bytes.length,run.size*180);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),run.key);
    assert.ok(!checks.get(run.id)?.disposition);
  }
  for(const [,a] of checks)for(const id of a.comparisons??[]){
    assert.deepEqual(new Set(runs.filter(r=>r.id===id).map(r=>r.seat)),new Set([0,1]));
  }
});
