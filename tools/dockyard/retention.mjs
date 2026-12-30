// Private local outputs only. No recursive deletion, input paths, external
// identifiers, scanning or implicit background process. A preflight stamp
// pins the inventory of one owner-only directory, including on withdrawal.
import {lstat,readdir,unlink,rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {limited,privateJob,hash,json,save} from './workspace.mjs';

const stamp='retention.json',kind='frwf2.local-expiry.v1';
const shapes={
  camera:/^(?:binding\.json|calibration-[01]\.mp4|[0-9a-f]{64}\.camera|take\.frwm|review\.json)$/,
  analysis:/^(?:pairs\.json|(?:chad-dale|chelsea-wrecking_ball|wrecking_ball-chad|dale-chelsea)\.frwk)$/,
  desk:/^(?:index\.html|summary\.json|SHA256SUMS)$/,
};
const required={camera:['take.frwm','review.json'],analysis:['pairs.json'],desk:['index.html','summary.json','SHA256SUMS']};
const validDate=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const identity=s=>[s.dev,s.ino,s.birthtimeMs];
async function inventory(dir,type,stamped){
  const folder=await privateJob(dir);
  if(!Object.hasOwn(shapes,type))throw Error('Unknown derivative group.');
  const names=(await readdir(folder)).sort();
  if(names.length>10||names.includes(stamp)!==stamped||!required[type].every(file=>names.includes(file)))
    throw Error('Incomplete or modified derivative directory.');
  const records=[];
  for(const file of names){
    if(file===stamp)continue;
    if(!shapes[type].test(file))throw Error('Unexpected file in private job.');
    const path=join(folder,file),s=await lstat(path);
    if(!s.isFile()||s.size>128*1024*1024||s.nlink!==1||s.mode&0o077)
      throw Error('Require a private regular derivative.');
    const bytes=await limited(path,s.size,true);
    records.push({file,sha256:hash(bytes),bytes:bytes.length,node:identity(s)});
  }
  return {folder,records,node:identity(await lstat(folder))};
}
export async function sealJob(dir,type,expiresAt){
  const end=Date.parse(expiresAt),now=Date.now();
  if(!validDate(expiresAt)||end<=now||end-now>43200000)throw Error('Invalid retention deadline.');
  const {folder,records,node}=await inventory(dir,type,false);
  const bytes=json({kind,type,expiresAt,node,records});
  await save(join(folder,stamp),bytes);
  return hash(bytes);
}
export async function retire(dir,confirmation){
  const folder=await privateJob(dir),label=join(folder,stamp);
  const bytes=await limited(label,8192,true);
  const {kind:tag,type,expiresAt}=JSON.parse(bytes);
  if(tag!==kind||!validDate(expiresAt))throw Error('Missing local retention record.');
  const {node,records}=await inventory(folder,type,true);
  if(bytes.toString('utf8')!==json({kind,type,expiresAt,node,records}))
    throw Error('Derivative directory differs from its original seal.');
  const seal=hash(bytes),expired=Date.parse(expiresAt)<=Date.now();
  const result={kind,type,seal,expiresAt,expired,files:records.map(r=>r.file),removed:false};
  if(confirmation===undefined)return result;
  if(confirmation!==seal)throw Error('Confirm the exact inventory digest before removal.');
  for(const record of records){
    const file=join(folder,record.file);
    if(json(identity(await lstat(folder)))!==json(node)||json(identity(await lstat(file)))!==json(record.node)||
       hash(await limited(file,record.bytes,true))!==record.sha256)throw Error('A file changed during cleanup. Inspect remaining files.');
    await unlink(file);
  }
  if(hash(await limited(label,8192,true))!==seal)throw Error('Retention record changed.');
  await unlink(label);
  await rmdir(folder);
  return {...result,removed:true};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const {values:v}=parseArgs({options:{job:{type:'string'},confirm:{type:'string'}}});
    if(!v.job)throw Error('Use --job PRIVATE_OUTPUT_DIRECTORY [--confirm EXACT_SEAL].');
    console.log(json(await retire(v.job,v.confirm)));
  }catch(error){console.error(error.message);process.exitCode=1;}
}
