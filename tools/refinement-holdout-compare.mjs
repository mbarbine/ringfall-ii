// tools/refinement-holdout-compare.mjs — Pinned, decision-only comparison of matched reciprocal holdouts.
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, fsyncSync, lstatSync, openSync, readSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createProxyPlan, runProxyShard, maxShardPairs } from './refinement-proxy-export.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const MAX_INPUT=16*1024*1024;
function exactPlan(input){
  const plan=createProxyPlan(input);
  if(!same(plan,input)||plan.rosterIds.length!==23||plan.venueIds.length!==5||plan.pairs.length!==1380)throw Error('Exact complete reciprocal plan required');
  return plan;
}
const pin=p=>({revision:p.revision,tableVersion:p.tableVersion,planSha256:p.planSha256});
// Construct before reviewing holdout outcomes. A content hash is not a timestamp or independent attestation.
export function pinHoldoutComparison(baseline,candidate){
  const b=exactPlan(baseline),c=exactPlan(candidate);
  if(b.revision===c.revision&&b.tableVersion===c.tableVersion)throw Error('Distinct candidate identity required');
  if(b.rules!==c.rules||b.slot!==c.slot||!same(b.rosterIds,c.rosterIds)||!same(b.venueIds,c.venueIds)||!same(b.pairs,c.pairs))throw Error('Plans do not contain matched reciprocal fixtures');
  const body={schema:1,kind:'frwf2.holdout-comparison-pin',baseline:pin(b),candidate:pin(c),rules:b.rules,slot:b.slot,holdoutPairs:b.pairs.filter(p=>p.split==='holdout').length,promotionAuthorized:false};
  return {...body,sha256:hash(body)};
}
function validateDataset(plan,data){
  if(data?.schema!==1||data.revision!==plan.revision||data.rules!==plan.rules||data.tableVersion!==plan.tableVersion||!Array.isArray(data.rows)||data.rows.length!==plan.pairs.length*2)throw Error('Exact complete synthetic dataset required');
  const p=data.provenance,local=p?.localExecution,shards=p?.shards;
  if(p?.planSha256!==plan.planSha256||p.promotionAuthorized!==false||local?.schema!==1||!hex(local.manifestSha256)||!Array.isArray(shards)||shards.length!==Math.ceil(plan.pairs.length/maxShardPairs)||local.signedShards!==shards.length)throw Error('Local execution manifest and canonical shard inventory required');
  for(let n=0;n<shards.length;n++){
    const start=n*maxShardPairs,count=Math.min(maxShardPairs,plan.pairs.length-start),shard=shards[n];
    if(shard?.start!==start||shard.count!==count||!hex(shard.sha256))throw Error('Canonical shard identity required');
    let at=start*2;
    const reconstructed=runProxyShard(plan,{start,count,execute:()=>data.rows[at++]?.record});
    if(reconstructed.status!=='passed'||reconstructed.shardSha256!==shard.sha256||!same(reconstructed.rows,data.rows.slice(start*2,(start+count)*2)))throw Error('Dataset row or shard digest mismatch');
  }
  // This verifies completeness and recorded bytes, not the independent provenance of the supplied manifests.
  return {rows:data.rows,datasetSha256:hash(data),manifestSha256:local.manifestSha256};
}
const score=(row,seat)=>row.record.result.winner===null ? .5 : Number(row.record.result.winner===seat);
const attempts=(row,seat)=>Object.values(row.record.fighters.find(f=>f.slot===seat).stats.attempts).reduce((sum,v)=>sum+v,0);
const blank=()=>({bouts:0,wins:0,losses:0,draws:0,ticks:0,proxyAttempts:0});
function add(cell,row,seat){const s=score(row,seat);cell.bouts++;cell.wins+=Number(s===1);cell.losses+=Number(s===0);cell.draws+=Number(s===.5);cell.ticks+=row.record.lengthTicks;cell.proxyAttempts+=attempts(row,seat);}
const round=value=>Math.round(value*1e6)/1e6;
function summarize(cell){const decisive=cell.wins+cell.losses;return {bouts:cell.bouts,wins:cell.wins,losses:cell.losses,draws:cell.draws,decisiveWinRate:decisive?round(cell.wins/decisive):null,proxyScore:round((cell.wins+.5*cell.draws)/cell.bouts),meanTicks:round(cell.ticks/cell.bouts),meanProxyAttempts:round(cell.proxyAttempts/cell.bouts)};}
const pairStats=()=>({pairs:0,improved:0,unchanged:0,worsened:0,scoreDelta:0});
function addPair(stats,base,next){const delta=next-base;stats.pairs++;stats.improved+=Number(delta>0);stats.unchanged+=Number(delta===0);stats.worsened+=Number(delta<0);stats.scoreDelta+=delta;}
function finishPairs(s){return {pairs:s.pairs,proxyScoreIncreased:s.improved,proxyScoreUnchanged:s.unchanged,proxyScoreDecreased:s.worsened,meanProxyScoreDelta:round(s.scoreDelta/s.pairs)};}
const group=()=>({baseline:[blank(),blank()],candidate:[blank(),blank()],paired:pairStats()});
function finishGroup(g){const baseline=g.baseline.map(summarize),candidate=g.candidate.map(summarize);return {baseline,candidate,paired:finishPairs(g.paired),seatScoreGap:{baseline:round(Math.abs(baseline[0].proxyScore-baseline[1].proxyScore)),candidate:round(Math.abs(candidate[0].proxyScore-candidate[1].proxyScore))}};}
export function compareHoldouts({spec,baselinePlan,candidatePlan,baselineDataset,candidateDataset}){
  const expected=pinHoldoutComparison(baselinePlan,candidatePlan);
  if(!same(spec,expected))throw Error('Comparison pin mismatch');
  const b=validateDataset(baselinePlan,baselineDataset),c=validateDataset(candidatePlan,candidateDataset);
  if(b.manifestSha256===c.manifestSha256)throw Error('Distinct execution manifests required');
  const groups=new Map([['all',group()]]);
  for(const pair of baselinePlan.pairs){
    if(pair.split!=='holdout')continue;
    const keys=['all','tier/'+pair.tier,'venue/'+pair.venue,'style/'+pair.style];
    const rows=[b.rows.slice(pair.index*2,pair.index*2+2),c.rows.slice(pair.index*2,pair.index*2+2)];
    for(const key of keys){if(!groups.has(key))groups.set(key,group());const g=groups.get(key);
      for(const seat of [0,1]){add(g.baseline[seat],rows[0][seat],seat);add(g.candidate[seat],rows[1][seat],seat);}
      addPair(g.paired,(score(rows[0][0],0)+score(rows[0][1],1))/2,(score(rows[1][0],0)+score(rows[1][1],1))/2);
    }
  }
  return {schema:1,kind:'frwf2.matched-holdout-comparison',pinSha256:spec.sha256,baseline:{...spec.baseline,datasetSha256:b.datasetSha256,manifestSha256:b.manifestSha256},candidate:{...spec.candidate,datasetSha256:c.datasetSha256,manifestSha256:c.manifestSha256},rules:spec.rules,slot:spec.slot,holdoutPairs:spec.holdoutPairs,holdoutBouts:spec.holdoutPairs*2,groups:Object.fromEntries([...groups].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,g])=>[k,finishGroup(g)])),developmentUsedForMetrics:false,holdoutUsedForTuning:false,reviewRequired:true,promotionAuthorized:false,boundary:'Matched descriptive holdout comparison only. Supplied local manifests and pre-observation independence require separate trusted verification. Higher proxy score is not inherently better gameplay.'};
}
function cli(){
  const {values:v}=parseArgs({strict:true,options:{action:{type:'string'},'baseline-plan':{type:'string'},'candidate-plan':{type:'string'},spec:{type:'string'},'baseline-dataset':{type:'string'},'candidate-dataset':{type:'string'},output:{type:'string'}}});
  if(!['pin','compare'].includes(v.action)||!v['baseline-plan']||!v['candidate-plan']||!v.output||(v.action==='compare'&&(!v.spec||!v['baseline-dataset']||!v['candidate-dataset'])))throw Error('Usage: --action pin|compare --baseline-plan FILE --candidate-plan FILE --output FILE [--spec FILE --baseline-dataset FILE --candidate-dataset FILE]');
  const root=realpathSync(fileURLToPath(new URL('../',import.meta.url))),outside=path=>{const r=relative(root,path);return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r);};
  function read(path){const file=resolve(path);if(!outside(realpathSync(file)))throw Error('Private external input required');const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try{const s=fstatSync(fd);if(!s.isFile()||s.nlink!==1||(s.mode&0o077)!==0||s.size>MAX_INPUT)throw Error('Private bounded input required');const bytes=Buffer.allocUnsafe(MAX_INPUT+1);let n=0;while(n<bytes.length){const k=readSync(fd,bytes,n,bytes.length-n,null);if(!k)break;n+=k;}if(n>MAX_INPUT)throw Error('Input exceeds budget');try{return JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,n)));}catch{throw Error('Malformed holdout input JSON');}}finally{closeSync(fd);}}
  const output=join(realpathSync(dirname(resolve(v.output))),basename(v.output)),parent=lstatSync(dirname(output));
  if(!outside(output)||!parent.isDirectory()||(parent.mode&0o077)!==0)throw Error('Private external output required');
  const baselinePlan=read(v['baseline-plan']),candidatePlan=read(v['candidate-plan']);
  const result=v.action==='pin'?pinHoldoutComparison(baselinePlan,candidatePlan):compareHoldouts({spec:read(v.spec),baselinePlan,candidatePlan,baselineDataset:read(v['baseline-dataset']),candidateDataset:read(v['candidate-dataset'])});
  const fd=openSync(output,'wx',0o600);try{writeFileSync(fd,JSON.stringify(result,null,2)+'\n');fsyncSync(fd);}finally{closeSync(fd);}
  console.log(JSON.stringify({kind:result.kind,holdoutPairs:result.holdoutPairs,output,promotionAuthorized:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)cli();
