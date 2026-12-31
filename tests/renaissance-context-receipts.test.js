import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {contextStudy,examineContextPair,refusalFor,planContextPair} from '../tools/renaissance/context-play-job.mjs';
import {nativeContext,contextIssues} from '../tools/renaissance/context-receipts.mjs';
import {contextCard} from '../tools/renaissance/routes-context-cards.mjs';

const revision='a'.repeat(40),source={revision};
test('an ordinary job must match the entire descriptor on this revision and Node build',()=>{
  for(const extended of [false,true]){
    const job=contextStudy(revision,extended);
    assert.equal(nativeContext(job,source),extended);
    for(const change of [
      {kind:'context-reference'},{revision:'b'.repeat(40)},{inventory:''},{rules:38},{hz:30},
      {arithmetic:'arm-reference-v1'},{node:'v24.0.0-other'},{port:4205},{graphics:'cinema'},
      {releaseAuthorized:true},{book:'extra'},{controls:'tampered'},{schema:4}
    ])assert.throws(()=>nativeContext({...job,...change},source),/ordinary/);
  }
  const bundle={pin:{profile:'arm-reference-v1',sha256:'d'.repeat(64)}};
  assert.throws(()=>nativeContext(contextStudy(revision,true,bundle),source),/ordinary/);
});

test('a read-only verification cannot manufacture missing checkpoints or turn exclusions into trials',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'paired-read-'));
  try{
    const job=contextStudy(revision,true);
    for(const [id,reason] of [['finisher','comparison'],['env_bin_slam','arranged-origin']]){
      const planned=planContextPair(id,1,true);
      const {row,receipts}=await examineContextPair({dir,job,id,seat:1,planned});
      assert.deepEqual(row,{id,seat:1,status:'held',reason,rows:[]});
      assert.deepEqual(receipts,[]);
      assert.deepEqual(refusalFor(id,1,planned),{id,seat:1,unplanned:reason});
      const c={card:contextCard(id,1),row};
      assert.ok(contextIssues(id,[c]).includes('separate-route'));
    }
    const id='aerial',seat=0,planned=planContextPair(id,seat,true);
    await assert.rejects(examineContextPair({dir,job,id,seat,planned}),/Missing context receipt/);
    assert.deepEqual(await readdir(dir),[]);
  }finally{await rm(dir,{recursive:true});}
});

// Exercise the decision table using real plans and explicit mock browser
// rows. Nothing in this fixture enters an evidence writer.
function examples(id){
  const state='b'.repeat(64);
  return [0,1].map(seat=>{
    const planned=planContextPair(id,seat,true);
    const {sample:{card,analysis},plans}=planned;
    const refusal=refusalFor(id,seat,planned);
    const rows=plans.map((p,i)=>{
      const audit=i?analysis.defense:analysis.main;
      return {status:'observed',sha256:state,issues:[],reply:p.reply,early:!audit.start,
        start:p.start,contact:p.at,ready:p.ready,next:p.next,event:audit.contact.n,
        outcome:audit.contact.outcome,loss:audit.loss,attackM:.04,responseM:.06,outside:0,
        surface:audit.start?{status:'observed',kind:card.kind==='cast'?'lift':'strike',peakMm:17}:
          {status:'denied',kind:p.reply},supportSamples:22,peakSupportMm:8,
        crossEngine:{identical:true,firstDifference:null,node:state,browser:state}};
    });
    return {card,analysis,refusal,row:{id,seat,status:'observed',prefix:true,role:card.role,kind:card.kind,rows}};
  });
}

test('each action needs four visible native outcomes, a common prefix and two valid omission controls',()=>{
  const id='aerial',cases=examples(id);
  assert.deepEqual(contextIssues(id,cases),[]);
  assert.deepEqual(contextIssues(id,cases.slice(1)),['missing-seat']);
  assert.deepEqual(contextIssues(id,[...cases,cases[0]]),['missing-seat']);
  for(const alter of [
    t=>t.row.prefix=false,t=>t.row.rows.pop(),t=>t.row.status='held',t=>t.row.role='comparison',
    t=>t.row.rows[0].outside=1,t=>t.row.rows[0].surface.status='held',t=>t.row.rows[1].surface.peakMm=101,
    t=>t.row.rows[1].crossEngine.node='c'.repeat(64),t=>t.row.rows[0].crossEngine.firstDifference=4,
    t=>t.row.rows[1].comparison={},t=>t.row.rows[1].responseM=.0005,t=>t.row.rows[0].attackM=0,
    t=>t.row.rows[1].loss=t.row.rows[0].loss,t=>t.row.rows[1].reply='roll',t=>t.row.rows[1].event++,
    t=>t.row.rows[1].next++,t=>t.row.rows[1].early=true,t=>t.analysis.issues.push('contact'),
    t=>t.analysis.main.start.decision.move='other',t=>t.analysis.defense.start.selected=false,
    t=>t.refusal.originalInstance=false,t=>t.refusal.difference=105,t=>t.refusal.seat=0,
    t=>t.refusal.trialSha256='short',t=>t.refusal.status='held',t=>t.refusal.control='wrong',
    t=>t.refusal.end.same=false,t=>t.refusal.id='other',t=>t.refusal.start++
  ]){
    const changed=structuredClone(cases);
    alter(changed[1]);
    assert.ok(contextIssues(id,changed).length,String(alter));
  }
  const mixed=structuredClone(cases);
  mixed[1].card.opts.seed++;
  assert.throws(()=>contextIssues(id,mixed),/mixed/);
  assert.throws(()=>contextIssues('headbutt',cases),/mixed/);
});

test('an actual denial must precede the second attack and cannot claim landed damage',()=>{
  const id='dockyard_powerslam',cases=examples(id);
  assert.deepEqual(contextIssues(id,cases),[]);
  for(const alter of [
    t=>t.row.rows[1].surface.status='observed',t=>t.row.rows[1].early=false,
    t=>t.row.rows[1].loss=.02,t=>t.row.rows[1].contact++,t=>t.row.rows[1].reply='guard',
    t=>t.row.rows[0].peakSupportMm=103,t=>t.row.rows[0].supportSamples=0,
    t=>t.analysis.defense.start=t.analysis.main.start
  ]){
    const changed=structuredClone(cases);
    alter(changed[0]);
    assert.ok(contextIssues(id,changed).length,String(alter));
  }
});
