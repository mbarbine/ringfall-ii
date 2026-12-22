// tools/combat-research-atlas.mjs
// Regenerate or verify every research SVG, index and gallery; export case JSONL.
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {renderSheet,layoutFor,scenariosFor,buildIndex,indexCSV,metricsFor} from './combat-research-atlas-render.mjs';
import {validateResearchSpec} from './combat-research-atlas-validate.mjs';
import {renderGallery} from './combat-research-atlas-gallery.mjs';
import {buildStylePacks} from './combat-research-style-packs.mjs';
import {validateSources} from './combat-research-sources.mjs';
import {buildMotionReview} from './combat-motion-review.mjs';
import {validateExtensionFixture} from './combat-extension-research.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),atlas=resolve(root,'docs/research/combat-atlas');
const spec=JSON.parse(await readFile(resolve(atlas,'spec.json'),'utf8')),counts=validateResearchSpec(spec);
const provenance=JSON.parse(await readFile(resolve(atlas,'provenance.json'),'utf8'));
validateSources(spec,provenance);
const mode=process.argv.slice(2);
if(mode.length>1||mode.some(x=>!['--check','--cases'].includes(x)))throw Error('Usage: node tools/combat-research-atlas.mjs [--check|--cases]');
if(mode[0]==='--cases'){
 for(const [i,m] of spec.moves.entries())for(const row of scenariosFor(spec,m,i))console.log(JSON.stringify(row));
}else{
 await buildMotionReview(mode[0]==='--check');
 const check=mode[0]==='--check',records=[],ids=new Set(),summary={planned:{},effective:{},situations:{},contexts:{},reasons:{},byCategory:{},byStyle:{},byArena:{},byPair:{}};
 const bump=(o,k)=>o[k]=(o[k]??0)+1;
 const save=async(path,content)=>{const bytes=Buffer.from(content);if(check){if(!(await readFile(resolve(atlas,path))).equals(bytes))throw Error('Atlas drift '+path);}else{await mkdir(dirname(resolve(atlas,path)),{recursive:true});await writeFile(resolve(atlas,path),bytes);}return bytes;};
 const layout=layoutFor(spec);
 for(const sheet of layout){
  const svg=renderSheet(spec,sheet),panels=sheet.moves.length*metricsFor(spec).panels;
  if((svg.match(/data-case="1"/g)||[]).length!==panels||/NaN|Infinity/.test(svg))throw Error('Invalid sheet '+sheet.id);
  const path='sheets/'+sheet.id+'.svg',bytes=await save(path,svg);
  const gitBlob=createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
  records.push({id:sheet.id,path,firstMove:sheet.start,moves:sheet.moves.length,panels,bytes:bytes.length,gitBlob,sha256:createHash('sha256').update(bytes).digest('hex')});
  for(const [i,m] of sheet.moves.entries()){
   bump(summary.byCategory,m.category);bump(summary.byStyle,m.style);
   for(const row of scenariosFor(spec,m,sheet.start+i)){if(ids.has(row.id))throw Error('Duplicate case '+row.id);ids.add(row.id);bump(summary.planned,row.planned);bump(summary.effective,row.outcome);bump(summary.situations,row.situation);bump(summary.contexts,row.context);bump(summary.byArena,row.arena);bump(summary.byPair,row.pair);if(row.reason)bump(summary.reasons,row.reason);}
  }
 }
 if(ids.size!==counts.panels)throw Error('Coverage count mismatch');
 const extras=(await readdir(resolve(atlas,'sheets'))).filter(x=>/^sheet-\d+\.svg$/.test(x)&&!records.some(r=>r.path==='sheets/'+x));
 if(extras.length)throw Error('Stale sheets; review and remove explicitly: '+extras.join(', '));
 const index=buildIndex(spec),manifest={schema:1,baseline:spec.baseline,qualityRegisterBlob:spec.qualityRegisterBlob,counts,existing:spec.existing.length,exactOverlap:spec.moves.filter(x=>x.nameMatch.length).length,noExactMatch:spec.moves.filter(x=>!x.nameMatch.length).length,sheets:records,summary};
 await save('index.json',JSON.stringify(index,null,2)+'\n');await save('index.csv',indexCSV(index));await save('manifest.json',JSON.stringify(manifest,null,2)+'\n');
 await save('preview.svg',renderSheet(spec,{...layout[0],moves:[spec.moves[0]]}));
 const styleSource=JSON.parse(await readFile(resolve(atlas,'style-packs.json'),'utf8'));
 await save('style-packs.json',JSON.stringify(buildStylePacks(spec,styleSource.exampleCharacterProfiles),null,2)+'\n');
 validateExtensionFixture(JSON.parse(await readFile(resolve(atlas,'extension-fixture.json'),'utf8')),spec);
 const rendererSource=await readFile(resolve(root,'tools/combat-research-atlas-render.mjs'),'utf8');
 const semanticReview=JSON.parse(await readFile(resolve(atlas,'semantic-review.json'),'utf8'));
 await save('index.html',renderGallery(spec,rendererSource,semanticReview,provenance));
 console.log((check?'Verified ':'Generated ')+records.length+' SVG sheets, '+ids.size+' scenario panels, move index, manifest and gallery.');
}
