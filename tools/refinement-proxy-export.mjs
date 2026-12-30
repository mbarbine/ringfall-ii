// tools/refinement-proxy-export.mjs — Sharded, reciprocal native evaluation datasets.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { openSync, closeSync, constants, fstatSync, lstatSync, readSync, writeFileSync, mkdirSync, rmdirSync, realpathSync } from 'node:fs';
import { dirname, basename, join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { seedBaseForSlot, isExactSyntheticCheckout } from './refinement-runner.mjs';
export { isExactSyntheticCheckout } from './refinement-runner.mjs';
import { DIFFICULTY_TABLES, currentDifficultyTableVersion } from '../src/cpu-difficulty-table.js';

const tiers=['rookie','normal','hard'], splits=['development','holdout'], styles=['veteran','repeater'];
const interval=6*60*60*1000, maxBytes=16*1024*1024, maxShardBytes=1024*1024;
export const maxShardPairs=8;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const integer=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x);
function ids(values,min,max){
  if(!Array.isArray(values)||values.length<min||values.length>max||!values.every(id)||new Set(values).size!==values.length)throw Error('Invalid fixture catalog');
  return [...values].sort();
}
export function createProxyPlan({revision,rules,tableVersion,slot,rosterIds,venueIds}){
  if(!/^[a-f0-9]{40}$/.test(revision??'')||!integer(rules,100000)||rules===0||!Object.hasOwn(DIFFICULTY_TABLES,tableVersion))throw Error('Invalid source or table identity');
  const roster=ids(rosterIds,2,64),venues=ids(venueIds,1,8),base=seedBaseForSlot(slot),cycle=slot/interval;
  const pairs=[];
  for(const [s,split] of splits.entries()){
    let offset=0;
    for(const [t,tier] of tiers.entries())for(const [v,venue] of venues.entries())for(const [a,proxy] of roster.entries())for(const [p,style] of styles.entries()){
      const cpu=roster[(a+1+(cycle+v+t+p+s)%(roster.length-1))%roster.length];
      pairs.push({index:pairs.length,split,tier,venue,proxy,cpu,style,seed:base+(s===0?8000:16000)+offset++});
    }
    if(offset>4000)throw Error('Seed block exhausted');
  }
  const plan={schema:1,kind:'reciprocal-proxy-plan',revision,rules,tableVersion,slot,rosterIds:roster,venueIds:venues,pairs};
  return {...plan,planSha256:hash(plan)};
}
function validatePlan(plan){
  if(!object(plan))throw Error('Invalid plan');
  const expected=createProxyPlan(plan);
  if(JSON.stringify(plan)!==JSON.stringify(expected))throw Error('Plan identity mismatch');
  return expected;
}
function sampleId(plan,pair,seat){return hash([plan.planSha256,pair.index,seat]);}
function projectedRecord(plan,pair,seat,r){
  if(!object(r)||r.schema!=='frwf2.match-telemetry'||r.v!==1||r.rules!==plan.rules||r.seed!==pair.seed||r.venue!==pair.venue||r.difficulty!==pair.tier||r.mode!=='singles'||r.format!=='standard'||r.cpuPolicy!=='brain-v1'||r.difficultyTable!==plan.tableVersion||!integer(r.lengthTicks,36000)||r.lengthTicks===0||!object(r.result)||!(r.result.winner===null||[0,1].includes(r.result.winner))||!Array.isArray(r.fighters)||r.fighters.length!==2)throw Error('Native record identity or result mismatch');
  const fighters=[0,1].map(slot=>{
    const f=r.fighters.find(x=>x?.slot===slot),control=slot===seat?'proxy':'cpu',fighter=slot===seat?pair.proxy:pair.cpu;
    if(!f||f.id!==fighter||f.control!==control||!object(f.stats?.attempts))throw Error('Native seat identity mismatch');
    const attempts=Object.entries(f.stats.attempts);
    if(attempts.length>240||attempts.some(([k,n])=>!/^[a-z][a-z0-9_]{0,95}$/.test(k)||['constructor','prototype'].includes(k)||!integer(n,36000)))throw Error('Invalid native attempts');
    return {slot,id:fighter,control,stats:{attempts:Object.fromEntries(attempts.sort(([a],[b])=>a<b?-1:a>b?1:0))}};
  });
  return {schema:r.schema,v:r.v,rules:r.rules,seed:r.seed,venue:r.venue,difficulty:r.difficulty,mode:r.mode,format:r.format,cpuPolicy:r.cpuPolicy,difficultyTable:r.difficultyTable,lengthTicks:r.lengthTicks,result:{winner:r.result.winner},fighters};
}
function rowFor(plan,pair,seat,record){return {sampleId:sampleId(plan,pair,seat),source:'scheduled-proxy',split:pair.split,record:projectedRecord(plan,pair,seat,record)};}
const seal=shard=>({...shard,shardSha256:hash(shard)});
function verifySeal(shard){if(!object(shard))return false;const {shardSha256,...body}=shard;return shardSha256===hash(body);}
export function runProxyShard(input,{start,count,execute}){
  const plan=validatePlan(input);
  // An executor may observe, but must not rewrite the canonical fixture or later pairs.
  for(const pair of plan.pairs)Object.freeze(pair);
  Object.freeze(plan.pairs);Object.freeze(plan.rosterIds);Object.freeze(plan.venueIds);Object.freeze(plan);
  if(!integer(start)||!integer(count,maxShardPairs)||count<1||start+count>plan.pairs.length||typeof execute!=='function')throw Error('Invalid shard bounds');
  const shard={schema:1,kind:'reciprocal-proxy-shard',planSha256:plan.planSha256,revision:plan.revision,start,count,status:'failed',rows:[],failure:null,promotionAuthorized:false};
  for(const pair of plan.pairs.slice(start,start+count))for(const seat of [0,1]){
    try{shard.rows.push(rowFor(plan,pair,seat,execute(plan,pair,seat)));}
    catch(error){shard.failure={index:pair.index,seat,message:String(error?.message??error).slice(0,500)};return seal(shard);}
  }
  shard.status='passed';return seal(shard);
}
export function assembleProxyDataset(input,shards){
  const plan=validatePlan(input),rows=[],covered=new Set(),receipts=[];
  if(!Array.isArray(shards)||shards.length>plan.pairs.length)throw Error('Invalid shard collection');
  for(const shard of [...shards].sort((a,b)=>a.start-b.start)){
    if(!verifySeal(shard)||shard?.schema!==1||shard.kind!=='reciprocal-proxy-shard'||shard.planSha256!==plan.planSha256||shard.revision!==plan.revision||shard.status!=='passed'||shard.failure!==null||shard.promotionAuthorized!==false||!integer(shard.start)||!integer(shard.count,maxShardPairs)||shard.count<1||shard.start+shard.count>plan.pairs.length||!Array.isArray(shard.rows)||shard.rows.length!==2*shard.count)throw Error('Invalid or failed shard');
    receipts.push({start:shard.start,count:shard.count,sha256:shard.shardSha256});
    for(let i=0;i<shard.count;i++){
      const pair=plan.pairs[shard.start+i];if(covered.has(pair.index))throw Error('Overlapping shard');covered.add(pair.index);
      for(const seat of [0,1]){
        const actual=shard.rows[2*i+seat],expected=rowFor(plan,pair,seat,actual?.record);
        if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Shard row identity mismatch');rows.push(expected);
      }
    }
  }
  if(covered.size!==plan.pairs.length)throw Error('Incomplete dataset: '+covered.size+'/'+plan.pairs.length+' mirrored pairs');
  const result={schema:1,revision:plan.revision,rules:plan.rules,tableVersion:plan.tableVersion,rows,provenance:{planSha256:plan.planSha256,shards:receipts,boundary:'Completeness and content hashes only; execution provenance requires a trusted runner.',promotionAuthorized:false}};
  if(rows.length>20000||Buffer.byteLength(JSON.stringify(result,null,2)+'\n')>maxBytes)throw Error('Dataset exceeds refinement limits');
  return result;
}
export function nativeExecutor(authority,telemetry){
  return (plan,pair,seat)=>{
    const ids=seat===0?[pair.proxy,pair.cpu]:[pair.cpu,pair.proxy];
    // Keep the requested identities independent of the authority's mutable options.
    const m=authority.createMatch({ids:[...ids],rules:plan.rules,mode:'singles',format:'standard',venue:pair.venue,seed:pair.seed,difficulty:pair.tier,cpuPolicy:'brain-v1',difficultyTable:plan.tableVersion});
    const playersMatch=()=>Array.isArray(m.players)&&m.players.length===2&&m.players.every((f,i)=>f.slot===i&&f.id===ids[i]);
    const finite=()=>m.players.every(p=>[p.x,p.z,p.hp,p.stamina].every(Number.isFinite));
    const fixtureMatches=()=>m.version===plan.rules&&m.options?.rules===plan.rules&&m.options?.venue===pair.venue&&m.options?.seed===pair.seed&&m.options?.difficultyTable===plan.tableVersion&&m.options?.difficulty===pair.tier&&m.options?.cpuPolicy==='brain-v1'&&m.options?.mode==='singles'&&m.options?.format==='standard'&&Array.isArray(m.options.ids)&&m.options.ids.length===2&&m.options.ids[0]===ids[0]&&m.options.ids[1]===ids[1];
    if(!fixtureMatches()||m.tick!==0||m.result!==null||!playersMatch())throw Error('Authority silently changed fixture');
    if(!integer(m.limit,36000)||m.limit===0)throw Error('Invalid native match limit');
    if(!finite())throw Error('Nonfinite native state');
    const observations=telemetry.createMatchTelemetry(),limit=m.limit,cap=Math.min(36000,limit+3600);
    // Command generation and telemetry may observe, but not rewrite selected authoritative fields.
    const withoutAuthorityMutation=(operation,label)=>{
      const tick=m.tick,result=m.result,winner=result?.winner,resultTick=result?.tick,method=result?.method;
      const fighters=m.players.map(f=>({f,x:f.x,z:f.z,hp:f.hp,stamina:f.stamina,mode:f.mode}));
      const value=operation();
      if(m.tick!==tick||m.result!==result||m.result?.winner!==winner||m.result?.tick!==resultTick||m.result?.method!==method||m.limit!==limit||!fixtureMatches()||!playersMatch()||!finite()||fighters.some((saved,i)=>{const f=m.players[i];return f!==saved.f||!['x','z','hp','stamina','mode'].every(k=>Object.is(f[k],saved[k]));}))throw Error(label+' mutated authority');
      return value;
    };
    while(!m.result&&m.tick<cap){
      const f=m.players[seat],p=m.players[1-seat],d=Math.hypot(p.x-f.x,p.z-f.z)||1;
      const before=m.tick;
      const command=withoutAuthorityMutation(()=>pair.style==='veteran'?authority.bot(m,f):f.mode!=='ready'?{}:d>1.25?{x:(p.x-f.x)/d,z:(p.z-f.z)/d,run:d>3}:{act:'punch'},'Command generation');
      authority.step(m,{[seat]:command});
      if(m.tick!==before+1)throw Error('Native tick did not advance exactly once');
      if(!fixtureMatches()||m.limit!==limit)throw Error('Native fixture identity changed');
      if(!playersMatch())throw Error('Native fighter identity changed');
      if(!finite())throw Error('Nonfinite native state');
      withoutAuthorityMutation(()=>telemetry.observeMatch(observations,m),'Telemetry');
    }
    if(!m.result)throw Error('Unfinished native match');
    if(![null,0,1].includes(m.result.winner)||m.result.tick!==m.tick||typeof m.result.method!=='string'||!m.result.method)throw Error('Invalid native terminal result');
    const record=withoutAuthorityMutation(()=>telemetry.finishMatchRecord(observations,m,seat===0?['proxy','cpu']:['cpu','proxy']),'Telemetry');
    if(record?.lengthTicks!==m.tick||record?.result?.winner!==m.result.winner)throw Error('Native telemetry terminal mismatch');
    return record;
  };
}
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024}).trim();
const outside=(root,file)=>{const r=relative(root,file);return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r);};
// Read a bounded, stable private descriptor snapshot; metadata checks are not a same-user race lock.
const privateDirectory=info=>info?.isDirectory()&&(info.mode&0o077n)===0n;
const privateInput=info=>info?.isFile()&&info.nlink===1n&&(info.mode&0o077n)===0n;
const sameInput=(a,b)=>privateInput(a)&&privateInput(b)&&
  ['dev','ino','mode','nlink','size','mtimeNs','ctimeNs'].every(key=>a[key]===b[key]);
