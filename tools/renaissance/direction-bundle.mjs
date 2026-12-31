// Build once from the current checkout. The exact same bytes must reach
// the browser and the local forecast. No module paths come from receipts.
import {mkdtemp,realpath,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {save} from '../dockyard/workspace.mjs';
import {pairedModule} from './replay-comparison.mjs';

export const profile='direction-v1';

export const referenceProfile='arm-reference-v1';

export async function directionBundle(selected=profile){
  if(![profile,referenceProfile].includes(selected))throw Error('Unknown direction profile.');
  const root=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
  const {code,sha256,modules}=await pairedModule(root,selected);
  const dir=await mkdtemp(join(tmpdir(),'frwf-direction-'));
  const file=join(dir,'direction.mjs');
  try{
    await save(file,code);
    try{
      const engine=await import(pathToFileURL(file).href);
      if(engine.arithmetic!==selected||Object.keys(engine).sort().join()!=='advance,arithmetic,open,send')
        throw Error('Incomplete isolated direction module.');
      return {engine,code,pin:{profile:selected,sha256,modules}};
    }finally{await unlink(file);}
  }finally{await rmdir(dir);}
}
