// tools/qualification-plan.mjs
// Pure release orchestration; never equate a local test pass with deployment approval.
const sha=/^[0-9a-f]{40}$/;
export function parseQualificationArgs(args){
 const options={};
 for(let i=0;i<args.length;i+=2){
  const flag=args[i],value=args[i+1];
  if(!['--revision','--receipt','--scope'].includes(flag)||Object.hasOwn(options,flag)||!value||value.startsWith('--'))throw Error('Usage: qualify-release.mjs [--revision <full-sha>] [--receipt <path>] [--scope charter|program]');
  options[flag]=value;
 }
 if(options['--revision']&&!sha.test(options['--revision']))throw Error('Supply a full lowercase commit SHA');
 const scope=options['--scope'];
 if(scope!==undefined&&!['charter','program'].includes(scope))throw Error('Scope must be charter or program');
 return {revision:options['--revision']??null,receipt:options['--receipt']??null,...(scope?{scope}:{})};
}
export function assertCandidate(expected,actual,status){
 if(!sha.test(expected)||actual!==expected)throw Error('Candidate must match checked-out HEAD');
 if(status.length)throw Error('Qualification requires a clean checkout');
}
const npm=(id,script,...args)=>({id,command:['npm','run',script,...args]});
export function qualificationPlan(revision,receipt,scope='charter'){
 if(!sha.test(revision))throw Error('Invalid candidate revision');
 if(!['charter','program'].includes(scope))throw Error('Scope must be charter or program');
 return [npm('modern-boundary','check:modern'),npm('art','verify:art'),npm('archive','verify:archive'),npm('controls','test:controls'),{id:'suite',command:['npm','test']},npm('legacy','test:legacy'),npm('timing','test:timing'),npm('contact','test:contact'),npm('rooms','test:rooms'),npm('browser','test:browser'),npm('fight-lab','test:fight-lab'),npm('show','test:show'),{id:'gates',command:['node','tools/check-unleashed-gates.mjs','--revision',revision,...(scope==='program'?['--scope','program']:[]),...(receipt?['--receipt',receipt]:[])]}];
}
export function runQualificationStages(plan,{run,verify,now=Date.now}){
 const stages=plan.map(s=>({...s,status:'not-run',exitCode:null,durationMs:null}));
 let failedStage=null;
 for(const row of stages){
  const started=now();
  try{
   verify();
   const result=run(row.command,row.id);
   row.exitCode=Number.isInteger(result.status)?result.status:1;
   if(result.error)row.error=String(result.error.message??result.error);
   if(result.signal)row.signal=result.signal;
   if(row.exitCode!==0||result.error||result.signal)throw Error('Stage did not complete successfully');
   verify();
   row.status='pass';
  }catch(error){row.status='fail';row.error??=String(error.message??error);failedStage=row.id;}
  row.durationMs=Math.max(0,now()-started);
  if(failedStage)break;
 }
 return {stages,failedStage};
}
