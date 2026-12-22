// tools/combat-extension-research.mjs
// Design-only compatibility probe. Never import from the live simulation.
import contract from '../docs/research/combat-atlas/extension-contract.schema.json' with {type:'json'};

const definitions=contract.$defs;
const moveFields=definitions.move.properties;
const ratios=Object.keys(moveFields.bodyFit.properties.roles.items.properties);
function checkShape(record,definition,label){
 if(!record||typeof record!=='object'||Array.isArray(record)||
    definition.required?.some(field=>!Object.hasOwn(record,field))||
    Object.keys(record).some(field=>!Object.hasOwn(definition.properties,field)))throw Error('Unexpected or missing field in '+label);
}
const capabilities=new Set(['open','ring','vertical','prop','multi','ground']);
const key=/^[a-z0-9][a-z0-9-]{1,95}$/;
const bounded=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
function idMap(rows,label){
 if(!Array.isArray(rows))throw Error('Invalid '+label);
 const map=new Map();
 for(const row of rows){checkShape(row,definitions[label],label);if(typeof row.id!=='string'||!key.test(row.id)||map.has(row.id)||row.status!=='research-only')throw Error('Invalid/duplicate '+label+' ID');map.set(row.id,row);}
 return map;
}
const unique=(xs,predicate)=>Array.isArray(xs)&&new Set(xs).size===xs.length&&xs.every(predicate);
export function validateExtensionFixture(data,spec){
 checkShape(data,contract,'extension');
 if(data.schema!==1||data.status!=='research-only')throw Error('Research-only schema required');
 const bodies=idMap(data.bodies,'body'),arenas=idMap(data.arenas,'arena'),moves=idMap(data.moves,'move'),profiles=idMap(data.profiles,'profile');
 const candidates=new Map(spec.moves.map(x=>[x.id,x])),styles=new Set(spec.styles.map(x=>x.id)),cats=new Set(spec.categories.map(x=>x.id));
 for(const b of bodies.values()){
  if(!bounded(b.heightM,1.2,2.4)||!bounded(b.massKg,35,240)||typeof b.rigProfile!=='string'||!b.rigProfile||!ratios.every(k=>bounded(b[k],.55,1.8)))throw Error('Invalid body proportions '+b.id);
 }
 for(const a of arenas.values()){
  if(!bounded(a.widthM,2,100)||!bounded(a.depthM,2,100)||!bounded(a.clearanceM,1,20)||!unique(a.capabilities,c=>capabilities.has(c))||!unique(a.anchorIds,x=>typeof x==='string'&&key.test(x))||a.anchorIds.length>256||typeof a.surface!=='string'||!a.surface)throw Error('Invalid arena '+a.id);
 }
 for(const m of moves.values()){
  if(!Number.isSafeInteger(m.catalogVersion)||m.catalogVersion<1||!cats.has(m.category)||candidates.get(m.researchCandidateId)?.category!==m.category||!unique(m.requiredCapabilities,c=>capabilities.has(c))||!Number.isInteger(m.roleCount)||m.roleCount<1||m.roleCount>4)throw Error('Invalid move '+m.id);
  const b=m.bodyFit,a=m.sceneFit,p=m.phaseMarkers,ph=[p?.start,p?.contact,p?.release,p?.recover];
  checkShape(b,moveFields.bodyFit,'bodyFit');
  checkShape(a,moveFields.sceneFit,'sceneFit');
  checkShape(p,moveFields.phaseMarkers,'phaseMarkers');
  if(a.requiredAnchors!==undefined&&(!unique(a.requiredAnchors,x=>typeof x==='string'&&key.test(x))||a.requiredAnchors.length>256))
   throw Error('Invalid anchor requirements '+m.id);
  if(b.roles!==undefined){
   if(!Array.isArray(b.roles)||b.roles.length!==m.roleCount)throw Error('Invalid ordered role count '+m.id);
   for(const role of b.roles){
    checkShape(role,moveFields.bodyFit.properties.roles.items,'role');
    for(const range of Object.values(role)){
     if(!Array.isArray(range)||range.length!==2||!bounded(range[0],.55,1.8)||!bounded(range[1],range[0],1.8))
      throw Error('Invalid role range '+m.id);
    }
   }
  }
  if(!bounded(b?.maxHeightRatio,1,3)||!bounded(b?.maxMassRatio,1,4)||!bounded(a?.minClearanceM,0,20)||!bounded(a?.minWidthM,0,100)||!bounded(a?.minDepthM,0,100)||!ph.every(x=>bounded(x,0,1))||ph.some((x,i)=>i&&x<ph[i-1])||!unique(m.defenseRoutes,x=>['guard','evade','interrupt','escape','refuse'].includes(x))||!Array.isArray(m.motionRefs)||m.motionRefs.length>32||m.motionRefs.some(x=>typeof x!=='string'))throw Error('Invalid fit/phase contract '+m.id);
 }
 for(const p of profiles.values()){
  if(!unique(p.stylePackRefs,x=>styles.has(x))||!unique(p.candidateIds,x=>candidates.has(x))||!p.categoryWeights||typeof p.categoryWeights!=='object'||Array.isArray(p.categoryWeights)||Object.entries(p.categoryWeights).some(([k,w])=>!cats.has(k)||!bounded(w,0,10)))throw Error('Invalid style profile '+p.id);
 }
 return {bodies,arenas,moves,profiles};
}
// A conservative design filter, not actual IK, physics, legality or hit resolution.
export function probeExtensionCompatibility(move,roles,arena){
 const reasons=[];
 if(roles.length!==move.roleCount)reasons.push('role-count');
 if(move.requiredCapabilities.some(c=>!arena.capabilities.includes(c)))reasons.push('arena-capability');
 for(const anchor of move.sceneFit.requiredAnchors??[]){
  if(!arena.anchorIds.includes(anchor))reasons.push('missing-anchor:'+anchor);
 }
 for(const [index,bounds] of (move.bodyFit.roles??[]).entries()){
  if(!roles[index])continue;
  for(const ratio of ratios){
   if(bounds[ratio]&&!bounded(roles[index][ratio],...bounds[ratio]))reasons.push('role-'+index+':'+ratio);
  }
 }
 if(arena.widthM<move.sceneFit.minWidthM||arena.depthM<move.sceneFit.minDepthM)reasons.push('arena-footprint');
 if(arena.clearanceM<move.sceneFit.minClearanceM)reasons.push('arena-clearance');
 if(roles.length){
  const h=roles.map(b=>b.heightM),m=roles.map(b=>b.massKg);
  if(Math.max(...h)/Math.min(...h)>move.bodyFit.maxHeightRatio)reasons.push('body-height-ratio');
  if(Math.max(...m)/Math.min(...m)>move.bodyFit.maxMassRatio)reasons.push('body-mass-ratio');
  if(new Set(roles.map(b=>b.rigProfile)).size!==1)reasons.push('rig-profile-review');
 }
 return {status:reasons.length?'design-refusal':'requires-runtime-fit-and-qualification',reasons};
}
