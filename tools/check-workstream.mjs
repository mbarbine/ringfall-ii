// tools/check-workstream.mjs — Verify exclusive ownership of a committed change set.
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const fullSha=/^[a-f0-9]{40}$/;
const ownerId=/^[a-z][a-z-]*$/;
const fail=message=>{throw Error(message);};
function safePath(path){
  return typeof path==='string'&&path.length>0&&!path.startsWith('/')&&!path.includes('\\')&&
    !path.split('/').some(part=>!part||part==='.'||part==='..'||part==='.git')&&!/[\x00-\x1f\x7f]/.test(path);
}
export function compileOwnership(manifest){
  if(manifest?.schema!==1||!manifest.owners||typeof manifest.owners!=='object'||Array.isArray(manifest.owners)||
     !Object.hasOwn(manifest.owners,manifest.defaultOwner))fail('Invalid ownership manifest');
  const exact=new Map(),prefix=new Map(),branches=new Set();
  for(const [owner,record] of Object.entries(manifest.owners)){
    if(!ownerId.test(owner)||!record||typeof record.branch!=='string'||!safePath(record.branch)||
       branches.has(record.branch)||typeof record.task!=='string'||!record.task.trim()||
       !Array.isArray(record.files)||!Array.isArray(record.prefixes))fail('Invalid or duplicate workstream: '+owner);
    branches.add(record.branch);
    for(const [entries,table,isPrefix] of [[record.files,exact,false],[record.prefixes,prefix,true]]){
      for(const entry of entries){
        if(!safePath(isPrefix&&typeof entry==='string'?entry.replace(/\/$/,''):entry)||table.has(entry))
          fail('Invalid or duplicate ownership selector: '+entry);
        table.set(entry,owner);
      }
    }
  }
  if(!Array.isArray(manifest.frozen)||new Set(manifest.frozen).size!==manifest.frozen.length||manifest.frozen.some(path=>!safePath(typeof path==='string'?path.replace(/\/$/,''):path)))fail('Invalid frozen scope');
  const ordered=[...prefix].sort((a,b)=>b[0].length-a[0].length);
  return {owners:new Set(Object.keys(manifest.owners)),isFrozen:path=>manifest.frozen.some(rule=>rule.endsWith('/')?path.startsWith(rule):path===rule),ownerFor(path){
    if(!safePath(path))fail('Invalid repository path');
    return exact.get(path)??ordered.find(([start])=>path.startsWith(start))?.[1]??manifest.defaultOwner;
  }};
}
export function checkPaths(manifest,owner,paths){
  const policy=compileOwnership(manifest);
  if(!policy.owners.has(owner)||!Array.isArray(paths))fail('Unknown owner or invalid path inventory');
  const files=[...new Set(paths)].sort().map(path=>({path,owner:policy.ownerFor(path)}));
  const violations=files.flatMap(file=>policy.isFrozen(file.path)?[{...file,reason:'frozen'}]:file.owner!==owner?[file]:[]);
  return {owner,status:violations.length?'hold':'pass',files,violations};
}
export function checkCommit({cwd=process.cwd(),owner,base,head}){
  if(!fullSha.test(base??'')||!fullSha.test(head??''))fail('Use exact 40-character commit IDs');
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:16*1024*1024});
  for(const sha of [base,head])if(git('rev-parse','--verify',sha+'^{commit}').trim()!==sha)fail('Not an exact commit');
  try{git('merge-base','--is-ancestor',base,head);}catch{fail('Candidate does not descend from the supplied base');}
  // Read policy from the BASE, never from a candidate that may rewrite its own scope.
  const manifest=JSON.parse(git('show',base+':docs/workstreams/ownership.json'));
  // No rename detection: moving a file touches BOTH source and destination.
  const raw=git('diff','--name-only','-z','--no-renames',base,head,'--');
  const paths=raw.split('\0').filter(Boolean);
  return {schema:1,kind:'workstream-scope',base,head,...checkPaths(manifest,owner,paths),
    limitations:'Committed path ownership only; not a lock, test result, deployment or release acceptance.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const {values}=parseArgs({options:{owner:{type:'string'},base:{type:'string'},head:{type:'string'}},strict:true});
    const report=checkCommit(values);console.log(JSON.stringify(report,null,2));process.exitCode=report.status==='pass'?0:1;
  }catch(error){console.error('Workstream scope: '+error.message);process.exitCode=2;}
}
