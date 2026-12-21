// tools/architecture-atlas.mjs
// Rebuild or verify the deterministic PNG architecture atlas from the checked-in specification.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {renderDiagram} from './architecture-atlas-render.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const atlas=resolve(root,'docs/architecture');
const source=JSON.parse(await readFile(resolve(atlas,'future-state.json'),'utf8'));
const check=process.argv.includes('--check');
if(process.argv.slice(2).some(x=>x!=='--check'))throw Error('Usage: node tools/architecture-atlas.mjs [--check]');
if(source.schema!==1||source.diagrams.length!==21)throw Error('Expected phase 0-20 specification');
const ids=new Set();
for(const [i,d] of source.diagrams.entries()){
 if(d.phase!==String(i).padStart(2,'0')||!/^[-a-z0-9]+$/.test(d.id)||ids.has(d.id)||d.nodes.length!==6)throw Error('Invalid phase '+i);
 ids.add(d.id);
}
const result=[];
for(const d of source.diagrams){
 const name=d.phase+'-'+d.id+'.png';
 const path=resolve(atlas,'png',name), bytes=Buffer.from(renderDiagram(d));
 if(check){
  const actual=await readFile(path);
  if(!actual.equals(bytes))throw Error('PNG differs from spec: '+name);
 }else{
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,bytes);
 }
 result.push({phase:d.phase,id:d.id,path:'png/'+name,width:1600,height:960,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
const index=JSON.stringify({schema:1,baseline:source.baseline,diagrams:result},null,2)+'\n';
const indexPath=resolve(atlas,'png-manifest.json');
if(check){
 if(await readFile(indexPath,'utf8')!==index)throw Error('PNG manifest drift');
}else await writeFile(indexPath,index);
// Keep both offline gallery data and Markdown phase sections in sync with the same source.
const galleryPath=resolve(atlas,'index.html');
const gallery=await readFile(galleryPath,'utf8');
const payload=JSON.stringify(source.diagrams).replace(/</g,'\\u003c');
const embed=/(<script type="application\/json" id="spec">)[\s\S]*?(<\/script>)/;
if(!embed.test(gallery))throw Error('Missing gallery specification block');
const expectedGallery=gallery.replace(embed,(_,a,b)=>a+payload+b);
const readmePath=resolve(atlas,'README.md');
const readme=await readFile(readmePath,'utf8');
const start=readme.indexOf('## Phase 00');
if(start<0)throw Error('Missing atlas README phase section');
const rows=source.diagrams.map(d=>'## Phase '+d.phase+' — '+d.title+'\n\n![Proposed '+d.title+' architecture](png/'+d.phase+'-'+d.id+'.png)\n\n**Recommendation:** '+d.recommendation+'\n\n**Guardrail:** '+d.guardrail+'\n\n**Acceptance:** '+d.acceptance+'\n\n**Dependency:** '+d.gate+'\n').join('\n');
const expectedReadme=readme.slice(0,start)+rows;
if(check){
 if(gallery!==expectedGallery)throw Error('Gallery specification drift');
 if(readme!==expectedReadme)throw Error('Atlas README phase section drift');
}else{
 await writeFile(galleryPath,expectedGallery);
 await writeFile(readmePath,expectedReadme);
}
console.log((check?'Verified ':'Generated ')+result.length+' deterministic PNG diagrams, manifest and gallery/index data.');
