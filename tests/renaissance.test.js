import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {account,gates,states} from '../tools/renaissance/gates.mjs';
import {observations} from '../tools/renaissance/observations.mjs';
import {html} from '../tools/renaissance/report.mjs';
import {bookings,issues} from '../tools/renaissance/strike-sweep.mjs';
import {sweptEntry} from '../tools/dockyard/landing-study.js';
import {disagreement} from '../tools/renaissance/physics/measure.mjs';

const revision='a'.repeat(40),artifact='b'.repeat(64);
const now=Date.parse('2026-12-29T15:00:00Z');
const stabilization={revision,scope:'stabilization-pre-user-testing',exitCode:1,accepted:false,counts:{}};
const base={revision,stabilization,committedAt:now-1000,now,verify:r=>r.file===r.check+'.txt'};
const receipt=rows=>({...base,receipt:{schema:1,kind:'renaissance-review',revision,gates:rows}});
const evidence=(check,id='')=>({check,at:new Date(now).toISOString(),file:check+'.txt',outcome:'pass',
  sha256:createHash('sha256').update(id+check).digest('hex')});
const qualify=(gate,level=4)=>({id:gate.id,status:states[level],evidence:gate.checks.map(c=>evidence(c,gate.id)),
  attestations:['human-review','engineering-acceptance','user-acceptance','owner-release','served-bytes']
    .slice(0,level-3).map(c=>evidence(c,gate.id))});

