// src/runtime-fault.js
// Contain a failing frame/tick without retrying a partially mutated match.
export function createRuntimeBoundary(report){
 let failure=null,owner=null,stageFailure=null;
 const message=error=>String(error?.message??error);
 return {
  get failure(){return failure;},
  clear(){failure=null;owner=null;stageFailure=null;},
  stage(stage,operation){
   if(!owner)return operation();
   try{return operation();}
   catch(error){
    // Keep the innermost stage for this exception, including primitive throws.
    if(!stageFailure||!Object.is(stageFailure.error,error))stageFailure={stage,error};
    throw error;
   }
  },
  run(stage,context,operation){
   if(failure)return false;
   if(owner)return false;
   owner=stage;stageFailure=null;
   try{operation();return true;}
   catch(error){
    let snapshot=null,contextError;
    try{snapshot=context();}catch(cause){contextError=message(cause);}
    failure={stage:stageFailure&&Object.is(stageFailure.error,error)?stageFailure.stage:stage,
      entry:stage,tick:snapshot?.tick??null,rules:snapshot?.version??null,
      fighters:snapshot?.players?.map(f=>({slot:f.slot,mode:f.mode,move:f.action,age:f.age}))??[],
      message:message(error),stack:typeof error?.stack==="string"?error.stack.slice(0,4000):"",
      ...(contextError?{contextError}:{})};
    try{report(failure,error);}catch(cause){failure.reportError=message(cause);}
    return false;
   }finally{owner=null;stageFailure=null;}
  }
 };
}
