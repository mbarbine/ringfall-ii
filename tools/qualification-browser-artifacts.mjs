// tools/qualification-browser-artifacts.mjs
// Keep browser cleanup confined to one run and retain raw report identity.
import {createHash} from 'node:crypto';
import {constants,openSync,closeSync,fstatSync,readSync} from 'node:fs';
import {basename,dirname,resolve} from 'node:path';

export function browserArtifactPaths(root,qualificationDir){
 const results=resolve(root,'test-results');
 if(qualificationDir===undefined)return {outputDir:resolve(results,'playwright'),reportFile:resolve(results,'browser-report.json')};
 const dir=resolve(qualificationDir);
 if(dirname(dir)!==results||!/^qualification-[A-Za-z0-9]+$/.test(basename(dir)))throw Error('Invalid qualification browser directory');
 return {outputDir:resolve(dir,'browser-artifacts'),reportFile:resolve(dir,'browser-report.json')};
}

export function browserReportIdentity(file){
 const fd=openSync(file,constants.O_RDONLY|constants.O_NONBLOCK);
 try{
  const before=fstatSync(fd);
  if(!before.isFile()||!Number.isSafeInteger(before.size)||before.size<=0)throw Error('Browser report must be a nonempty regular file');
  const hash=createHash('sha256'),buffer=Buffer.alloc(64*1024);
  let bytes=0;
  while(bytes<before.size){
   const count=readSync(fd,buffer,0,Math.min(buffer.length,before.size-bytes),bytes);
   if(!count)throw Error('Browser report was truncated during hashing');
   hash.update(buffer.subarray(0,count));bytes+=count;
  }
  const after=fstatSync(fd);
  if(after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)throw Error('Browser report changed during hashing');
  return {bytes,sha256:hash.digest('hex')};
 }finally{closeSync(fd);}
}
