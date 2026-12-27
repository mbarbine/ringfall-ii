// scripts/build-observe.mjs — Read-only Git reconciliation and timed command receipts.
import {spawn,spawnSync} from 'node:child_process';
import {openSync,writeFileSync,closeSync} from 'node:fs';
import {constants} from 'node:os';
import {performance} from 'node:perf_hooks';
import {parseArgs} from 'node:util';

const sha=/^[a-f0-9]{40}$/;
const stageName=/^[a-z][a-z0-9-]{0,63}$/;
function git(...args){
  const r=spawnSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:4*1024*1024});
  if(r.error||r.status!==0)throw Error('Git observation unavailable');
  return r.stdout.trim();
}
function compare(base,head){
  if(!sha.test(base??'')||!sha.test(head??''))throw Error('Supply full commit SHAs');
  for(const id of [base,head])if(git('rev-parse','--verify',id+'^{commit}')!==id)throw Error('Not an exact commit');
  if(git('rev-parse','--is-shallow-repository')!=='false')throw Error('Complete ancestry required');
  const baseTree=git('rev-parse',base+'^{tree}'),headTree=git('rev-parse',head+'^{tree}');
  const counts=git('rev-list','--left-right','--count',base+'...'+head).split(/\s+/).map(Number);
  if(counts.length!==2||counts.some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Invalid ancestry result');
  const [behind,ahead]=counts;
  return {schema:1,kind:'build-comparison',base,head,baseTree,headTree,ahead,behind,
    sameTree:baseTree===headTree,action:ahead===0?(behind===0?'current':'fast-forward-eligible'):'reconcile',
    buildReuse:'not-established'};
}
function boundedMs(value,max,label){
  if(typeof value!=='string'||!/^\d+$/.test(value))throw Error('Invalid '+label);
  const n=Number(value);
  if(!Number.isSafeInteger(n)||n<1||n>max)throw Error('Invalid '+label);
  return n;
}
// Only signal the command's own process group. A POSIX child can escape its
// group by starting a new session; Windows cancellation covers the direct child.
function execute(command,args,{timeoutMs,graceMs}){
  return new Promise(resolve=>{
    const grouped=process.platform!=='win32';
    const child=spawn(command,args,{stdio:'inherit',shell:false,detached:grouped});
    let timer,grace,result,stop,spawnError,escalated=false,signalFailed=false,finished=false;
    function groupAlive(){
      if(!child.pid)return false;
      if(!grouped)return !result;
      try{process.kill(-child.pid,0);return true;}
      catch(error){return error?.code!=='ESRCH';}
    }
    function send(signal){
      if(!child.pid)return;
      try{
        if(grouped)process.kill(-child.pid,signal);
        else if(!result)child.kill(signal);
      }catch(error){if(error?.code!=='ESRCH')signalFailed=true;}
    }
    function finish(){
      if(finished||!result)return;
      if(stop&&!escalated&&groupAlive())return;
      finished=true;clearTimeout(timer);clearTimeout(grace);
      process.removeListener('SIGINT',interrupt);process.removeListener('SIGTERM',terminate);
      const signal=result.signal??null;
      const exitCode=stop?.exitCode??(spawnError?(spawnError.code==='ENOENT'?127:1):result.code??(signal?128+(constants.signals[signal]??1):1));
      resolve({exitCode,signal,termination:stop?.reason??(spawnError?'spawn-error':signal?'child-signal':'completed'),
        ...(stop?{requestedSignal:stop.signal,terminationSignalFailed:signalFailed}:{})});
    }
    function requestStop(reason,signal,exitCode){
      if(finished||stop)return;
      stop={reason,signal,exitCode};clearTimeout(timer);send(signal);
      grace=setTimeout(()=>{escalated=true;send('SIGKILL');finish();},graceMs);
      finish();
    }
    const interrupt=()=>requestStop('interrupted','SIGINT',130);
    const terminate=()=>requestStop('interrupted','SIGTERM',143);
    process.on('SIGINT',interrupt);process.on('SIGTERM',terminate);
    child.once('error',error=>{spawnError=error;});
    child.once('close',(code,signal)=>{result={code,signal};finish();});
    if(timeoutMs!==null)timer=setTimeout(()=>requestStop('timeout','SIGTERM',124),timeoutMs);
  });
}
async function run(args){
  const cut=args.indexOf('--');
  if(cut<0||!args[cut+1])throw Error('Supply -- followed by a command');
  const {values}=parseArgs({args:args.slice(0,cut),options:{stage:{type:'string'},'log-level':{type:'string',default:'info'},receipt:{type:'string'},'timeout-ms':{type:'string'},'grace-ms':{type:'string'}},strict:true});
  const {stage,receipt}=values,level=values['log-level'];
  if(!stageName.test(stage??'')||!['quiet','info','debug'].includes(level))throw Error('Invalid stage or log level');
  const timeoutMs=values['timeout-ms']===undefined?null:boundedMs(values['timeout-ms'],86400000,'timeout');
  const graceMs=values['grace-ms']===undefined?5000:boundedMs(values['grace-ms'],30000,'grace');
  // Reserve the private receipt before executing; never overwrite an existing run.
  const fd=receipt?openSync(receipt,'wx',0o600):null;
  try{
    const started=performance.now();
    if(level!=='quiet')console.error('BUILD_STAGE stage='+stage+' status=started');
    if(level==='debug')console.error('BUILD_DEBUG node='+process.version+' platform='+process.platform+' arch='+process.arch);
    // No shell expansion, command-line echo, environment dump or raw log artifact.
    const result=await execute(args[cut+1],args.slice(cut+2),{timeoutMs,graceMs});
    const code=result.exitCode;
    const summary={schema:1,kind:'build-stage',stage,status:code===0?'passed':'failed',...result,timeoutMs,elapsedMs:Math.round(performance.now()-started),node:process.version};
    if(level!=='quiet'||code!==0)console.error('BUILD_STAGE stage='+stage+' status='+summary.status+' exit='+code+' elapsed_ms='+summary.elapsedMs+' termination='+result.termination);
    if(fd!==null)try{writeFileSync(fd,JSON.stringify(summary)+'\n');}catch{
      console.error('BUILD_OBSERVE_FAILURE receipt-write');return code||2;
    }
    return code;
  }finally{if(fd!==null)closeSync(fd);}
}
try{
  const [mode,...args]=process.argv.slice(2);
  if(mode==='compare'){
    const {values}=parseArgs({args,options:{base:{type:'string'},head:{type:'string'}},strict:true});
    console.log(JSON.stringify(compare(values.base,values.head),null,2));
  }else if(mode==='run')process.exitCode=await run(args);
  else if(mode==='--help')console.log('build-observe.mjs compare --base SHA --head SHA\nbuild-observe.mjs run --stage NAME [--log-level quiet|info|debug] [--receipt NEW_FILE] [--timeout-ms N] [--grace-ms N] -- COMMAND [ARGS]');
  else throw Error('Expected compare, run or --help');
}catch{
  // Error strings from OS/process APIs can contain sensitive paths or arguments.
  console.error('BUILD_OBSERVE_FAILURE invalid arguments, unavailable Git evidence or receipt I/O failure');
  process.exitCode=2;
}