test('R gates cannot create F acceptance or authorize a release, even with complete fixture records',()=>{
  const missing=account(base);
  assert.equal(missing.gates.length,14);
  assert.ok(missing.gates.every(g=>g.status==='NOT STARTED'&&g.entry&&g.exit&&g.review));
  assert.equal(missing.qualified,0);
  const all=receipt(gates.map(g=>qualify(g)));
  assert.equal(account(all).qualified,13);
  assert.equal(account(all).gates[13].status,'BLOCKED');
  assert.equal(account(receipt([qualify(gates[3])])).qualified,0);
  const user=receipt(gates.map(g=>qualify(g,5)));
  assert.equal(account(user).qualified,0);
  const full=account({...user,stabilization:{...stabilization,accepted:true,exitCode:0}});
  assert.equal(full.acceptedPendingUser,true);
  assert.equal(full.releaseAuthorized,false);
});
test('partial, stale, unverified or duplicate measurements never confer qualification',()=>{
  const gate=gates[0];
  for(const change of [r=>r.evidence.pop(),r=>r.evidence[1].outcome='fail',r=>r.attestations[0].outcome='blocked']){
    const record=qualify(gate);change(record);
    assert.equal(account(receipt([record])).gates[0].status,'BLOCKED');
  }
  for(const change of [r=>r.status='complete',r=>r.evidence.push(r.evidence[0]),
    r=>r.attestations=[],r=>r.evidence[1].file='../file',r=>r.evidence[1].file='other.txt',
    r=>r.evidence[1].sha256=r.evidence[0].sha256,r=>r.evidence[1].at=new Date(now+1).toISOString(),
    r=>r.evidence[1].at=new Date(now-2000).toISOString()]){
    const record=qualify(gate);change(record);
    assert.throws(()=>account(receipt([record])));
  }
  assert.throws(()=>account({...receipt([]),revision:'f'.repeat(40)}));
  assert.throws(()=>account(receipt([qualify(gate),qualify(gate)])));
  assert.throws(()=>account({...base,receipt:{...receipt([]).receipt,synthetic:true}}));
});
test('motion and model summaries retain negative results and exclude commands, private paths and raw video',()=>{
  const take={schema:1,revision,source:'engine-simulation',compiler:'dockyard-1.0.0',canPublish:false,
    private:true,expiresAt:new Date(now+1000).toISOString(),sha256:artifact,cameras:[{held:[]}],
    holds:['grip'],video:'secret video',detector:'../../../private',commands:'raw player input'};
  const [motion]=observations(take,revision,artifact,now);
  assert.equal(motion.state,'Review hold');
  assert.doesNotMatch(JSON.stringify(motion),/secret|private|player input/);
  assert.throws(()=>observations(take,revision,artifact,now+1000));
  assert.throws(()=>observations({...take,source:'authorized-video'},revision,artifact,now));
  assert.throws(()=>observations(take,'a'.repeat(39)+'c',artifact,now));
  const stats={revision,kind:'refinement-learning-evaluation',modelSha256:artifact,
    utilityDelta:{mean:-.1,interval95:[-.2,0]},checks:{pace:false},allStudyChecksPassed:false,
    promotionAuthorized:false,replays:['private']};
  const [model]=observations(stats,revision,artifact,now);
  assert.equal(model.metrics['Failed checks'],'pace');
  assert.equal(model.state,'Review hold');
  assert.doesNotMatch(JSON.stringify(model),/private/);
  assert.throws(()=>observations({...stats,promotionAuthorized:true},revision,artifact,now));
});
test('provider fallback, different cameras and broken room continuity stay visible without paths or weights',()=>{
  const measured=requested=>({requested,status:'measured',confirmed:true,timings:{count:512,p95:.05},
    deadlineMisses:0,fallbacks:0,mismatches:0,scoreMismatches:0,weights:'private'});
  const model={kind:'renaissance-onnx',revision,schema:1,pin:artifact,modelSha256:artifact,graphSha256:artifact,
    rules:39,source:'synthetic-development',samples:512,promotionAuthorized:false,providers:{
      javascript:measured('javascript'),wasm:measured('wasm'),webgpu:{...measured('webgpu'),confirmed:false}}};
  const outputs=observations(model,revision,artifact);
  assert.deepEqual(outputs.map(r=>r.state),['Observed','Observed','Review hold']);
  assert.throws(()=>observations({...model,providers:{}},revision,artifact));
  const shot={path:'private',sha256:artifact};
  const still=observations({kind:'renaissance-comparison',schema:1,revision,authorityHz:60,baseline:revision,
    fixture:'dockyard_powerslam',profile:'cinema',frames:[{phase:'load',angle:'Hard cam',baseline:shot,candidate:shot,
      sameAuthority:true,samePose:true,sameCamera:false,sameLighting:true}]},revision,artifact);
  assert.equal(still[0].state,'Review hold');
  const rooms=observations({kind:'renaissance-brawl',schema:1,revision,format:'brawl',authorityHz:60,
    passed:false,clients:[{samples:[],invite:'private'},{samples:[]}]},revision,artifact);
  assert.ok(rooms.every(r=>r.state==='Review hold'));
  assert.doesNotMatch(JSON.stringify([outputs,still,rooms]),/private/);
});
test('the responsiveness aggregate separates eligible starts from mixed card and frame budgets',()=>{
  const input={kind:'renaissance-endurance',schema:1,revision,mode:'responsiveness',quality:'auto',
    authorityHz:60,passed:true,cards:[{samples:[{keyboardToObservedP95Ms:180}],fps:40}],
    latency:{passed:true,issues:[],rows:[{device:'private'}],counts:{eligibleSubmissions:120},
      metrics:{eligiblePressToStartP95Ms:20,eligiblePressSamples:120,fixedStepHz:60}}};
  const [performance,control]=observations(input,revision,artifact);
  assert.equal(performance.state,'Review hold');
  assert.equal(control.state,'Observed');
  assert.equal(control.metrics.Eligible,120);
  assert.doesNotMatch(JSON.stringify(control),/private/);
  for(const change of [{eligiblePressSamples:99},{eligiblePressToStartP95Ms:null},{fixedStepHz:30}]){
    const copy=structuredClone(input);Object.assign(copy.latency.metrics,change);
    assert.equal(observations(copy,revision,artifact)[1].state,'Review hold');
  }
});
test('offline rendering uses a complete script hash and resists script terminators in file data',()=>{
  const result=html({test:'</script><img src=x>'});
  const source=result.match(/<script>([\s\S]*?)<\/script>/)[1];
  const sum=createHash('sha256').update(source).digest('base64');
  assert.ok(result.includes("script-src 'sha256-"+sum+"'"));
  assert.ok(result.includes("default-src 'none'"));
  assert.doesNotMatch(result,/<img|unsafe-inline|innerHTML|localStorage|fetch\(/);
});
test('standing sweep covers every original fighter, seat, floor and result, and keeps failures visible',()=>{
  const cases=[...bookings()];
  assert.equal(cases.length,1380);
  assert.equal(new Set(cases.map(c=>c.ids[c.seat])).size,23);
  assert.equal(new Set(cases.map(c=>c.venue)).size,5);
  assert.equal(new Set(cases.map(c=>c.seed)).size,1380);
  assert.equal(new Set(cases.map(c=>[c.ids[c.seat],c.venue,c.seat,c.act,c.defense].join())).size,1380);
  assert.equal([...bookings('focus')].length,12);
  const good={replay:true,rows:1,decision:'started',seat:0,start:3,acceptedAt:3,active:11,
    recovery:20,end:28,ready:[28,31],frames:4,motionM:.2,peakM:.1,contact:11,
    defense:'hit',outcome:'hit',target:1,gapM:.2,damage:4,damagedAt:11,reaction:{reacted:true}};
  assert.deepEqual(issues(good),[]);
  for(const patch of [{start:12},{invalid:1},{frames:1},{replay:false},{target:0},{gapM:NaN},
    {damage:0},{ready:[28,null]},{defense:'short'},{outcome:'miss'}])
    assert.ok(issues({...good,...patch}).length>0);
});
test('linear sweep reports entry even with clear endpoints and is invariant to common translation',()=>{
  const o=[0,0,0];
  assert.equal(sweptEntry([-2,0,0],[2,0,0],o,o,1),.25);
  assert.equal(sweptEntry([-2,1,0],[2,1,0],o,o,1),.5);
  assert.equal(sweptEntry(o,o,o,o,.3),0);
  assert.equal(sweptEntry([1,0,0],[2,0,0],o,o,.9),null);
  assert.equal(sweptEntry([1,0,0],[1,0,0],o,o,.9),null);
  assert.throws(()=>sweptEntry([NaN,0,0],o,o,o,1));
  for(let i=1;i<=50;i++){
    const s=i*.25,d=1+i/50;
    assert.ok(Math.abs(sweptEntry([-d,s,s],[d+s,s,s],[0,s,s],[s,s,s],d/4)-.375)<1e-9);
  }
});
test('a false positive, a missed crossing and a late crossing remain distinct in physics comparisons',()=>{
  assert.equal(disagreement(null,null),null);
  assert.equal(disagreement(0,0),null);
  assert.equal(disagreement(0,.0002),null);
  assert.equal(disagreement(.43,null),'missed');
  assert.equal(disagreement(null,0),'extra');
  assert.equal(disagreement(.43,.5),'timing');
  assert.equal(disagreement(null,1.1),'invalid');
});
