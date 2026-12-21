// tools/platform-atlas.mjs
// Regenerate or verify supplemental platform diagrams without changing the 0-20 atlas.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {renderDiagram} from './architecture-atlas-render.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const atlas=resolve(root,'docs/architecture/platform');
const source=JSON.parse(await readFile(resolve(atlas,'spec.json'),'utf8'));
const check=process.argv.includes('--check');
if(process.argv.slice(2).some(x=>x!=='--check'))throw Error('Usage: node tools/platform-atlas.mjs [--check]');
if(source.schema!==1||source.diagrams.length!==8)throw Error('Expected 8 supplemental platform diagrams');
const ids=new Set(),records=[];
for(const [i,d] of source.diagrams.entries()){
 if(d.phase!=='A'+i||!/^[-a-z0-9]+$/.test(d.id)||ids.has(d.id)||d.nodes.length!==6)throw Error('Invalid diagram '+i);
 ids.add(d.id);
 const name=d.phase+'-'+d.id+'.png',path=resolve(atlas,'png',name),bytes=Buffer.from(renderDiagram(d));
 if(check){if(!(await readFile(path)).equals(bytes))throw Error('PNG drift '+name);}
 else{await mkdir(dirname(path),{recursive:true});await writeFile(path,bytes);}
 records.push({phase:d.phase,id:d.id,path:'png/'+name,width:1600,height:960,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
const manifest=JSON.stringify({schema:1,baseline:source.baseline,diagrams:records},null,2)+'\n';
const manifestPath=resolve(atlas,'png-manifest.json');
const readme='# FRWF2 supplemental platform architecture atlas\n\nEight proposed platform extension flows, distinct from original phases 0–20. The A-series labels identify design annexes, not new release phases. [Expanded charter](../../COMBAT-SIMULATION-PLATFORM.md) · [Original atlas](../README.md) · [Source specification](spec.json) · [Integrity manifest](png-manifest.json). Existing feature freeze remains binding. Regenerate: `node tools/platform-atlas.mjs`; verify: `node tools/platform-atlas.mjs --check`.\n\n'+source.diagrams.map(d=>'## Annex '+d.phase+' — '+d.title+'\n\n![Proposed '+d.title+' architecture](png/'+d.phase+'-'+d.id+'.png)\n\n**Recommendation:** '+d.recommendation+'\n\n**Guardrail:** '+d.guardrail+'\n\n**Acceptance:** '+d.acceptance+'\n\n**Dependency:** '+d.gate+'\n').join('\n');
for(const [path,value] of [[manifestPath,manifest],[resolve(atlas,'README.md'),readme]]){
 if(check){if(await readFile(path,'utf8')!==value)throw Error('Index drift '+path);}
 else await writeFile(path,value);
}
console.log((check?'Verified ':'Generated ')+records.length+' supplemental PNGs, manifest and index.');
