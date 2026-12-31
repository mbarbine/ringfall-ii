// Pair a private ESM build in two engines. Never change source files,
// publication entries, global Math, historical modules or recording bytes.
import {build} from 'vite';
import {chromium} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {mkdtemp,realpath,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {assertCandidate} from '../qualification-plan.mjs';
import {fresh,hash,json,save} from '../dockyard/workspace.mjs';
import {playScripts,planPlay,forecast} from './standing-play-plan.mjs';

const home=fileURLToPath(new URL('../../',import.meta.url));
const methods=['native','axis','angle'];
const referenceMethods=['native','reference'];
const origin='http://127.0.0.1:4211';
const need=(ok,why)=>{if(!ok)throw Error('Paired replay: '+why);};
const mismatch=(a,b)=>{
  need(a.length===b.length&&a.length>0,'different durations');
  const index=a.findIndex((s,i)=>s!==b[i]);
  return index===-1?null:index+1;
};

export function directions(source,relativeName){
  if(!/^src\/(?!legacy\/|archive\/)[\w./-]+\.js$/.test(relativeName)||
    relativeName.includes('..')||!source.includes('Math.atan2('))return null;
  need(!source.includes('__reviewDirection'),'binding conflict');
  return source.replaceAll('Math.atan2(','__reviewDirection(');
}

// Instrument one expression only in the isolated centerline build. Reject
// a renamed binding or changed calculation rather than silently measuring
// a stale source, a different contact formula or a historical rule set.
export function instrumentWear(source,name){
  if(name!=='src/strike-context.js')return null;
  const calculation='num(region[matchSide])*.75+num(region[1-matchSide])*.25';
  const line='const wear=clamp('+calculation+');';
  need(source.split(line).length===2&&!source.includes('__recordWear'),'unknown wear binding');
  return source.replace(line,'const wear=clamp(__recordWear(tick,move.id,zone,matchSide,x,z,facing,'+
    'num(region[0]),num(region[1]),'+calculation+'));');
}

export async function pairedModule(root,profile='comparison'){
  const centered=profile==='centerline-study';
  const reference=profile==='arm-reference-v1';
  need(profile==='comparison'||profile==='direction-v1'||reference||centered,'unknown arithmetic');
  const fixed=profile==='direction-v1';
  const entry=reference?'reference-match.mjs':fixed?'direction-match.mjs':centered?'strike-side-replay.mjs':'replay-integrator.mjs';
  const fn=reference?'referenceAngle':fixed?'geometricAngle':'compareDirection';
  const touched=new Map();
  const helper=join(root,'tools/renaissance',reference?'reference-angle.mjs':'replay-angle.mjs');
  const plugin={name:'frwf-local-comparison',enforce:'pre',transform(source,id){
    const name=relative(root,id),changed=directions(source,name);
    const observed=centered?instrumentWear(changed??source,name):null;
    if(changed===null&&observed===null)return;
    touched.set(name,hash(source));
    let imports=changed===null?'':'import {'+fn+' as __reviewDirection} from '+JSON.stringify(helper)+';\n';
    if(observed!==null)imports+='import {observeWear as __recordWear} from '+
      JSON.stringify(join(root,'tools/renaissance/strike-side.mjs'))+';\n';
    return {code:imports+(observed??changed),map:null};
  }};
  const result=await build({root,configFile:false,publicDir:false,logLevel:'error',plugins:[plugin],
    build:{minify:false,write:false,target:'esnext',copyPublicDir:false,
      lib:{entry:join(root,'tools/renaissance',entry),formats:['es']},
      rolldownOptions:{output:{codeSplitting:false}}}});
  const emitted=[result].flat().flatMap(r=>r.output);
  need(emitted.length===1&&emitted[0].type==='chunk'&&emitted[0].imports.length===0&&
    emitted[0].dynamicImports.length===0&&touched.has('src/simulation.js'),'incomplete bundle');
  if(centered)need(touched.has('src/strike-context.js'),'missing contact observer');
  const code=emitted[0].code;
  return {code,sha256:hash(code),modules:Object.fromEntries([...touched].sort())};
}

export function compareBranches(record,measurements,reference=false){
  const {states,decisions}=record;
  const out={};
  for(const method of reference?referenceMethods:methods){
    const {node,browser}=measurements[method]??{};
    need(node&&browser,'missing '+method+' pair');
    for(const r of [node,browser]){
      for(const field of ['states','decisions'])need(Array.isArray(r[field])&&r[field].length===states.length&&
        r[field].every(s=>/^[a-f0-9]{64}$/.test(s)),'incomplete observation');
    }
    if(method==='native')need(!mismatch(states,node.states)&&!mismatch(decisions,node.decisions),
      'ordinary Node build differs from source');
    out[method]={firstCrossEngine:mismatch(node.states,browser.states),
      decisionCrossEngine:mismatch(node.decisions,browser.decisions),
      browserDecisionChanged:mismatch(measurements.native.browser.decisions,browser.decisions),
      nodeChanged:mismatch(states,node.states),browserChanged:mismatch(measurements.native.browser.states,browser.states),
      nodeDecision:mismatch(decisions,node.decisions),browserDecision:mismatch(decisions,browser.decisions),
      nodeSha256:hash(json(node.states)),browserSha256:hash(json(browser.states))};
  }
  return out;
}

export async function compareCentered(root,use){
  const artifact=await pairedModule(root,'centerline-study');
  const modes=['native','angle'].flatMap(a=>['current','tie','symmetric'].map(p=>a+'/'+p));
  return both(artifact.code,(browser,run)=>use({browser,run,modes,pin:artifact.sha256,modules:artifact.modules}),modes);
}

async function both(code,use,selected=methods){
  // A loopback-only browser route serves exactly two in-memory responses.
  // There is no open listening socket or path supplied by a receipt.
  const dir=await mkdtemp(join(tmpdir(),'frwf-paired-'));
  const file=join(dir,'comparison.mjs');
  let browser;
  try{
    await save(file,code);
    const {integrate}=await import(pathToFileURL(file).href);
    browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
      ...(selected===methods?{}:{args:['--disable-gpu']})});
    const page=await browser.newPage({serviceWorkers:'block'});
    await page.route('**/*',r=>{
      const path=r.request().url();
      if(path===origin+'/')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Local replay</title>'});
      if(path===origin+'/comparison.mjs')return r.fulfill({contentType:'text/javascript',body:code});
      return r.abort();
    });
    await page.goto(origin+'/');
    await page.evaluate(async()=>{globalThis.replay=(await import('/comparison.mjs')).integrate;});
    return await use(browser.version(),async input=>{
      const values={};
      for(const method of selected){
        const node=await integrate(input,method);
        const browser=await page.evaluate(([packet,mode])=>globalThis.replay(packet,mode),[input,method]);
        values[method]={node,browser};
      }
      return values;
    });
  }finally{
    try{await browser?.close();}
    finally{await unlink(file);await rmdir(dir);}
  }
}

