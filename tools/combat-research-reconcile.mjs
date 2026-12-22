// tools/combat-research-reconcile.mjs
// Offline name/related-family triage against the current evidence CSV; not runtime qualification.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
export function parseCSV(input){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<input.length;i++){const c=input[i];if(quoted){if(c==='"'){if(input[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c;}else if(c==='"'&&cell===''){quoted=true;}else if(c===','){row.push(cell);cell='';}else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell='';}else if(c!=='\r')cell+=c;}
 if(quoted)throw Error('Unclosed CSV quote');if(row.length||cell){row.push(cell);rows.push(row);}return rows;
}
const norm=x=>x.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
// A review may point to a command state or a rig function without claiming
// that the move register contains a corresponding action.
const workstreams=new Set(['family','state','scene','roles','terminology','motion']);
function reviewAssignments(spec,groups,byId,hints) {
 const moves=new Map(spec.moves.map(m=>[m.id,m]));
 for(const group of groups){
  const {work,source,symbol,existingIds,next,candidates}=group;
  if(!workstreams.has(work)||!/^src\/[a-z0-9-]+\.js$/.test(source)||
     !/^[A-Za-z][A-Za-z0-9]*$/.test(symbol)||typeof next!=='string'||!next.trim()||
     !Array.isArray(candidates)||!candidates.length||!Array.isArray(existingIds)||
     new Set(existingIds).size!==existingIds.length||(work==='family')!==(existingIds.length>0))
   throw Error('Invalid review assignment '+source+' / '+symbol);
  for(const id of existingIds)if(!byId.has(id))throw Error('Missing family anchor '+id);
  for(const id of candidates){
   const move=moves.get(id);
   if(!move||move.nameMatch.length||hints.has(id))throw Error('Unknown, exact or duplicate review candidate '+id);
   hints.set(id,group);
  }
 }
}
export async function verifyReviewSources(groups) {
 const cache=new Map();
 for(const {source,symbol} of groups){
  if(!/^src\/[a-z0-9-]+\.js$/.test(source)||!/^[A-Za-z][A-Za-z0-9]*$/.test(symbol))
    throw Error('Invalid review source '+source);
  if(!cache.has(source))cache.set(source,await readFile(resolve(root,source),'utf8'));
  if(!new RegExp('(?:^|\\n)(?:export )?(?:function|const)\\s+'+symbol+'\\b').test(cache.get(source)))
    throw Error('Review declaration changed '+source+' / '+symbol);
 }
 return cache.size;
}
export function reconcile(spec,csv,config,source){
 const rows=parseCSV(csv),header=rows.shift(),field=k=>{const i=header.indexOf(k);if(i<0)throw Error('Missing CSV field '+k);return i;};
 const byId=new Map(),lookup=new Map();
 for(const r of rows){if(r.length!==header.length)throw Error('CSV row width');const row={id:r[field('ID')],name:r[field('Move')],category:r[field('Category')],status:r[field('Status')],input:r[field('Input')],animation:r[field('Animation')],signoff:r[field('Signoff')]};if(!row.id||byId.has(row.id))throw Error('Duplicate existing ID '+row.id);byId.set(row.id,row);for(const n of new Set([norm(row.id),norm(row.name)])){if(!lookup.has(n))lookup.set(n,[]);lookup.get(n).push(row.id);}}
 const old=new Map(spec.existing.map(x=>[x.id,x])),added=[...byId.keys()].filter(x=>!old.has(x)),removed=[...old.keys()].filter(x=>!byId.has(x)),changed=[...byId.values()].filter(x=>old.has(x.id)&&(old.get(x.id).name!==x.name||old.get(x.id).category!==x.category)).map(x=>x.id);
 const hints=new Map();for(const rule of config.rules){for(const id of rule.existingIds)if(!byId.has(id))throw Error('Missing family anchor '+id);for(const title of rule.titles){const candidates=spec.moves.filter(m=>m.category===rule.category&&m.title===title);if(!candidates.length)throw Error('Missing research title '+rule.category+' / '+title);for(const m of candidates){if(hints.has(m.id))throw Error('Duplicate rule '+m.id);hints.set(m.id,rule);}}}
 reviewAssignments(spec,config.reviewGroups??[],byId,hints);
 const workCounts={};
 const counts={},categoryCounts={},nameDrift=[],items=spec.moves.map(m=>{const exact=lookup.get(norm(m.title))??[],hint=hints.get(m.id),related=(hint?.existingIds??[]).filter(id=>!exact.includes(id));if(JSON.stringify(exact)!==JSON.stringify(m.nameMatch))nameDrift.push(m.id);
 const classification=exact.length?'exact-name-reference':related.length?'related-family-review':'unresolved-semantic-gap';
 counts[classification]=(counts[classification]??0)+1;const cat=categoryCounts[m.category]??={};cat[classification]=(cat[classification]??0)+1;
 const review=hint?.work?{work:hint.work,source:hint.source,symbol:hint.symbol}:null;
 if(review)workCounts[review.work]=(workCounts[review.work]??0)+1;
 const inspectionPaths=[...new Set([...(review?[review.source]:[]),...(config.references[m.category]??[])])];
 return {id:m.id,title:m.title,style:m.style,category:m.category,classification,exactNameReferences:exact,relatedFamilyReferences:related,relatedReason:hint?.reason??null,existingEvidence:[...new Set([...exact,...related])].map(id=>byId.get(id)),inspectionPaths,...(review?{review}:{}),mechanicStatus:'not-established',promotionStatus:'research-only',next:hint?.next??(exact.length?'Compare existing route/role/animation before alias or new ID decision.':related.length?'Compare related authority, input, pose and contact; classify equivalent, variant or distinct gap.':'Review terminology and existing category routes; determine equivalent, variant or distinct gap.')};});
 const existingStatus={};for(const r of byId.values())existingStatus[r.status]=(existingStatus[r.status]??0)+1;
 return {schema:1,source,atlasBaseline:spec.baseline,comparison:{existing:byId.size,research:items.length,added,removed,changed,nameDrift,counts,categoryCounts,existingStatus,workCounts},items};
}
export function reconciliationCSV(report){const q=x=>'"'+String(x).replace(/"/g,'""')+'"';return ['id,title,style,category,classification,exactNameReferences,relatedFamilyReferences,mechanicStatus,next,workstream,reviewFile,reviewSymbol',...report.items.map(r=>[r.id,r.title,r.style,r.category,r.classification,r.exactNameReferences.join('|'),r.relatedFamilyReferences.join('|'),r.mechanicStatus,r.next,r.review?.work??'',r.review?.source??'',r.review?.symbol??''].map(q).join(','))].join('\n')+'\n';}
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dir=resolve(root,'docs/research/combat-atlas');
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);if(args.length!==2||!['--check','--write'].includes(args[0])||!/^([0-9a-f]{40})$/.test(args[1]))throw Error('Usage: node tools/combat-research-reconcile.mjs --check|--write <quality-register-commit-sha>');
 const spec=JSON.parse(await readFile(resolve(dir,'spec.json'),'utf8')),config=JSON.parse(await readFile(resolve(dir,'semantic-review-rules.json'),'utf8')),csv=await readFile(resolve(root,'docs/evidence/move-quality.csv'),'utf8');
 const bytes=Buffer.from(csv),blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 await verifyReviewSources(config.reviewGroups??[]);
 const report=reconcile(spec,csv,config,{revision:args[1],qualityRegisterBlob:blob});
 for(const [name,content] of [['semantic-review.json',JSON.stringify(report,null,2)+'\n'],['semantic-review.csv',reconciliationCSV(report)]]){const path=resolve(dir,name);if(args[0]==='--check'){if(await readFile(path,'utf8')!==content)throw Error('Reconciliation drift '+name);}else await writeFile(path,content);}
 console.log(JSON.stringify(report.comparison,null,2));
}
