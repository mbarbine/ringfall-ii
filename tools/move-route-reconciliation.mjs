// tools/move-route-reconciliation.mjs
// Record exact commands separately from conditional events without grading motion quality.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseCSV} from './combat-research-reconcile.mjs';

export const qualityBaseline={bytes:416904,blob:'d8af8f236b52f554f93f41c7e527a39d751f98fb'};
export const routeEvidencePaths={
  ground:'docs/research/combat-atlas/route-audit.csv',
  ringside:'docs/research/combat-atlas/ringside-routes.csv',
};
const groundCommands={ground_head_bop:'Up + Throw',ground:'Right + Throw',ground_punch:'Neutral + Throw'};
const heldFamilies=['chair','bin','ladder','rail','steps','case','pallet','door','speaker'];
export const reconciledRouteIds=Object.freeze([
  ...Object.keys(groundCommands),
  ...heldFamilies.map(family=>'env_'+family+'_thrust'),
  ...[...heldFamilies,'table'].flatMap(family=>['drop','leap'].map(verb=>'env_'+family+'_'+verb)),
]);
const error=message=>{throw Error('Move route reconciliation: '+message);};

function records(csv,required,idField,label) {
  const [header,...values]=parseCSV(csv);
  if(!header||new Set(header).size!==header.length||required.some(key=>!header.includes(key)))
    error('invalid '+label+' columns');
  const rows=values.map(value=>{
    if(value.length!==header.length)error(label+' row width');
    return Object.fromEntries(header.map((key,index)=>[key,value[index]]));
  });
  const byId=new Map();
  for(const row of rows){
    const id=row[idField];
    if(!id||byId.has(id))error('duplicate or empty '+label+' ID '+id);
    byId.set(id,row);
  }
  return {header,rows,byId};
}

export function qualityRows(csv) {
  return records(csv,['ID','Status','Input','Next','Starts','Defense','Reactions','Signoff'],'ID','quality');
}

export function assertQualityBaseline(csv) {
  const bytes=Buffer.from(csv);
  const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  if(bytes.length!==qualityBaseline.bytes||blob!==qualityBaseline.blob)
    error('historical quality baseline identity changed');
  return csv;
}

export function reconcileMoveRoutes(rows,groundCsv,ringsideCsv) {
  const ground=records(groundCsv,['id','qualityStatus','sampledAction','result','observations','ticks','reviewNext'],'id','ground audit').byId;
  const ringside=records(ringsideCsv,['id','venue','piece','command','result','initiatingMove','seat1Tick','seat2Tick'],'id','ringside ledger').byId;
  const byId=new Map(rows.map(row=>[row.ID,row]));
  if(rows.length!==539||byId.size!==539||rows.some(row=>!row.ID))error('expected 539 unique quality IDs');
  const changes=new Map();
  for(const id of reconciledRouteIds){
    const row=byId.get(id);
    if(!row)error('missing quality ID '+id);
    let update;
    if(Object.hasOwn(groundCommands,id)){
      const run=ground.get(id);
      if(!run||run.qualityStatus!=='Route unclear'||run.sampledAction!==id||run.result!=='observed-mat'||
         !run.observations.startsWith(id+' · Singles · '+groundCommands[id]+' · ')||
         !/^P1@[1-9]\d* P2@[1-9]\d*$/.test(run.ticks)||!run.reviewNext.trim())
        error('missing exact both-seat ground evidence for '+id);
      update={
        Status:'Recorded ground route · quality open',
        Input:run.observations+' · downed opponent in reach · throw-mat-v1 · '+run.ticks,
        Next:run.reviewNext+' Route evidence: '+routeEvidencePaths.ground+' (row '+id+'). Recorded fixture only; live quality and user testing remain open.',
      };
    } else {
      const run=ringside.get(id),verb=id.slice(id.lastIndexOf('_')+1),held=verb==='thrust';
      const result=held?'gear-hit':verb==='drop'?'break':'scenery-hit';
      const command=held?'Gear > Headbutt':verb==='drop'?'Grab > Guard + Throw onto fixture':'Right + Fly into fixture';
      const initiator=held?id:verb==='drop'?'takedown':'split_boot_kick';
      if(!run||!run.venue.trim()||!run.piece.trim()||run.command!==command||run.result!==result||
         run.initiatingMove!==initiator||![run.seat1Tick,run.seat2Tick].every(tick=>/^[1-9]\d*$/.test(tick)))
        error('missing exact both-seat ringside evidence for '+id);
      update={
        Status:held?'Recorded held route · quality open':'Recorded conditional event · quality open',
        Input:run.command+' · '+run.venue+'/'+run.piece+' · ringside-v1 local singles · '+
          (held?id:run.initiatingMove+' → '+run.result+':'+id)+' · P1@'+run.seat1Tick+' P2@'+run.seat2Tick,
        Next:'Route evidence: '+routeEvidencePaths.ringside+' (row '+id+'). '+
          (held?'Review pickup custody, held contact, guard/miss, equipment clearance and recovery.':
            'Conditional surface outcome of '+run.initiatingMove+'; verify initiating hit, '+run.result+', defense and recovery together. No separate '+verb+' button is established.')+
          ' Recorded fixture only; live quality and user testing remain open.',
      };
    }
    if(!['Route unclear',update.Status].includes(row.Status))error('review changed route status before overwriting '+id);
    changes.set(id,update);
  }
  return rows.map(row=>changes.has(row.ID)?{...row,...changes.get(row.ID)}:{...row});
}

export function reconcileQualityCsv(csv,groundCsv,ringsideCsv) {
  const {header,rows}=qualityRows(csv);
  const updated=reconcileMoveRoutes(rows,groundCsv,ringsideCsv);
  const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
  return [header,...updated.map(row=>header.map(key=>row[key]))].map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [mode,...extra]=process.argv.slice(2);
  if(!['--check','--write'].includes(mode)||extra.length)error('use --check or --write');
  const root=new URL('../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
  const baseline=assertQualityBaseline(read('docs/research/combat-atlas/quality-baseline.csv'));
  const output=reconcileQualityCsv(baseline,read(routeEvidencePaths.ground),read(routeEvidencePaths.ringside));
  const target=new URL('docs/evidence/move-quality.csv',root);
  if(mode==='--check'){
    if(readFileSync(target,'utf8')!==output)error('current quality CSV differs from the scoped reconciliation');
  }else writeFileSync(target,output);
  console.log((mode==='--check'?'Verified':'Recorded')+' 32 routes: 3 ground actions, 9 held actions, 20 conditional events; 539 IDs and all non-route evidence preserved.');
}