export async function compareRun({scope='smoke',out,reference=false}){
  const selected=reference?referenceMethods:methods;
  need(['smoke','direct','all','extended'].includes(scope),'unknown scope');
  const root=await realpath(home),git=(...args)=>execFileSync('git',['--no-replace-objects',...args],{
    encoding:'utf8',cwd:root}).trim();
  need(root===await realpath('.'),'use the project root');
  const revision=git('rev-parse','HEAD'),clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),
    git('status','--porcelain','--untracked-files=all','--ignore-submodules=none'));
  clean();
  const target=await fresh(out),seeds=['all','extended'].includes(scope)?256:0;
  const plan=planPlay(scope,seeds),scripts=playScripts(scope,seeds);
  const {code,sha256,modules}=await pairedModule(root);
  const rows=[],profile=Object.fromEntries(selected.map(m=>[m,{nodeMs:0,browserMs:0}]));
  const browser=await both(code,async(version,run)=>{
    for(const c of plan.cases.filter(c=>c.host==='harness'))for(const guard of [false,true]){
      const record=forecast(scripts[c.trial],c.beat,guard);
      const {options,local,tape}=record;
      const values=await run({options,local,tape});
      for(const m of selected){
        profile[m].nodeMs+=values[m].node.elapsedMs;
        profile[m].browserMs+=values[m].browser.elapsedMs;
      }
      rows.push({key:c.key,guard,local,ticks:record.ticks,commandSha256:hash(json(tape)),
        observations:compareBranches(record,values,reference)});
      if(rows.length%50===0)console.log('Completed',rows.length,'replays');
    }
    return version;
  },selected);
  clean();
  need(rows.length&&rows.length===2*plan.cases.filter(c=>c.host==='harness').length,'missing replays');
  const counts={};
  for(const m of selected){
    const fields=['firstCrossEngine','decisionCrossEngine','nodeChanged','browserChanged',
      'nodeDecision','browserDecision','browserDecisionChanged'];
    counts[m]=Object.fromEntries(fields.map(f=>[f,rows.filter(r=>r.observations[m][f]!==null).length]));
  }
  const identical=reference&&rows.every(({observations:{reference:r}})=>
    [r.firstCrossEngine,r.decisionCrossEngine,r.nodeChanged,r.nodeDecision].every(n=>n===null));
  const result={kind:reference?'paired-reference-replay':'paired-numeric-replay',schema:1,revision,node:process.version,browser,
    ...(reference?{reference:'arm-reference-v1',matchesSource:identical,platform:process.platform,architecture:process.arch}:{}),
    bundleSha256:sha256,modules,scope,seeds,scheduleSha256:hash(json(plan)),branches:rows.length,
    ticks:rows.reduce((n,r)=>n+r.ticks,0),counts,rows,activationAllowed:false};
  const digest=hash(json(result));
  await save(join(target,'replay.json'),json({result,digest,profile}));
  return {revision,scope,digest,branches:rows.length,ticks:result.ticks,counts,profile,
    ...(reference?{matchesSource:identical}:{})};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values}=parseArgs({options:{out:{type:'string'},scope:{type:'string'},reference:{type:'boolean'}}});
  const report=await compareRun(values);
  console.log(json(report).trim());
  if(values.reference&&!report.matchesSource)process.exitCode=1;
}
