// Build an offline, searchable, local digest. No links to private artifacts,
// embedded media, network requests, storage access or deploy capability.
import {parseArgs} from 'node:util';
import {createHash} from 'node:crypto';
import {readFileSync,lstatSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {currentRules} from '../../src/league.js';
import {parseInventoryIds,readStabilizationContract} from '../check-stabilization-batches.mjs';
import {assertCandidate} from '../qualification-plan.mjs';
import {fresh,limited,save,hash,json,privateJob} from '../dockyard/workspace.mjs';
import {observations} from './observations.mjs';
import {sealJob} from '../dockyard/retention.mjs';
import {account,sha} from './gates.mjs';
import {install} from './desk.js';

const root=fileURLToPath(new URL('../../',import.meta.url));
const style=readFileSync(new URL('./desk.css',import.meta.url),'utf8');
const cspHash=s=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const git=(...args)=>execFileSync('git',['--no-replace-objects',...args],{cwd:root,encoding:'utf8'}).trim();
const check=revision=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain','--untracked-files=all'));
const parse=bytes=>JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(bytes));

export function html(data){
  const script='('+install.toString()+')('+JSON.stringify(data).replaceAll('<','\\u003c')+')';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspHash(style)}; script-src ${cspHash(script)}; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>FRWF · Renaissance review</title><style>${style}</style></head>
<body><main><header><div><small>FRWF II &nbsp; / &nbsp; RENAISSANCE</small><h1>Evidence desk</h1></div>
<div id="identity"><code id="commit"></code><div id="build"></div></div></header>
<div id="counters"></div>
<p>Local engineering observations. Acceptance requires a reviewed receipt for this build. Publication is controlled separately.</p>
<p id="expiry"></p>
<section aria-label="Search evidence" id="filters">
<label>Search<input type="search" id="query" placeholder="Wrestler, action or check" maxlength="80"></label>
<label>Collection<select id="group"><option value="">All collections</option></select></label>
<label>State<select id="state"><option value="">All states</option></select></label>
<button type="button" id="clear">Clear filters</button></section>
<nav aria-label="Record pages"><span id="count" role="status"></span><button id="prev">Previous</button><button id="next">Next</button></nav>
<section id="list" aria-label="Records"></section>
<noscript>Enable local JavaScript or open the adjacent summary.json file.</noscript></main>
<script>${script}</script></body></html>\n`;
}

function stabilization(revision,receipt){
  const r=spawnSync(process.execPath,['tools/check-stabilization-batches.mjs','--revision',revision,'--json',
    ...(receipt?['--receipt',resolve(receipt)]:[])],{cwd:root,maxBuffer:16*1024*1024});
  if(![0,1].includes(r.status))throw Error('Stabilization accounting failed. Inspect its original CLI output.');
  const report=parse(r.stdout);
  if(report.exitCode!==r.status)throw Error('Inconsistent stabilization process outcome.');
  return report;
}

async function main(){
  const {values:v}=parseArgs({options:{revision:{type:'string'},out:{type:'string'},receipt:{type:'string'},
    stabilization:{type:'string'},input:{type:'string',multiple:true,default:[]},gate:{type:'boolean'}}});
  if(!sha(v.revision)||!v.out||v.input.length>128)
    throw Error('Use --revision FULL_SHA --out NEW_DIRECTORY [--input FILE] [--receipt FILE] [--stabilization FILE] [--gate].');
  check(v.revision);
  const dir=v.receipt?await privateJob(dirname(resolve(v.receipt))):null;
  const receipt=dir?parse(await limited(v.receipt,1024*1024,true)):undefined;
  const verify=({file,sha256})=>{
    const path=join(dir,file),s=lstatSync(path);
    return s.isFile()&&s.nlink===1&&s.size>0&&s.size<=8*1024*1024&&hash(readFileSync(path))===sha256;
  };
  const result=account({revision:v.revision,stabilization:stabilization(v.revision,v.stabilization),
    committedAt:Date.parse(git('show','-s','--format=%cI','HEAD')),receipt,verify});
  const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
  const inventory=parseInventoryIds(readFileSync(join(root,readStabilizationContract().inventory.source),'utf8'));
  const desk={...result,inventory,rules:currentRules,three:pkg.dependencies.three,node:process.version,
    generatedAt:new Date().toISOString(),observations:[],expiresAt:null};
  let total=0;
  const inputs=new Set();
  for(const path of v.input){
    const bytes=await limited(path,16*1024*1024),key=hash(bytes);
    total+=bytes.length;
    if(total>128*1024*1024||inputs.has(key))throw Error('Duplicate or excessive input.');
    inputs.add(key);
    const value=parse(bytes);
    const rows=observations(value,v.revision,key);
    if(value.expiresAt){
      const time=Date.parse(value.expiresAt);
      if(!Number.isFinite(time)||time<=Date.now()||time>Date.now()+43200000)
        throw Error('Invalid review expiry.');
      if(!desk.expiresAt||time<Date.parse(desk.expiresAt))desk.expiresAt=new Date(time).toISOString();
    }
    desk.observations.push(...rows);
    if(desk.observations.length>12000)throw Error('Split this study across reports.');
  }
  check(v.revision);
  const out=await fresh(v.out),summary=json(desk),page=html(desk);
  await save(join(out,'summary.json'),summary);
  await save(join(out,'index.html'),page);
  await save(join(out,'SHA256SUMS'),hash(page)+'  index.html\n'+hash(summary)+'  summary.json\n');
  if(desk.expiresAt)await sealJob(out,'desk',desk.expiresAt);
  console.log(json({revision:v.revision,qualified:result.qualified,stabilization:result.stabilization,
    observations:desk.observations.length,acceptedPendingUser:result.acceptedPendingUser,releaseAuthorized:false}));
  if(v.gate&&!result.acceptedPendingUser)process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  main().catch(error=>{console.error(error.message);process.exitCode=2;});
}
