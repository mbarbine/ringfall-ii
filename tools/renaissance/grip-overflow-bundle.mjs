import {build} from 'vite';
import {mkdtemp,realpath,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {save,hash} from '../dockyard/workspace.mjs';
import {queueProfile,queueTrialSource} from './queue-profile.mjs';
import {whipProfile,whipTrialSource} from './whip-profile.mjs';

// One specific source binding, no alternate angle calculation and no
// configuration input from a checkpoint. The built bytes never ship.
export async function gripBundle(policy=queueProfile){
  if(![queueProfile,whipProfile].includes(policy))throw Error('Unexpected queue profile.');
  const whip=policy===whipProfile;
  const root=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
  const helper=join(root,'tools/renaissance/queue-profile.mjs');
  let original=null,simulation=null;
  const plugin={name:'frwf-grip-buttons',enforce:'pre',transform(source,id){
    const path=relative(root,id);
    if(whip&&path==='src/simulation.js'){
      if(simulation)throw Error('Duplicate rope binding.');
      simulation=hash(source);
      return {code:whipTrialSource(source,path,join(root,'tools/renaissance/whip-profile.mjs')),map:null};
    }
    const code=queueTrialSource(source,path,helper);
    if(code===null)return;
    if(original)throw Error('Duplicate queue binding.');
    original=hash(source);
    return {code,map:null};
  }};
  const result=await build({root,configFile:false,publicDir:false,logLevel:'error',plugins:[plugin],
    build:{minify:false,write:false,target:'esnext',copyPublicDir:false,
      lib:{entry:join(root,'tools/renaissance',whip?'whip-queue-match.mjs':'grip-overflow-match.mjs'),formats:['es']},
      rolldownOptions:{output:{codeSplitting:false}}}});
  const chunks=[result].flat().flatMap(r=>r.output);
  const [chunk]=chunks;
  if(!original||whip&&!simulation||chunks.length!==1||chunk.type!=='chunk'||chunk.imports.length||chunk.dynamicImports.length)
    throw Error('Incomplete private queue build.');
  const dir=await mkdtemp(join(tmpdir(),'frwf-queue-')),file=join(dir,'queue.mjs');
  try{
    await save(file,chunk.code);
    try{
      const engine=await import(pathToFileURL(file).href);
      if(engine.policy!==policy||Object.keys(engine).sort().join()!=='advance,open,policy,send')
        throw Error('Unexpected queue profile.');
      return {engine,code:chunk.code,pin:{policy,original,...(whip?{simulation}:{}),sha256:hash(chunk.code)}};
    }finally{await unlink(file);}
  }finally{await rmdir(dir);}
}
