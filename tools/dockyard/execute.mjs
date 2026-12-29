// Verify complete source and external dependency closures before loading
// game, rig and renderer modules with top-level initialization.
import {readFile,writeFile,lstat,realpath} from 'node:fs/promises';
import {join,sep,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadRuntime} from '../refinement-video/runtime-adapter.mjs';
import {loadFittedRuntime} from '../refinement-video/native-fit.mjs';

const read=async path=>JSON.parse(await readFile(path,'utf8'));
const output=(path,data)=>writeFile(path,JSON.stringify(data,(_,v)=>{
  if(typeof v==='number'&&!Number.isFinite(v))throw Error('Nonfinite artifact');
  return v;
})+'\n',{flag:'wx',mode:0o600});

const folder=await realpath(process.argv[2]),expires=process.argv[3];
const info=await lstat(folder),root=await realpath('.');
if(!info.isDirectory()||info.mode&0o077||folder===root||folder.startsWith(root+sep)||
   resolve(process.argv[2])!==folder||!(Date.parse(expires)>Date.now()))throw Error('Private, unexpired external output required');
const fitted=await loadFittedRuntime(root,join(folder,'native-source.json'),
  fileURLToPath(new URL('./three-r188.json',import.meta.url)));
const runtime=await loadRuntime(root,join(folder,'runtime.json'));
if(fitted.identity.revision!==runtime.source.revision||fitted.identity.tree!==runtime.source.tree)
  throw Error('Different authority and fitting sources');
const {review}=await import('./review.mjs');
const inspection=await read(join(folder,'rigs.json'));
const cases=await read(join(folder,'cases.json'));
await output(join(folder,'native-verification.json'),fitted.identity);
for(const [j,c] of cases.entries()){
  const packet=c.packet?await read(join(folder,'reference.json')):null;
  const result=await review(runtime,fitted,inspection,c,packet,expires);
  if(!(Date.parse(expires)>Date.now()))throw Error('Expired during fitted review');
  for(const [label,payload] of Object.entries(result))
    await output(join(folder,j+'-'+label+'.json'),payload);
  const {report}=result;
  console.log(JSON.stringify({case:j,beat:report.beat,ready:report.ready,ticks:report.proof.samples,
    holds:report.comparison.holds,alerts:report.retarget.alerts.length,allVertices:report.skin.transfer.evaluated_vertices}));
}
