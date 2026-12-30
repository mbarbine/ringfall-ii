// Detached accounting. This module never runs an owner action.
import {readFileSync} from 'node:fs';

export const states=['NOT STARTED','IN PROGRESS','BLOCKED','IMPLEMENTED, NOT QUALIFIED',
  'QUALIFIED','ACCEPTED, PENDING USER TESTING','USER ACCEPTED','RELEASE APPROVED','DEPLOYED AND VERIFIED'];
const attestations=['human-review','engineering-acceptance','user-acceptance','owner-release','served-bytes'];
const matrix=readFileSync(new URL('../../docs/renaissance/QUALIFICATION-MATRIX.md',import.meta.url),'utf8');
export const gates=matrix.split('\n').filter(s=>/^\| R\d\d \|/.test(s)).map((row,i)=>{
  const [id,scope,entry,commands,exit,review]=row.split('|').slice(1,-1).map(s=>s.trim());
  const checks=commands?.match(/[a-z0-9-]+/g);
  const dependencies=i===13?Array.from({length:13},(_,n)=>'R'+String(n).padStart(2,'0')):entry.match(/R\d\d/g)??[];
  if(id!=='R'+String(i).padStart(2,'0')||!checks?.length||new Set(checks).size!==checks.length||
     !scope||!entry||!review||!exit||dependencies.some(d=>d>=id))
    throw Error('Invalid Renaissance gate definition.');
  return {id,scope,entry,checks,exit,review,dependencies};
});
if(gates.length!==14)throw Error('Missing Renaissance gates.');
export const sha=h=>typeof h==='string'&&/^[a-f0-9]{40}$/.test(h);
export const digest=h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h);

function validateRecords(records,allowed,seen,from,until,verify,attest=false){
  if(!Array.isArray(records)||records.length>allowed.length)throw Error('Unexpected evidence count.');
  const checks=new Set();
  let failed=false,last=from;
  for(const item of records){
    const t=Date.parse(item?.at);
    if(!item||!allowed.includes(item.check)||checks.has(item.check)||
       !['pass','fail','blocked'].includes(item.outcome)||!digest(item.sha256)||seen.has(item.sha256)||
       !Number.isFinite(t)||t<from||t>until||new Date(t).toISOString()!==item.at||
       typeof item.file!=='string'||!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,159}$/.test(item.file)||
       attest&&(allowed[checks.size]!==item.check||t<last)||!verify(item))
      throw Error('Invalid, duplicate, stale or unverified gate evidence.');
    seen.add(item.sha256);
    checks.add(item.check);
    last=Math.max(last,t);
    if(item.outcome!=='pass')failed=true;
  }
  return {failed,count:checks.size,last};
}

export function account({revision,receipt,stabilization,committedAt,now=Date.now(),verify}){
  if(!sha(revision)||!Number.isFinite(committedAt)||committedAt>now||!Number.isFinite(now)||
     !stabilization||stabilization.revision!==revision||stabilization.scope!=='stabilization-pre-user-testing'||
     ![0,1].includes(stabilization.exitCode)||stabilization.accepted!==(stabilization.exitCode===0))
    throw Error('Invalid candidate or stabilization result.');
  if(receipt!==undefined&&(receipt?.kind!=='renaissance-review'||receipt.schema!==1||
     receipt.synthetic!==undefined||receipt.revision!==revision||!Array.isArray(receipt.gates)||
     receipt.gates.length>14||receipt.gates.some(r=>!gates.some(g=>g.id===r?.id))||
     new Set(receipt.gates.map(g=>g.id)).size!==receipt.gates.length))
    throw Error('Use a detached review for this exact revision.');
  const seen=new Set(),rows=[];
  for(const gate of gates){
    const r=receipt?.gates.find(g=>g.id===gate.id)??{status:states[0],evidence:[]};
    const requested=states.indexOf(r.status);
    if(requested<0)throw Error('Unknown engineering state.');
    const measured=validateRecords(r.evidence,gate.checks,seen,committedAt,now,verify);
    const reviewed=validateRecords(r.attestations??[],attestations,seen,measured.last,now,verify,true);
    if(reviewed.count!==Math.max(0,requested-3)||requested===0&&measured.count)
      throw Error('Unexpected or missing attestation.');
    const needs=gate.dependencies.filter(id=>states.indexOf(rows.find(row=>row.id===id)?.status)<4);
    const blocked=measured.failed||reviewed.failed||requested>=4&&(
      measured.count!==gate.checks.length||needs.length>0||
      !stabilization.accepted&&(gate.id==='R13'||requested>=5));
    rows.push({...gate,status:blocked?states[2]:r.status,requested:r.status,needs,
      supplied:measured.count,records:[...r.evidence,...(r.attestations??[])].map(
        ({check,outcome,at,sha256})=>({check,outcome,at,sha256}))});
  }
  return {schema:1,kind:'renaissance-accounting',revision,gates:rows,
    stabilization:stabilization.counts,qualified:rows.filter(r=>states.indexOf(r.status)>=4).length,
    acceptedPendingUser:stabilization.accepted&&rows.every(r=>states.indexOf(r.status)>=5),
    accountingOnly:true,releaseAuthorized:false};
}
