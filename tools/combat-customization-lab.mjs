// tools/combat-customization-lab.mjs
// Offline synthetic preflight coverage; never imported by the game.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {validateExtensionFixture,probeExtensionCompatibility} from './combat-extension-research.mjs';
const segments=['shoulderWidthRatio','upperArmRatio','forearmRatio','thighRatio','shinRatio'];
const ratio=(roles,key)=>Math.max(...roles.map(b=>b[key]))/Math.min(...roles.map(b=>b[key]));
export function validateLab(data,spec){
 if(data.schema!==1||data.status!=='research-only'||!Array.isArray(data.envelopes)||!data.envelopes.length)throw Error('Invalid lab schema');
 const seen=new Set(),fixture={schema:1,status:'research-only',moves:data.envelopes.map(e=>e.move),bodies:data.bodies,arenas:data.arenas,profiles:[]};
 const validated=validateExtensionFixture(fixture,spec);
 if(!validated.bodies.has(data.extraRoleBodyId))throw Error('Missing extra role profile');
 for(const e of data.envelopes){
  if(seen.has(e.move.category)||!Number.isFinite(e.shapeFit?.maxSegmentRatio)||e.shapeFit.maxSegmentRatio<1||e.shapeFit.maxSegmentRatio>3||!Array.isArray(e.requiredAnchorIds)||new Set(e.requiredAnchorIds).size!==e.requiredAnchorIds.length||e.requiredAnchorIds.some(x=>typeof x!=='string'||!/^anchor-[a-z0-9-]+$/.test(x)))throw Error('Invalid envelope '+e.move.id);
  seen.add(e.move.category);
 }
 if(spec.categories.some(c=>!seen.has(c.id)))throw Error('Missing category envelope');
 return validated;
}
export function probeEnvelope(envelope,roles,arena){
 const result=probeExtensionCompatibility(envelope.move,roles,arena),reasons=[...result.reasons];
 if(envelope.requiredAnchorIds.some(id=>!arena.anchorIds.includes(id)))reasons.push('missing-semantic-anchor');
 if(roles.length>1)for(const key of segments)if(ratio(roles,key)>envelope.shapeFit.maxSegmentRatio)reasons.push('segment-ratio:'+key);
 return {status:reasons.length?'design-refusal':'requires-runtime-fit-and-qualification',reasons};
}
export function* labCases(data,spec){
 const valid=validateLab(data,spec),extra=valid.bodies.get(data.extraRoleBodyId);
 for(const e of data.envelopes)for(const arena of data.arenas)for(const actor of data.bodies)for(const receiver of data.bodies){
  const roles=e.move.roleCount===1?[actor]:e.move.roleCount===2?[actor,receiver]:[actor,receiver,...Array(e.move.roleCount-2).fill(extra)];
  const probe=probeEnvelope(e,roles,arena);
  yield {id:e.move.id+'--'+arena.id+'--'+actor.id+'--'+receiver.id,category:e.move.category,arena:arena.id,actor:actor.id,receiverContext:receiver.id,roles:roles.map(b=>b.id),...probe};
 }
}
export function reportLab(data,spec){
 const totals={},reasons={},byCategory={},byArena={},ids=new Set();let count=0;
 const bump=(o,k)=>o[k]=(o[k]??0)+1;
 for(const row of labCases(data,spec)){
  if(ids.has(row.id))throw Error('Duplicate lab case '+row.id);ids.add(row.id);count++;
  bump(totals,row.status);for(const r of row.reasons)bump(reasons,r);
  bump(byCategory[row.category]??={},row.status);bump(byArena[row.arena]??={},row.status);
 }
 return {schema:1,status:'synthetic-preflight-only',baseline:data.baseline,counts:{bodies:data.bodies.length,orderedPairs:data.bodies.length**2,arenas:data.arenas.length,categoryEnvelopes:data.envelopes.length,caseRows:count},totals,reasons,byCategory,byArena,caveat:'Category-envelope preflight only. No actual rig, anchor geometry, collision, reach, legal action, hit, physics, animation, browser, multiplayer or customizer execution. Single-role movement repeats receiver context only; multi-role adds balanced fixtures. No runtime promotion.'};
}
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dir=resolve(root,'docs/research/combat-atlas');
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);if(args.length!==1||!['--check','--write','--cases'].includes(args[0]))throw Error('Usage: node tools/combat-customization-lab.mjs --check|--write|--cases');
 const spec=JSON.parse(await readFile(resolve(dir,'spec.json'),'utf8')),data=JSON.parse(await readFile(resolve(dir,'customization-lab.json'),'utf8'));
 if(args[0]==='--cases'){for(const row of labCases(data,spec))console.log(JSON.stringify(row));}
 else{const report=JSON.stringify(reportLab(data,spec),null,2)+'\n',path=resolve(dir,'customization-lab-report.json');if(args[0]==='--check'){if(await readFile(path,'utf8')!==report)throw Error('Customization lab report drift');}else await writeFile(path,report);console.log(report);}
}
