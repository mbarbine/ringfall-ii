import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,readFile,rename,link,symlink,rm,chmod,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {hash,save,json} from '../tools/dockyard/workspace.mjs';
import {retireTraining} from '../tools/renaissance/retire-training.mjs';

async function fixture(t,options={}){
  const parent=await mkdtemp(join(tmpdir(),'frwf-retire-study-'));
  t.after(()=>rm(parent,{recursive:true,force:true}));
  const dir=join(parent,'study'),reg=join(dir,'registry');
  await mkdir(reg,{recursive:true,mode:0o700});
  const permit={sha256:'a'.repeat(64),sourceGroup:'b'.repeat(64),split:'development',
    expiresAt:options.future?'2100-01-01T00:00:00.000Z':'2020-01-01T00:00:00.000Z',
    trainingApproved:true,reviewed:true,rightsRef:'synthetic-fixture'};
  const revision='c'.repeat(40),modelSha256='d'.repeat(64),planSha256='e'.repeat(64);
  const dataset={motion:{source:options.source??'engine-simulation',sourceGroup:permit.sourceGroup,sha256:permit.sha256,
    expiresAt:permit.expiresAt,permitSha256:hash(JSON.stringify(permit))}};
  const manifest={kind:'refinement-learning-pin',schema:1,revision,modelSha256,seed:520,
    scope:'offline-shadow',plan:{revision,seed:520,sha256:planSha256},dataset,datasetSha256:hash(JSON.stringify(dataset)),
    persistentWeights:!!options.persistent,modelBytes:null,promotionAuthorized:false};
  const pin=hash(JSON.stringify(manifest)),file=join(reg,'pin-'+pin+'.json');
  const reservation=join(reg,'holdout-520.json');
  const report={schema:1,kind:'refinement-learning-evaluation',revision,modelSha256,planSha256,
    allStudyChecksPassed:false,promotionAuthorized:false,holdoutUsedForTraining:false};
  const item=JSON.stringify({pin:options.other?'0'.repeat(64):pin,report});
  const reportSha256=hash(item);
  await save(file,JSON.stringify(manifest));
  await save(join(reg,'evaluation-'+reportSha256+'.json'),item);
  await save(reservation,JSON.stringify({pin,planSha256:options.badPlan?'1'.repeat(64):planSha256,promotionAuthorized:false}));
  await save(join(dir,'permit.json'),json({...permit,...options.permit}));
  if(!options.bare){
    await save(join(dir,'train.json'),json({action:'train',revision,pin,modelSha256,persistentWeights:false,
      holdoutRun:false,promotionAuthorized:false}));
    await save(join(dir,'evaluation.json'),json({action:'evaluate',revision,pin,reportSha256,
      allStudyChecksPassed:false,promotionAuthorized:false,...options.evaluation}));
  }
  return {parent,dir,reg,reservation,file};
}

for(const options of [{future:true},{bare:true}])
  test('one confirmed withdrawal or expiry preserves the independent seed reservation',async t=>{
    const {dir,reg,reservation}=await fixture(t,options);
    const before=await readFile(reservation);
    const preview=await retireTraining(dir);
    assert.equal(preview.expired,!options.future);
    assert.equal(preview.removed,false);
    assert.equal(preview.files.length,options.bare?3:5);
    assert.ok(!JSON.stringify(preview).includes('synthetic-fixture'));
    assert.deepEqual(await retireTraining(dir),preview);
    await assert.rejects(retireTraining(dir,'0'.repeat(64)),/confirm/);
    assert.deepEqual(await retireTraining(dir,preview.seal),{...preview,removed:true});
    assert.deepEqual(await readdir(dir),['registry']);
    assert.deepEqual(await readdir(reg),['holdout-520.json']);
    assert.deepEqual(await readFile(reservation),before);
    await assert.rejects(retireTraining(dir,preview.seal));
  });

test('a copied commitment or replaced identical file cannot share a removal permit',async t=>{
  const a=await fixture(t),b=await fixture(t);
  const {seal}=await retireTraining(a.dir);
  await assert.rejects(retireTraining(b.dir,seal),/confirm/);
  const bytes=await readFile(a.file);
  await rename(a.file,join(a.parent,'old'));
  await save(a.file,bytes);
  await assert.rejects(retireTraining(a.dir,seal),/confirm/);
  assert.equal((await readdir(a.reg)).length,3);
});

for(const [name,opts] of Object.entries({
  'human material':{source:'human-capture'},'a different grant':{permit:{rightsRef:'other'}},
  'a different report':{other:true},'an unrelated holdout':{badPlan:true},
  'a persistent model':{persistent:true},'a promoted summary':{evaluation:{promotionAuthorized:true}}
}))test('refuse '+name+' before issuing any preview',async t=>{
  const {dir,reg}=await fixture(t,opts);
  await assert.rejects(retireTraining(dir));
  assert.equal((await readdir(reg)).length,3);
  assert.equal((await readdir(dir)).length,4);
});

for(const change of ['extra','model','symlink','shared','mode','registry','tamper'])
  test('reject an altered '+change+' inventory before removing any record',async t=>{
    const {dir,reg,file,parent}=await fixture(t);
    const {seal}=await retireTraining(dir),external=join(parent,'outside');
    if(change==='extra')await save(join(dir,'notes'),'preserve');
    if(change==='model')await save(join(reg,'model.json'),'preserve');
    if(change==='symlink'){await rename(file,external);await symlink(external,file);}
    if(change==='shared')await link(file,external);
    if(change==='mode')await chmod(file,0o644);
    if(change==='registry'){await rename(reg,external);await symlink(external,reg);}
    if(change==='tamper'){await rename(file,external);await save(file,'{}');}
    await assert.rejects(retireTraining(dir,seal));
    assert.ok((await readdir(dir)).includes('permit.json'));
    assert.ok((await readdir(reg)).includes('holdout-520.json'));
  });