export function readPrivateArtifact(root,file,limit=maxBytes){
  if(!Number.isSafeInteger(limit)||limit<0||limit>maxBytes)throw Error('Invalid private artifact budget');
  const requested=resolve(file),parent=realpathSync(dirname(requested)),path=join(parent,basename(requested));
  const dir=lstatSync(parent,{bigint:true}),before=lstatSync(path,{bigint:true,throwIfNoEntry:false});
  if(!outside(root,requested)||!outside(root,path)||!privateDirectory(dir)||!privateInput(before))throw Error('Private external regular input required');
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const info=fstatSync(fd,{bigint:true});
    if(!sameInput(before,info))throw Error('Input identity or metadata changed before reading');
    if(info.size>BigInt(limit))throw Error('Private bounded input required');
    const size=Number(info.size),bytes=Buffer.allocUnsafe(size+1);let n=0;
    while(n<bytes.length){const count=readSync(fd,bytes,n,bytes.length-n,null);if(!count)break;n+=count;}
    if(n!==size)throw Error('Input size changed while reading');
    const after=fstatSync(fd,{bigint:true}),pathAfter=lstatSync(path,{bigint:true,throwIfNoEntry:false});
    const dirAfter=lstatSync(parent,{bigint:true,throwIfNoEntry:false});
    if(!sameInput(info,after)||!sameInput(after,pathAfter)||!privateDirectory(dirAfter)||dir.dev!==dirAfter.dev||dir.ino!==dirAfter.ino||dir.mode!==dirAfter.mode||realpathSync(dirname(requested))!==parent)throw Error('Input identity or metadata changed while reading');
    return bytes.subarray(0,n);
  }finally{closeSync(fd);}
}
function readPrivateJson(root,file,limit=maxBytes){
  const bytes=readPrivateArtifact(root,file,limit);
  return {value:JSON.parse(bytes),size:bytes.length};
}
function readShards(root,plan,paths){
  if(paths.length>plan.pairs.length)throw Error('Too many shards');
  let remaining=2*maxBytes;
  return paths.map(file=>{const {value,size}=readPrivateJson(root,file,Math.min(maxShardBytes,remaining));remaining-=size;return value;});
}
function number(value){if(!/^\d+$/.test(value??''))throw Error('Explicit integer required');return Number(value);}
async function cli(){
  const {values:v}=parseArgs({strict:true,options:{action:{type:'string'},slot:{type:'string'},plan:{type:'string'},shard:{type:'string',multiple:true},start:{type:'string'},count:{type:'string'},output:{type:'string'}}});
  if(!['plan','run','assemble'].includes(v.action)||!v.output)throw Error('Usage: --action plan|run|assemble --output FILE');
  const root=realpathSync(fileURLToPath(new URL('../',import.meta.url))),requested=resolve(v.output),parentPath=realpathSync(dirname(requested)),output=join(parentPath,basename(requested));
  const parent=lstatSync(parentPath,{bigint:true});
  if(!outside(root,requested)||!outside(root,output)||!privateDirectory(parent))throw Error('Private external output directory required');
  const out=openSync(output,'wx',0o600);let lock;
  try{
    const opened=fstatSync(out,{bigint:true});
    // Recheck the reserved descriptor and destination before writing and before reporting success.
    // Detection is not an atomic publication protocol or protection from an arbitrary same-user race.
    const verifyOutput=size=>{
      const current=fstatSync(out,{bigint:true}),atPath=lstatSync(output,{bigint:true,throwIfNoEntry:false}),dir=lstatSync(parentPath,{bigint:true,throwIfNoEntry:false});
      if(!sameInput(current,atPath)||!privateInput(opened)||current.dev!==opened.dev||current.ino!==opened.ino||current.mode!==opened.mode||current.size!==size||!privateDirectory(dir)||dir.dev!==parent.dev||dir.ino!==parent.ino||dir.mode!==parent.mode||realpathSync(dirname(requested))!==parentPath)throw Error('Output identity or metadata changed');
    };
    verifyOutput(0n);
    let result;
    if(v.action==='assemble'){if(!v.plan||!v.shard?.length)throw Error('Plan and shards required');const plan=validatePlan(readPrivateJson(root,v.plan).value);result=assembleProxyDataset(plan,readShards(root,plan,v.shard));}
    else{
      if(git(root,'rev-parse','--show-toplevel')!==root)throw Error('Exact checkout required');
      const revision=git(root,'rev-parse','HEAD'),lockPath=join(root,'.frwf-checkout.lock');mkdirSync(lockPath);lock=lockPath;
      if(!isExactSyntheticCheckout(root,revision))throw Error('Dirty checkout');
      const league=await import('../src/league.js');
      if(v.action==='plan'&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v.slot??''))throw Error('Explicit UTC slot required');
      const supplied=v.action==='run'?validatePlan(readPrivateJson(root,v.plan).value):null;
      const slot=v.action==='plan'?Date.parse(v.slot):supplied.slot;
      const plan=createProxyPlan({revision,rules:league.currentRules,tableVersion:currentDifficultyTableVersion,slot,rosterIds:Object.keys(league.fighters),venueIds:Object.keys(league.venues)});
      if(v.action==='plan')result=plan;
      else{
        if(JSON.stringify(supplied)!==JSON.stringify(plan))throw Error('Plan does not match checkout');
        result=runProxyShard(plan,{start:number(v.start),count:number(v.count),execute:nativeExecutor(await import('../src/simulation.js'),await import('../src/match-telemetry.js'))});
        if(result.status!=='passed')process.exitCode=1;
      }
      if(!isExactSyntheticCheckout(root,revision))throw Error('Checkout identity changed during evaluation');
    }
    const bytes=JSON.stringify(result,null,2)+'\n',size=Buffer.byteLength(bytes);if(size>(v.action==='run'?maxShardBytes:maxBytes))throw Error('Output exceeds byte budget');
    verifyOutput(0n);writeFileSync(out,bytes);verifyOutput(BigInt(size));
    console.log(JSON.stringify({action:v.action,status:result.status??'written',output,promotionAuthorized:false}));
  }finally{closeSync(out);if(lock)rmdirSync(lock);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await cli();
