// tests/browser/source-identity.mjs
import {execFileSync} from 'node:child_process';
import {realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// A surrounding workspace's Git HEAD is context, never this project's identity.
export function readSourceIdentity(){
  const projectRoot=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
  let gitHead=null,dirty=null,gitError=null,gitTopLevel=null,ambientGitHead=null;
  try{
    const options={cwd:projectRoot,encoding:'utf8',stdio:['ignore','pipe','pipe']};
    gitTopLevel=execFileSync('git',['rev-parse','--show-toplevel'],options).trim();
    const observedHead=execFileSync('git',['rev-parse','HEAD'],options).trim();
    if(realpathSync(gitTopLevel)===projectRoot){
      gitHead=observedHead;
      dirty=Boolean(execFileSync('git',['status','--porcelain'],options).trim());
    }else ambientGitHead=observedHead;
  }catch(error){gitError=error.stderr?.toString().trim()??error.message;}
  return {
    sourceRevision:process.env.FRWF_EVIDENCE_REVISION??(gitHead?gitHead+(dirty?'+dirty':''):null),
    projectRoot,gitTopLevel,gitHead,ambientGitHead,dirty,gitError,
    sourceManifest:process.env.FRWF_EVIDENCE_SOURCE_MANIFEST??null,
  };
}
