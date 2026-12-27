// tests/refinement-replay-admission.test.js — Real Ed25519 and aggregate admission.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createHash } from 'node:crypto';
import { sealReplayObservation, verifyReplayObservation, analyzeAdmittedRefinement, REPLAY_EVIDENCE_TTL_MS as TTL } from '../tools/refinement-replay-admission.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const hash=v=>createHash('sha256').update(String(v)).digest('hex');
const revision='a'.repeat(40),rules=39,tableVersion='cpu-diff-v1',createdAt=10000,expiresAt=createdAt+TTL;
const dataset=rows=>({schema:1,revision,rules,tableVersion,rows});
function row(i){const tapeSha256=hash(i);return {source:'player',consent:true,split:'development',sampleId:hash(revision+':'+tapeSha256),context:{input:'touch',device:'phone',private:'secret-name'},replayEvidence:{revision,tapeSha256,expiresAt,origin:'reconstructed-local'},record:{schema:'frwf2.match-telemetry',v:1,rules,difficulty:'normal',difficultyTable:tableVersion,venue:'dome',mode:'singles',lengthTicks:200,result:{winner:0,method:'private-label'},fighters:[{slot:0,control:'human',name:'secret-name',stats:{attempts:{jab:2},raw:'secret-input'}},{slot:1,control:'cpu',stats:{attempts:{kick:1}}}]}};}
const options={privateKey,consentReceiptSha256:hash('producer-consent'),allHumanSeats:true,issuedAt:createdAt+1};
const seal=r=>sealReplayObservation(r,options);
const check=(e,extra={})=>verifyReplayObservation(e,{publicKey,revision,rules,tableVersion,now:createdAt+2,...extra});
test('signed replay projection preserves counts and coarse cohorts but excludes raw input and names',()=>{
  const e=seal(row(1)),r=check(e);assert.equal(r.record.fighters[0].stats.attempts.jab,2);assert.equal(r.context.input,'touch');assert(!JSON.stringify(e).includes('secret'));assert(!JSON.stringify(e).includes('private-label'));assert.equal(r.replayEvidence.expiresAt,expiresAt);
});
test('signature binds consent, split, original expiry, telemetry, revision and key',()=>{
  for(const mutate of [e=>e.payload.observation.split='holdout',e=>e.payload.observation.record.fighters[0].stats.attempts.jab++,e=>e.payload.consentReceiptSha256=hash('other'),e=>e.payload.observation.replayEvidence.expiresAt++,e=>e.payload.extra='raw']){const e=seal(row(1));mutate(e);assert.throws(()=>check(e));}
  assert.throws(()=>check(seal(row(1)),{publicKey:generateKeyPairSync('ed25519').publicKey}),/signature/);
  assert.throws(()=>check(seal(row(1)),{revision:'b'.repeat(40)}),/identity/);
  assert.throws(()=>sealReplayObservation(row(1),{...options,allHumanSeats:false}),/consent/);
  const renamed=row(1);renamed.sampleId=hash('alias');assert.throws(()=>seal(renamed),/identity/);
});
test('retention is exclusive at twelve hours; no future-issued consent or renewal',()=>{
  const e=seal(row(1));assert.equal(check(e,{now:expiresAt-1}).sampleId,row(1).sampleId);
  assert.throws(()=>check(e,{now:expiresAt}),/retention/);assert.throws(()=>check(e,{now:createdAt}),/retention/);
  assert.throws(()=>sealReplayObservation(row(1),{...options,issuedAt:expiresAt}),/consent/);
});
test('operational analysis excludes unsigned and expired data and suppresses raw identity',()=>{
  const signed=Array.from({length:20},(_,i)=>seal(row(i))),clock=()=>createdAt+2;
  const {report,deadline}=analyzeAdmittedRefinement(dataset([...signed,row(99),signed[0]]),{publicKey,now:clock});
  assert.equal(report.player.development.total.matches,20);assert.equal(report.player.development.total.attempts,40);assert.equal(report.duplicates,1);assert.deepEqual(report.replayAdmission,{verified:21,unsigned:1,expired:0});assert.equal(deadline,expiresAt);
  assert(!JSON.stringify(report).includes(signed[0].payload.observation.sampleId));assert.equal(report.proposal,null);
  const expired=analyzeAdmittedRefinement(dataset(signed),{publicKey,now:()=>expiresAt});assert.equal(expired.report.replayAdmission.expired,20);assert.equal(expired.report.uniqueRecords,0);assert.equal(expired.deadline,null);
  assert.throws(()=>analyzeAdmittedRefinement(dataset(signed),{now:clock}),/public key/);
  let calls=0;assert.throws(()=>analyzeAdmittedRefinement(dataset(signed),{publicKey,now:()=>++calls===1?createdAt+2:expiresAt}),/expired during/);
});
test('no bypass via an expired bad signature, raw consent flag, or relabeled source',()=>{
  const bad=seal(row(1));bad.payload.observation.record.fighters[0].stats.attempts.jab=99;
  assert.throws(()=>analyzeAdmittedRefinement(dataset([bad]),{publicKey,now:()=>expiresAt}),/signature/);
  const raw=analyzeAdmittedRefinement(dataset([row(1)]),{now:()=>createdAt+2});assert.equal(raw.report.uniqueRecords,0);assert.equal(raw.report.excluded,1);
  const spoof={...row(1),source:'scheduled-proxy'};assert.throws(()=>analyzeAdmittedRefinement(dataset([spoof]),{now:()=>createdAt+2}));
});

