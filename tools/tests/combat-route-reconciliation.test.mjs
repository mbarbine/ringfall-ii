// tools/tests/combat-route-reconciliation.test.mjs
// Keep route accounting scoped and preserve the byte-pinned historical research receipts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseCSV} from '../combat-research-reconcile.mjs';
import {assertQualityBaseline,qualityRows,reconcileMoveRoutes,reconcileQualityCsv} from '../move-route-reconciliation.mjs';

const root=new URL('../../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
const baseline=read('docs/research/combat-atlas/quality-baseline.csv');
const current=read('docs/evidence/move-quality.csv');
const ground=read('docs/research/combat-atlas/route-audit.csv');
const ringside=read('docs/research/combat-atlas/ringside-routes.csv');
const original=qualityRows(baseline),updated=qualityRows(current);
const targetIds=[
  'ground_head_bop','ground','ground_punch',
  ...['chair','bin','ladder','rail','steps','case','pallet','door','speaker'].map(id=>'env_'+id+'_thrust'),
  ...['chair','bin','ladder','rail','steps','case','pallet','door','speaker','table'].flatMap(id=>['drop','leap'].map(verb=>'env_'+id+'_'+verb)),
];
const encoded=rows=>rows.map(row=>row.map(cell=>'"'+String(cell).replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
function change(csv,id,field,value){
  const rows=parseCSV(csv),column=rows[0].indexOf(field),row=rows.find(row=>row[0]===id);
  assert.ok(column>=0&&row,'test mutation must address an existing field');
  row[column]=value;
  return encoded(rows);
}
const reconcile=(rows=original.rows,g=ground,r=ringside)=>reconcileMoveRoutes(rows,g,r);

test('the original quality source and generated historical receipts remain byte-identical',()=>{
  assert.equal(assertQualityBaseline(baseline),baseline);
  assert.equal(Buffer.byteLength(baseline),416904);
  const source=JSON.parse(read('docs/research/combat-atlas/semantic-review.json')).source;
  assert.equal(source.revision,'e851ddd61febfa30aa1b16b210bf2c268e6c064f');
  assert.equal(source.qualityRegisterBlob,'d8af8f236b52f554f93f41c7e527a39d751f98fb');
  const hashes={
    'quality-baseline.csv':'009926104ab6c96c4512f9ceb8761b7f71d132ef180ecb323e2aaf26c69fc5b2',
    'semantic-review.json':'db224b5a423eac0f19335a5dc57209885e1a693c9ef0aaa64577d6b99b947f13',
    'semantic-review.csv':'d58ca5ea071c8d606bb80f6e457253241970ea97639536fb02ccd09c8704447e',
    'motion-data.js':'6f9c404208fd2689fe69ca8482311882e77f4aca5979752741d7d4d6ad308bfd',
    'motion-index.csv':'1f483b66213a97d9648add16c415e3e1a9c6216992a9b202330fe2a76f039064',
    'route-audit.csv':'e5e99a73bef058cea3f67a6a00a6a72bbc5e3594749b87fe891dda11a7fa7e5c',
    'fitted-data.js':'611702e88bd18525e9618c4c3f36a89546a37bbd7775eded992ccf09ebc3aec4',
    'ringside-data.js':'97655e045c22aeccf33cbb121ff249107e2a1cfd46c788a37743155c84ba8df8',
    'ringside-routes.csv':'d3969f3e016f65aba967706b0dd0cfec98098adcedca6a312e699685fdea8409',
  };
  for(const [path,hash] of Object.entries(hashes))
    assert.equal(createHash('sha256').update(read('docs/research/combat-atlas/'+path)).digest('hex'),hash,path);
  assert.throws(()=>assertQualityBaseline(baseline+' '),/identity changed/);
});

test('only Status, Input and Next change for exactly the 32 recorded routes',()=>{
  assert.equal(reconcileQualityCsv(baseline,ground,ringside),current);
  assert.deepEqual(updated.header,original.header);
  assert.equal(updated.rows.length,539);
  assert.equal(updated.byId.size,539);
  assert.deepEqual(updated.rows.map(row=>row.ID),original.rows.map(row=>row.ID));
  const changed=[];
  for(const prior of original.rows){
    const row=updated.byId.get(prior.ID);
    const columns=original.header.filter(key=>row[key]!==prior[key]);
    if(columns.length){
      changed.push(row.ID);
      assert.deepEqual(columns,['Status','Input','Next'],row.ID);
    }
    for(const key of original.header.filter(key=>!['Status','Input','Next'].includes(key)))
      assert.equal(row[key],prior[key],row.ID+' / '+key);
  }
  assert.deepEqual(changed.sort(),[...targetIds].sort());
  const count=(field,value)=>updated.rows.filter(row=>row[field]===value).length;
  assert.equal(count('Starts','Unmeasured'),422);
  assert.equal(count('Defense','Open'),312);
  assert.equal(count('Reactions','Open'),266);
  assert.equal(count('Signoff','Open · live pacing, input, replay, audio, GPU and device review'),521);
  assert.equal(count('Signoff','Visual review open'),18);
});

test('nine held actions stay distinct from twenty conditional surface events and three ground actions',()=>{
  const rows=targetIds.map(id=>updated.byId.get(id));
  const groundRows=rows.filter(row=>row.Status==='Recorded ground route · quality open');
  const held=rows.filter(row=>row.Status==='Recorded held route · quality open');
  const events=rows.filter(row=>row.Status==='Recorded conditional event · quality open');
  assert.equal(groundRows.length,3);assert.equal(held.length,9);assert.equal(events.length,20);
  for(const row of groundRows){
    assert.match(row.Input,/throw-mat-v1/);
    assert.match(row.Next,/route-audit\.csv/);
  }
  for(const row of held){
    assert.match(row.Input,/Gear > Headbutt/);
    assert.ok(row.Input.includes(row.ID));
    assert.match(row.Input,/ringside-v1 local singles/);
  }
  for(const row of events){
    const drop=row.ID.endsWith('_drop');
    assert.ok(row.Input.includes((drop?'takedown → break:':'split_boot_kick → scenery-hit:')+row.ID));
    assert.match(row.Next,/No separate (drop|leap) button is established/);
  }
  for(const row of rows){
    assert.match(row.Input,/P1@[1-9]\d* P2@[1-9]\d*/);
    assert.match(row.Next,/Recorded fixture only; live quality and user testing remain open/);
    assert.ok(!/accepted|approved/i.test(row.Status));
  }
});

test('missing or duplicate evidence and missing quality identities fail closed',()=>{
  const omit=(csv,id)=>encoded(parseCSV(csv).filter(row=>row[0]!==id));
  assert.throws(()=>reconcile(undefined,omit(ground,'ground')),/ground evidence/);
  assert.throws(()=>reconcile(undefined,ground,omit(ringside,'env_table_leap')),/ringside evidence/);
  const duplicate=parseCSV(ringside);duplicate.push(duplicate[1]);
  assert.throws(()=>reconcile(undefined,ground,encoded(duplicate)),/duplicate/);
  assert.throws(()=>reconcile(original.rows.slice(1)),/539 unique/);
  const missing=structuredClone(original.rows);missing.find(row=>row.ID==='ground').ID='invented_ground';
  assert.throws(()=>reconcile(missing),/missing quality ID ground/);
  const duplicateQuality=[...original.rows.slice(1),original.rows[1]];
  assert.throws(()=>reconcile(duplicateQuality),/539 unique/);
});

test('comparison poses, wrong actions and incomplete ground seat evidence cannot establish a route',()=>{
  for(const [field,value] of [['sampledAction','elbow_drop'],['result','surface-comparison'],
    ['qualityStatus','Staged'],['observations','ground · Singles · Punch · Elbow drop'],['ticks','P1@18'],['ticks','P1@0 P2@18']])
    assert.throws(()=>reconcile(undefined,change(ground,'ground',field,value)),/ground evidence/,field);
});

test('conditional tags cannot be relabeled as independent moves or substituted with a different event',()=>{
  for(const [id,field,value] of [
    ['env_chair_drop','initiatingMove','env_chair_drop'],
    ['env_chair_drop','result','throw'],
    ['env_chair_leap','initiatingMove','takedown'],
    ['env_chair_leap','command','Fly'],
    ['env_bin_thrust','result','break'],
    ['env_bin_thrust','initiatingMove','env_chair_thrust'],
    ['env_bin_thrust','seat2Tick','0'],
    ['env_bin_thrust','piece',''],
  ])assert.throws(()=>reconcile(undefined,ground,change(ringside,id,field,value)),/ringside evidence/,id+' / '+field);
});

test('reconciliation is idempotent, does not mutate inputs and refuses unrelated status changes',()=>{
  const input=structuredClone(original.rows),once=reconcile(input);
  assert.deepEqual(input,original.rows);
  assert.deepEqual(reconcile(once),once);
  const different=structuredClone(original.rows);
  different.find(row=>row.ID==='ground').Status='accepted, pending user testing';
  assert.throws(()=>reconcile(different),/review changed route status/);
});

test('the scoped generator verifies the committed result from outside the repository directory',()=>{
  const result=spawnSync(process.execPath,[fileURLToPath(new URL('../move-route-reconciliation.mjs',import.meta.url)),'--check'],
    {cwd:'/tmp',encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/32 routes: 3 ground actions, 9 held actions, 20 conditional events/);
});
