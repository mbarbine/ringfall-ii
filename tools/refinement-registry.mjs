// Private, append-only candidate registry and exact-checkout boundary.
import {execFileSync} from 'node:child_process';
import {basename,join,relative,resolve,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {closeSync,fstatSync,fsyncSync,lstatSync,mkdirSync,openSync,realpathSync,rmdirSync,writeFileSync} from 'node:fs';
import {readPrivateArtifact} from './refinement-proxy-export.mjs';
import {nativeEvaluationEnv,isExactSyntheticCheckout} from './refinement-runner.mjs';
import {digest,learningPlan} from './refinement-training.mjs';
import {POLICY_VERSION,MODEL_BYTES,FEATURES,ACTIONS,syntheticModelBytes} from './refinement-policy.js';

export const learningRoot=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const cap=2*1024*1024;
const sha=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
const outside=file=>{
  const r=relative(learningRoot,file);
  return r==='..'||r.startsWith('../')||r.startsWith('..\\')||isAbsolute(r);
};
const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino;
const privateDir=s=>s.isDirectory()&&(s.mode&0o077)===0;
const privateFile=s=>s.isFile()&&(s.mode&0o077)===0&&s.nlink===1;
const json=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
const hash=value=>digest(JSON.stringify(value));

function validateManifest(m,revision){
  const source=m?.dataset?.motion;
  if(m?.schema!==1||m.kind!=='refinement-learning-pin'||m.revision!==revision||
     m.version!==POLICY_VERSION||m.scope!=='offline-shadow'||m.status!=='IMPLEMENTED, NOT QUALIFIED'||
     m.baseline!=='brain-v1'||m.rollback!==m.baseline||m.promotionAuthorized!==false||
     m.plan?.revision!==revision||m.seed!==m.plan.seed||!sha(m.modelSha256)||
     m.modelId!=='frwf2-linear-'+m.modelSha256||m.persistentWeights!==(source===null)||
     !Array.isArray(m.rounds)||m.rounds.length!==m.plan.configuration?.generations||
     m.configurationSha256!==hash([m.plan.sha256,m.rounds])||m.datasetSha256!==hash(m.dataset)||
     hash(m.actions)!==hash(ACTIONS)||hash(m.observations)!==hash(FEATURES)||
     JSON.stringify(m.plan)!==JSON.stringify(learningPlan(m.plan)))
    throw Error('Incompatible study pin');
  if(source!==null&&(!sha(source?.sha256)||!sha(source.sourceGroup)||!sha(source.permitSha256)||
      m.modelBytes!==null||!(Date.now()<Date.parse(source.expiresAt))))
    throw Error('Invalid or expired restricted candidate');
}

function validateBinary(m,binary){
  if(!m.persistentWeights&&binary===null)return;
  if(!m.persistentWeights||!(binary instanceof Uint8Array)||binary.byteLength>MODEL_BYTES||
     m.modelBytes!==binary.byteLength||m.modelSha256!==digest(binary))throw Error('Candidate integrity mismatch');
  const model=json(binary);
  if(digest(syntheticModelBytes(model))!==m.modelSha256||
     ['revision','seed','datasetSha256','configurationSha256'].some(k=>model[k]!==m[k]))
    throw Error('Candidate lineage mismatch');
}

export async function withLearningCheckout(job){
  const lock=join(learningRoot,'.frwf-checkout.lock');
  mkdirSync(lock,{mode:0o700});
  try{
    const revision=execFileSync('git',['--no-replace-objects','rev-parse','HEAD'],
      {cwd:learningRoot,encoding:'utf8',timeout:10000,env:nativeEvaluationEnv()}).trim();
    const verify=()=>{
      if(!isExactSyntheticCheckout(learningRoot,revision))throw Error('Exact clean learning checkout required');
    };
    verify();
    const result=await job(revision,verify);
    verify();
    return result;
  }finally{rmdirSync(lock);}
}

export function learningRegistry(path){
  const requested=resolve(path),dir=realpathSync(requested),start=lstatSync(requested);
  if(!outside(dir)||!outside(requested)||!privateDir(start))
    throw Error('Use a private external registry directory');
  function verify(){
    const now=lstatSync(dir);
    if(!same(start,now)||!privateDir(now)||realpathSync(requested)!==dir)
      throw Error('Registry identity changed');
  }
  function read(name,limit=cap){
    verify();
    const bytes=readPrivateArtifact(learningRoot,join(dir,name),limit);
    verify();
    return bytes;
  }
  function publish(name,bytes,exclusive=false){
    verify();
    if(basename(name)!==name||!bytes.length||bytes.length>cap)
      throw Error('Invalid private registry item');
    const path=join(dir,name);
    if(!exclusive&&lstatSync(path,{throwIfNoEntry:false})){
      if(!read(name).equals(bytes))throw Error('Registry item changed');
      return;
    }
    const fd=openSync(path,'wx',0o600);
    try{
      const before=fstatSync(fd);
      if(!privateFile(before)||!same(before,lstatSync(path)))throw Error('Invalid output identity');
      writeFileSync(fd,bytes);
      fsyncSync(fd);
      const after=fstatSync(fd);
      if(!privateFile(after)||!same(before,after)||after.size!==bytes.length||
         !same(after,lstatSync(path))||!read(name).equals(bytes))
        throw Error('Registry output identity changed');
    }finally{closeSync(fd);}
  }
  return Object.freeze({
    pin({manifest,binary}){
      validateManifest(manifest,manifest?.revision);
      validateBinary(manifest,binary);
      const bytes=Buffer.from(JSON.stringify(manifest)),pin=digest(bytes);
      if(binary!==null)publish('model-'+manifest.modelSha256+'.json',binary);
      publish('pin-'+pin+'.json',bytes);
      return pin;
    },
    load(pin,revision){
      if(!sha(pin))throw Error('Missing independent pin hash');
      const bytes=read('pin-'+pin+'.json');
      if(digest(bytes)!==pin)throw Error('Pin integrity mismatch');
      const manifest=json(bytes);
      validateManifest(manifest,revision);
      const binary=manifest.persistentWeights?read('model-'+manifest.modelSha256+'.json',MODEL_BYTES):null;
      validateBinary(manifest,binary);
      return {manifest,binary};
    },
    evaluation(pin,reportSha256){
      if(!sha(pin)||!sha(reportSha256))throw Error('Missing evaluation digest');
      const bytes=read('evaluation-'+reportSha256+'.json');
      if(digest(bytes)!==reportSha256)throw Error('Evaluation integrity mismatch');
      const item=json(bytes);
      if(item.pin!==pin||item.report?.promotionAuthorized!==false)
        throw Error('Evaluation belongs to a different challenger');
      return item.report;
    },
    // Reserve by seed block, not revision/profile. Reusing it for a different
    // candidate would no longer be an independent holdout.
    claim(pin,plan){
      if(!sha(pin)||!Number.isSafeInteger(plan.seed))throw Error('Invalid holdout reservation');
      const name='holdout-'+plan.seed+'.json';
      publish(name,Buffer.from(JSON.stringify({pin,planSha256:plan.sha256,promotionAuthorized:false})),true);
      return true;
    },
    report(pin,type,report){
      if(!sha(pin)||!['evaluation','inference'].includes(type)||report.promotionAuthorized!==false)
        throw Error('Invalid study report');
      const bytes=Buffer.from(JSON.stringify({pin,report}));
      const sha256=digest(bytes);
      publish(type+'-'+sha256+'.json',bytes);
      return sha256;
    }
  });
}