test('real refinement CLI requires the producer key and emits only aggregate evidence',async t=>{
  const {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync}=await import('node:fs');
  const {tmpdir}=await import('node:os'),{join}=await import('node:path'),{spawnSync}=await import('node:child_process');
  const dir=mkdtempSync(join(tmpdir(),'frwf-replay-admission-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const input=join(dir,'input.json'),output=join(dir,'receipt.json'),key=join(dir,'producer.pem');
  const now=Date.now(),signed=Array.from({length:20},(_,i)=>{const r=row(i);r.replayEvidence.expiresAt=now+TTL;return sealReplayObservation(r,{...options,issuedAt:now});});
  writeFileSync(input,JSON.stringify(dataset(signed)),{mode:0o600});writeFileSync(key,publicKey.export({format:'pem',type:'spki'}));
  const run=(...extra)=>spawnSync(process.execPath,['tools/refinement-cycle.mjs','--input',input,'--output',output,'--slot',new Date(Math.floor(now/21600000)*21600000).toISOString(),...extra],{encoding:'utf8'});
  assert.notEqual(run().status,0);assert.equal(existsSync(output),false);
  const result=run('--replay-public-key',key);assert.equal(result.status,0,result.stderr);
  const bytes=readFileSync(output,'utf8'),receipt=JSON.parse(bytes);assert.equal(receipt.report.player.development.total.matches,20);assert.equal(receipt.report.replayAdmission.verified,20);assert.equal(receipt.promotionAuthorized,false);assert(!bytes.includes(signed[0].payload.observation.sampleId));assert(!bytes.includes(signed[0].signature));assert(!bytes.includes('"signature":'));
  assert.notEqual(run('--replay-public-key',key).status,0);assert.equal(readFileSync(output,'utf8'),bytes);
});

test('verified online and group cohorts include every human seat without inventing team winners',()=>{
  const signed=Array.from({length:20},(_,i)=>{const r=row(i);r.record.mode='online';r.record.fighters[1].control='human';r.replayEvidence.origin='reconstructed-authority';return seal(r);});
  const group=Array.from({length:20},(_,i)=>{const r=row(100+i);r.record.mode='tag';r.record.fighters=[0,1,2,3].map(slot=>({slot,control:'human',stats:{attempts:{jab:1}}}));r.replayEvidence.origin='reconstructed-authority';return seal(r);});
  const {report}=analyzeAdmittedRefinement(dataset([...signed,...group]),{publicKey,now:()=>createdAt+2});
  assert.equal(report.player.development.groups['mode/online'].seats,40);assert.equal(report.player.development.groups['mode/tag'].seats,80);assert.equal(report.player.development.groups['mode/tag'].wins,0);assert.equal(report.player.development.groups['mode/tag'].losses,0);
});

test('alternate base64url encodings of the same Ed25519 signature are rejected',()=>{
  const e=seal(row(1)),original=e.signature,alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const index=alphabet.indexOf(original.at(-1));assert.equal(index%16,0);
  e.signature=original.slice(0,-1)+alphabet[index+1];
  assert(Buffer.from(e.signature,'base64url').equals(Buffer.from(original,'base64url')));
  assert.throws(()=>check(e),/signature/);
  assert.throws(()=>analyzeAdmittedRefinement(dataset([e]),{publicKey,now:()=>expiresAt}),/signature/);
});
test('a regressed or invalid final clock cannot release analysis evidence',()=>{
  for(const bad of [createdAt+1,NaN,Infinity,-1,createdAt+2.5]){
    let calls=0;assert.throws(()=>analyzeAdmittedRefinement(dataset([seal(row(1))]),{publicKey,now:()=>calls++===0?createdAt+2:bad}),/clock/);
  }
  let calls=0;assert.throws(()=>analyzeAdmittedRefinement(dataset([]),{now:()=>calls++===0?1000:999}),/clock/);
});
async function cliBoundaryFixture(t){
  const fs=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),{spawnSync}=await import('node:child_process');
  const dir=fs.mkdtempSync(join(tmpdir(),'frwf-analysis-boundary-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=join(dir,'input.json'),output=join(dir,'receipt.json'),key=join(dir,'producer.pem'),at=Date.now();
  const rows=Array.from({length:20},(_,i)=>{const r=row(i);r.replayEvidence.expiresAt=at+TTL;return sealReplayObservation(r,{...options,issuedAt:at});});
  fs.writeFileSync(input,JSON.stringify(dataset(rows)),{mode:0o600});fs.writeFileSync(key,publicKey.export({format:'pem',type:'spki'}));
  const slot=new Date(Math.floor(at/21600000)*21600000).toISOString();
  const run=(source=input,destination=output,publicKeyPath=key)=>spawnSync(process.execPath,['tools/refinement-cycle.mjs','--input',source,'--output',destination,'--slot',slot,'--replay-public-key',publicKeyPath],{encoding:'utf8',timeout:2000});
  return {fs,join,dir,input,output,key,at,slot,run};
}
test('analysis CLI rejects group-readable datasets and exposed output directories',async t=>{
  const f=await cliBoundaryFixture(t),{fs}=f;
  fs.chmodSync(f.input,0o644);const exposed=f.run();assert.notEqual(exposed.status,0);assert.match(exposed.stderr,/Private bounded input/);assert(!fs.existsSync(f.output));fs.chmodSync(f.input,0o600);
  const publicDir=f.join(f.dir,'public');fs.mkdirSync(publicDir,{mode:0o755});fs.chmodSync(publicDir,0o755);const badOutput=f.join(publicDir,'receipt.json'),bad=f.run(f.input,badOutput);
  assert.notEqual(bad.status,0);assert.match(bad.stderr,/Private external/);assert(!fs.existsSync(badOutput));
});
test('analysis CLI rejects symlinked datasets, multiply linked data, and special files promptly',async t=>{
  const f=await cliBoundaryFixture(t),{fs}=f,{execFileSync}=await import('node:child_process');
  const sym=f.join(f.dir,'redirect.json');fs.symlinkSync(f.input,sym);const symlink=f.run(sym);assert.notEqual(symlink.status,0);assert(!fs.existsSync(f.output));
  const hard=f.join(f.dir,'alias.json');fs.linkSync(f.input,hard);assert.notEqual(f.run().status,0);assert(!fs.existsSync(f.output));fs.unlinkSync(hard);
  const fifo=f.join(f.dir,'fifo');execFileSync('mkfifo',['-m','600',fifo]);const blocked=f.run(fifo);assert.equal(blocked.error,undefined);assert.notEqual(blocked.status,0);assert.match(blocked.stderr,/Private bounded input/);assert(!fs.existsSync(f.output));
  const keyFifo=f.run(f.input,f.output,fifo);assert.equal(keyFifo.error,undefined);assert.notEqual(keyFifo.status,0);assert(!fs.existsSync(f.output));
});
test('analysis output cannot enter the checkout and preserves an existing receipt',async t=>{
  const f=await cliBoundaryFixture(t),{fs}=f;
  const inRepo=fs.mkdtempSync(f.join(process.cwd(),'.refinement-test-'));t.after(()=>fs.rmSync(inRepo,{recursive:true,force:true}));
  const target=f.join(inRepo,'receipt.json'),denied=f.run(f.input,target);assert.notEqual(denied.status,0);assert.match(denied.stderr,/Private external/);assert(!fs.existsSync(target));
  fs.writeFileSync(f.output,'existing',{mode:0o600});assert.notEqual(f.run().status,0);assert.equal(fs.readFileSync(f.output,'utf8'),'existing');
  assert.deepEqual(fs.readdirSync(f.dir).filter(n=>n.startsWith('.refinement-')),[]);
});
test('late expiry or rollback during receipt publication leaves no output or staging data',async t=>{
  const f=await cliBoundaryFixture(t),{runRefinementCycle}=await import('../tools/refinement-cycle.mjs');
  // Calls 1–4 cover start, admission start/end and receipt time. The fifth checks
  // before linking the durable staged receipt, and the sixth checks publication.
  for(const [cut,bad] of [[5,f.at+TTL],[6,f.at+TTL],[6,f.at-1]]){
    let calls=0;assert.throws(()=>runRefinementCycle({input:f.input,output:f.output,slot:f.slot,replayPublicKey:f.key,now:()=>++calls<cut?f.at:bad}),/expired|clock/);
    assert(!f.fs.existsSync(f.output));assert.deepEqual(f.fs.readdirSync(f.dir).filter(n=>n.startsWith('.refinement-')),[]);
  }
  const receipt=runRefinementCycle({input:f.input,output:f.output,slot:f.slot,replayPublicKey:f.key,now:()=>f.at});
  assert.equal(receipt.promotionAuthorized,false);assert.equal(f.fs.statSync(f.output).mode&0o777,0o600);assert.equal(f.fs.statSync(f.output).nlink,1);assert.equal(JSON.parse(f.fs.readFileSync(f.output)).report.replayAdmission.verified,20);
});
