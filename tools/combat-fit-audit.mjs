// Locate joint differences against the fixed engine replay without drawing
// coordinates from the candidate or executing scripts in the archive.
import {createHash} from 'node:crypto';
import {deepStrictEqual,ok} from 'node:assert/strict';
import {collections,compareCollection,fitDelta,readRuns,reference,serializeRuns,sidecar} from './combat-fit-reference.mjs';

export const jointOrder=['head','chest','pelvis',...['left','right'].flatMap(side=>
  ['UpperArm','Forearm','Hand','Thigh','Shin','Foot'].map(part=>side+part))];
const digest=value=>createHash('sha256').update(value).digest('hex');

function applyChange(row,change){
  const {index,oldKey,key,changes,patch}=change;
  ok(row.key===oldKey&&Number.isSafeInteger(changes)&&changes>0&&changes<=90*row.size,
    'Invalid comparison target');
  const original=Buffer.from(row.data,'base64'),values=Buffer.from(patch,'base64');
  ok(values.length===changes*4&&values.toString('base64')===patch,'Incomplete comparison');
  for(let i=0;i<values.length;i+=4){
    const offset=values.readUInt16LE(i)*2;
    ok(offset<original.length,'Out-of-range comparison');
    original.writeInt16LE(values.readInt16LE(i+2),offset);
  }
  const restored={...row,key,data:original.toString('base64')};
  // Re-encoding detects duplicate offsets, empty edits, changed order and
  // dishonest peak displacement even if the final bytes happen to match.
  deepStrictEqual(fitDelta(row,restored,index),change,'Comparison coordinates or summary changed');
  return restored;
}

// Only the two canonical group wrappers and JSON data rows are accepted.
// Every coordinate and the reconstructed full-file digest must match the
// independently collected engine reference before considering a new rig.
export function restoreComparisons(source,archives){
  ok(typeof source==='string'&&source.length<=16*1024*1024&&archives.length===collections.length,
    'Expected both fitted collections');
  const lines=source.split('\n');
  let cursor=2;
  const groups=[],pairs=[];
  for(const [i,pin] of collections.entries()){
    const historical=archives[i];
    ok(digest(historical)===pin.original,'Historical identity changed for '+pin.file);
    const rows=readRuns(historical,pin.key);
    ok(lines[cursor++]==='{...'+JSON.stringify(pin)+',changes:[','Wrong reference group');
    let last=-1;
    while(lines[cursor]?.startsWith('{')){
      const change=JSON.parse(lines[cursor++].replace(/,$/,''));
      ok(Number.isSafeInteger(change.index)&&change.index>last&&change.index<rows.length,'Wrong reference row');
      last=change.index;
      rows[last]=applyChange(rows[last],change);
    }
    ok(lines[cursor++]===(i+1===collections.length?']}':']},'),'Incomplete reference group');
    groups.push(compareCollection(pin,historical,rows));
    pairs.push(rows);
  }
  ok(sidecar(groups)===source,'Unexpected reference wrapper or revision');
  return pairs;
}

// Each stored pose is two bodies in action order, fifteen joints apiece,
// XYZ in signed millimetres. A single-axis peak is not a Euclidean distance.
export function locateChange(oldRow,row,index){
  const delta=fitDelta(oldRow,row,index);
  if(!delta)return null;
  const before=Buffer.from(oldRow.data,'base64'),after=Buffer.from(row.data,'base64');
  const samples=[],actors=[new Set(),new Set()];
  let count=0,largest=null;
  for(const [frame,tick] of row.ticks.entries()){
    const changes=[];
    for(let role=0;role<2;role++)for(const [j,joint] of jointOrder.entries()){
      const at=frame*90+role*45+j*3;
      const read=buffer=>[0,1,2].map(offset=>buffer.readInt16LE((at+offset)*2));
      const a=read(before),b=read(after),mm=b.map((v,k)=>v-a[k]);
      if(mm.every(v=>v===0))continue;
      actors[role].add(joint);
      count+=mm.filter(Boolean).length;
      const seat=role?1-row.seat:row.seat;
      const change={seat,actor:row.pair[role],joint,before:a,after:b,delta:mm};
      changes.push(change);
      const squared=mm.reduce((sum,v)=>sum+v*v,0);
      if(!largest||largest.squared<squared)largest={tick,seat,joint,squared};
    }
    if(changes.length)samples.push({tick,fromContact:tick-row.contact,changes});
  }
  ok(count===delta.changes&&largest,'Incomplete coordinate ledger');
  const at=delta.at,role=Number(at%90>=45);
  return {index,id:row.id,action:row.action,seat:row.seat,pair:row.pair,command:row.command,
    tick:row.tick,contact:row.contact,ready:row.ready,before:oldRow.key,after:row.key,
    components:count,joints:actors.map(set=>[...set]),
    peakAxis:{tick:row.ticks[Math.floor(at/90)],seat:role?1-row.seat:row.seat,
      joint:jointOrder[Math.floor(at%45/3)],axis:'xyz'[at%3],mm:delta.peak},
    largest,samples};
}

export function diagnoseFit(pin,baseline,current){
  ok(collections.includes(pin)&&baseline.length===pin.length&&current.length===pin.length,'Fitted coverage drift');
  ok(digest(serializeRuns(pin.key,baseline))===pin.playback,'Unverified engine recording');
  const changes=current.map((r,i)=>locateChange(baseline[i],r,i)).filter(Boolean);
  const observed=digest(serializeRuns(pin.key,current));
  ok((observed===pin.playback)===(changes.length===0),'Unexpected fitted serialization change');
  return {schema:1,kind:'fitted-playback-drift',reference,file:pin.file,expected:pin.playback,observed,
    runs:current.length,changedRows:changes.length,changedScalars:changes.reduce((n,c)=>n+c.components,0),
    changedSamples:changes.reduce((n,c)=>n+c.samples.length,0),changes};
}
