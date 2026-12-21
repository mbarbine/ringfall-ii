// tools/combat-research-atlas-validate.mjs
// Offline design-spec boundary. Does not validate actual combat eligibility.
export function validateResearchSpec(s){
 if(!s||s.schema!==1)throw Error('Unsupported atlas schema');
 const ids=(rows,label,pattern=/^[a-z0-9-]+$/)=>{
  if(!Array.isArray(rows)||!rows.length)throw Error('Missing '+label);
  const set=new Set();
  for(const r of rows){if(!r||typeof r.id!=='string'||!pattern.test(r.id)||set.has(r.id))throw Error('Invalid/duplicate '+label+' ID '+r?.id);set.add(r.id);}
  return set;
 };
 const styles=ids(s.styles,'style'),cats=ids(s.categories,'category'),bodies=ids(s.bodies,'body'),arenas=ids(s.arenas,'arena');
 ids(s.pairs,'pair');ids(s.moves,'move');const existing=ids(s.existing,'existing move',/^[a-zA-Z0-9_-]+$/);
 const contextLabels=new Set(s.runtimeContextReference?.labels??[]);
 if(contextLabels.size!==s.runtimeContextReference?.count)throw Error('Invalid context reference');
 if(!Array.isArray(s.outcomes)||s.outcomes.length!==5||new Set(s.outcomes).size!==5||!['eligible','guarded','miss','interrupted','refused'].every(x=>s.outcomes.includes(x)))throw Error('Unsupported outcome schedule');
 if(!Array.isArray(s.situations)||s.situations.length!==5||new Set(s.situations).size!==5)throw Error('Invalid situation schedule');
 for(const c of s.categories){if(!Array.isArray(s.contextSets?.[c.id])||!s.contextSets[c.id].length||s.contextSets[c.id].some(x=>!contextLabels.has(x)))throw Error('Invalid context map '+c.id);}
 for(const b of s.bodies)for(const key of ['height','shoulder','arm','leg','mass'])if(!Number.isFinite(b[key])||b[key]<.55||b[key]>1.8)throw Error('Invalid research proportion '+b.id+' '+key);
 for(const a of s.arenas){if(typeof a.label!=='string'||typeof a.surface!=='string'||!['ring','vertical','prop','multi','custom'].every(k=>typeof a[k]==='boolean'))throw Error('Invalid arena '+a.id);}
 const ordered=new Set();for(const p of s.pairs){const key=p.actor+'/'+p.receiver;if(!bodies.has(p.actor)||!bodies.has(p.receiver)||ordered.has(key))throw Error('Invalid or duplicate ordered body pair '+p.id);ordered.add(key);}
 for(const m of s.moves){
  if(!m.id.startsWith('research-')||existing.has(m.id)||!cats.has(m.category)||!styles.has(m.style)||typeof m.title!=='string'||!m.title.trim()||m.scope!=='research-only'||!Array.isArray(m.nameMatch)||m.nameMatch.some(id=>!existing.has(id)))throw Error('Invalid research move '+m.id);
  if(m.classification!==(m.nameMatch.length?'exact-name-or-id-overlap':'no-exact-name-or-id-match'))throw Error('Name-match status drift '+m.id);
 }
 if(s.arenas.length*s.pairs.length>100)throw Error('Atlas page budget exceeded; partition scenarios into a new view');
 return {moves:s.moves.length,styles:styles.size,categories:cats.size,arenas:arenas.size,pairs:s.pairs.length,panels:s.moves.length*s.arenas.length*s.pairs.length};
}
