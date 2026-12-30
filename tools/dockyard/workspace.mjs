// Private, expiring workspaces for local measurements. Never persist video
// decoder buffers. A completed camera is the unit of checkpoint/restart.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,open,mkdir,realpath,writeFile} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {createReadStream} from 'node:fs';

export async function digestFile(path){
  const h=createHash('sha256');
  for await(const chunk of createReadStream(path))h.update(chunk);
  return h.digest('hex');
}

export const json=v=>JSON.stringify(v)+'\n';
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export const save=(path,value)=>writeFile(path,value,{flag:'wx',mode:0o600});
const privateToOwner=s=>!(s.mode&0o077)&&s.uid===process.getuid?.();

export async function limited(path,n,privateOnly=false){
  const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=await f.stat();
    if(!s.isFile()||s.size>n||!s.size||privateOnly&&(!privateToOwner(s)||s.nlink!==1))
      throw Error('Unexpected file type, access or size.');
    const buffer=Buffer.alloc(s.size);
    let offset=0;
    while(offset<s.size){
      const {bytesRead}=await f.read(buffer,offset,s.size-offset,offset);
      if(!bytesRead)throw Error('Truncated file.');
      offset+=bytesRead;
    }
    if((await f.stat()).size!==s.size)throw Error('File changed during read.');
    return buffer;
  }finally{await f.close();}
}

async function detached(path){
  const target=resolve(path);
  const output=join(await realpath(dirname(target)),basename(target));
  for(let d=output;;d=dirname(d)){
    const git=await lstat(join(d,'.git')).catch(e=>{if(e.code!=='ENOENT')throw e;});
    if(git||d===await realpath(process.cwd()))throw Error('Keep private jobs outside all checkouts.');
    if(d===dirname(d))return output;
  }
}
export async function fresh(path){
  if(!path)throw Error('Choose a new --out directory outside the checkout.');
  const output=await detached(path);
  await mkdir(output,{mode:0o700});
  return output;
}
export async function privateJob(path){
  const dir=await detached(path),s=await lstat(dir);
  if(!s.isDirectory()||!privateToOwner(s))throw Error('Choose a private, owner-only job directory.');
  return dir;
}

export function checkpointKey(view,binding,method,revision){
  return hash(json({version:1,method,revision,view,expiresAt:binding.expiresAt,
    scope:binding.scope,rightsRef:binding.rightsRef}));
}
export async function saveCamera(dir,key,shot){
  const bytes=json(shot);
  if(Buffer.byteLength(bytes)>3*1024*1024)throw Error('Camera checkpoint exceeds quota.');
  await save(join(dir,key+'.camera'),json({schema:1,key,digest:hash(bytes),shot}));
}
export async function restoreCamera(dir,key,source,view,method){
  const file=join(dir,key+'.camera');
  let bytes;
  try{bytes=await limited(file,3*1024*1024+512,true);}
  catch(e){if(e.code==='ENOENT')return null;throw e;}
  const {schema,key:identity,digest,shot:s}=JSON.parse(bytes);
  const stat=await lstat(source);
  if(!stat.isFile()||stat.size>128*1024*1024||!stat.size||schema!==1||identity!==key||
     hash(json(s))!==digest||s.hash!==view.sha256||s.method!==method||s.hash!==await digestFile(source)||
     json(s.size)!==json(view.size)||!Array.isArray(s.frames)||s.frames.length<2||s.frames.length>900||
     !Array.isArray(s.pts)||s.pts.length!==s.frames.length||s.pts.at(-1)-s.pts[0]>15||
     !['h264','hevc','vp8','vp9','av1','png'].includes(s.codec))
    throw Error('Stale camera checkpoint or changed source.');
  for(const [i,f] of s.frames.entries()){
    if(!Number.isFinite(f.pts)||Math.abs(f.pts)>1e7||f.pts!==s.pts[i]||i&&f.pts<=s.pts[i-1]||
      ![null,'cut','identity-lost','need-two-bodies','ambiguous-opening','ambiguous-pair'].includes(f.reason)||
      !Array.isArray(f.points)||f.points.length!==2||f.points.some(body=>!Array.isArray(body)||body.length!==15||
        body.some(p=>p!==null&&(f.reason||!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)||
          p[0]<0||p[0]>view.size[0]||p[1]<0||p[1]>view.size[1]||p[2]<.35||p[2]>1))))
      throw Error('Invalid checkpoint sample.');
  }
  return s;
}
