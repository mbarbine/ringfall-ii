// tools/browser-ci-summary.mjs
// Publish only test identity and outcome metadata; raw reports stay untouched.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const outcomes=new Set(['expected','unexpected','flaky','skipped']);
const statuses=new Set(['passed','failed','timedOut','skipped','interrupted']);
function scalar(value,label){
 if(typeof value!=='string'||value.length>1024||/[\u0000-\u001f\u007f]/.test(value))throw Error(`Invalid ${label}`);
 return value;
}
function number(value,label){
 if(!Number.isFinite(value)||value<0)throw Error(`Invalid ${label}`);
 return value;
}
function fileName(value){
 const file=scalar(value,'spec file');
 if(!file.split('/').every(part=>/^[A-Za-z0-9_.-]+$/.test(part)&&part!=='.'&&part!=='..')||!file.endsWith('.spec.js'))throw Error('Invalid browser spec path');
 return file;
}
function member(value,allowed,label){if(!allowed.has(value))throw Error(`Invalid ${label}`);return value;}
function list(value,label){if(!Array.isArray(value))throw Error(`Invalid ${label}`);return value;}

export function browserCiSummary(raw){
 const report=JSON.parse(raw.toString('utf8'));
 const tests=[],seen=new Set();
 function visit(suite){
  for(const spec of list(suite.specs??[],'specs')){
   for(const test of list(spec.tests,'tests')){
    const id=scalar(spec.id,'spec id'),projectId=scalar(test.projectId,'project id');
    const key=JSON.stringify([id,projectId]);
    if(!id||seen.has(key))throw Error('Missing or duplicate browser test identity');
    seen.add(key);
    tests.push({id,projectId,projectName:scalar(test.projectName,'project name'),file:fileName(spec.file),
     line:number(spec.line,'line'),column:number(spec.column,'column'),title:scalar(spec.title,'spec title'),
     expectedStatus:member(test.expectedStatus,statuses,'expected status'),status:member(test.status,outcomes,'test outcome'),
     attempts:list(test.results,'results').map(result=>({status:member(result.status,statuses,'attempt status'),
      durationMs:number(result.duration,'attempt duration'),retry:number(result.retry,'retry')}))});
   }
  }
  for(const child of list(suite.suites??[],'child suites'))visit(child);
 }
 for(const suite of list(report.suites,'suites'))visit(suite);
 const stats=report.stats;
 return {schema:1,rawReport:{bytes:raw.length,sha256:createHash('sha256').update(raw).digest('hex')},
  totals:{expected:number(stats.expected,'expected count'),unexpected:number(stats.unexpected,'unexpected count'),
   flaky:number(stats.flaky,'flaky count'),skipped:number(stats.skipped,'skipped count'),durationMs:number(stats.duration,'report duration'),
   globalErrors:list(report.errors,'global errors').length},tests};
}

export function writeBrowserCiSummary(root=process.cwd()){
 const input=resolve(root,'test-results/browser-report.json'),output=resolve(root,'test-results/browser-ci-summary.json'),temp=output+'.tmp';
 rmSync(output,{force:true});rmSync(temp,{force:true});
 try{
  const summary=browserCiSummary(readFileSync(input));
  writeFileSync(temp,JSON.stringify(summary,null,2)+'\n',{flag:'wx'});renameSync(temp,output);
  return summary;
 }finally{rmSync(temp,{force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{writeBrowserCiSummary();}catch{console.error('Browser CI summary unavailable; no raw report will be uploaded.');process.exitCode=1;}
}
