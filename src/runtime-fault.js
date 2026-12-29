// src/runtime-fault.js
// Contain a failing frame/tick without retrying a partially mutated match.
export function createRuntimeBoundary(report,measureStage=null){
 let failure=null,owner=null,stageFailure=null;
 const message=error=>{
  try{return String(error?.message??error);}
  catch{return "Unprintable runtime error";}
 };
 const stack=error=>{
  try{const value=error?.stack;return typeof value==="string"?value.slice(0,4000):"";}
  catch{return "";}
 };
 return {
  get failure(){return failure;},
  // Only an idle boundary can reset; callbacks cannot release an active frame or fault.
  clear(){if(owner!==null)return;failure=null;stageFailure=null;},
  stage(stage,operation){
   if(!owner)return operation();
   // A sibling operation may throw the same value after a recovered fault.
   // Restore prior attribution on success for cleanup during propagation.
   const previous=stageFailure;
   stageFailure=null;
   try{const value=measureStage?measureStage(stage,operation):operation();stageFailure=previous;return value;}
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
   try{if(measureStage)measureStage(stage,operation);else operation();return true;}
   catch(error){
    let tick=null,rules=null,fighters=[],contextError;
    try{
     const snapshot=context();
     tick=snapshot?.tick??null;rules=snapshot?.version??null;
     fighters=snapshot?.players?.map(f=>({slot:f.slot,mode:f.mode,move:f.action,age:f.age}))??[];
    }catch(cause){contextError=message(cause);}
    failure={stage:stageFailure&&Object.is(stageFailure.error,error)?stageFailure.stage:stage,
      entry:stage,tick,rules,fighters,
      message:message(error),stack:stack(error),
      ...(contextError?{contextError}:{})};
    try{report(failure,error);}catch(cause){failure.reportError=message(cause);}
    return false;
   }finally{owner=null;stageFailure=null;}
  }
 };
}
