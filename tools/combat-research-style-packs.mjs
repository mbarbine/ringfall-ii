// tools/combat-research-style-packs.mjs
// Rebuild research-only style packs; preserve designer-authored example profiles.
export function buildStylePacks(spec,exampleCharacterProfiles){
 const styleIds=new Set(spec.styles.map(s=>s.id)),categoryIds=new Set(spec.categories.map(c=>c.id));
 const profileIds=new Set();
 for(const p of exampleCharacterProfiles){
  if(!p.id||profileIds.has(p.id)||!Array.isArray(p.stylePackRefs)||p.stylePackRefs.some(s=>!styleIds.has(s))||!p.categoryWeights||Object.entries(p.categoryWeights).some(([k,v])=>!categoryIds.has(k)||!Number.isFinite(v)||v<0||v>10))throw Error('Invalid fictional profile '+p.id);
  profileIds.add(p.id);
 }
 const styles=spec.styles.map(style=>{
  const moves=spec.moves.filter(m=>m.style===style.id),categoryCounts={};
  for(const m of moves)categoryCounts[m.category]=(categoryCounts[m.category]??0)+1;
  return {styleId:style.id,label:style.name,region:style.region,status:'research-only; not a character or live move pack',candidateIds:moves.map(m=>m.id),categoryCounts,exactOverlap:moves.filter(m=>m.nameMatch.length).map(m=>({candidateId:m.id,existingIds:m.nameMatch})),notes:'Style association is an unreviewed research reference. Practitioner review, legal route, distinct motion, body/arena fit, runtime and rights gates required.'};
 });
 return {schema:1,baseline:spec.baseline,researchOnly:true,styles,exampleCharacterProfiles};
}
