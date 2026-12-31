import {lstat,mkdir,mkdtemp,realpath} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {hash,json,save} from '../dockyard/workspace.mjs';

const ensure=(ok,label)=>{if(!ok)throw Error('Move evidence: '+label);};
const iso=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;

export function checkObservation(r,source,now){
  ensure(iso(source.committedAt)&&iso(now)&&iso(r?.observedAt)&&r.observedAt>=source.committedAt&&
    r.observedAt<=now,'missing or stale observation time');
}

export async function resultFolder(cwd,group){
  ensure(group==='standing'||group==='context','unknown evidence group');
  const parent=join(cwd,'test-results');
  await mkdir(parent,{recursive:true});
  ensure(await realpath(parent)===parent&&(await lstat(parent)).isDirectory(),'unexpected results path');
  return mkdtemp(join(parent,group+'-'));
}

export async function write(cwd,path,value){
  const bytes=json(value);
  ensure(Buffer.byteLength(bytes)<=8*1024*1024,'oversized move evidence');
  await save(path,bytes);
  return {reference:relative(cwd,path),artifactSha256:hash(bytes)};
}
