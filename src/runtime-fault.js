// src/runtime-fault.js
// Contain a failing frame/tick without retrying a partially mutated match.
export function createRuntimeBoundary(report){
 let failure=null,owner=null;
 return {
  get failure(){return failure;},
  clear(){failure=null;owner=null;},
  run(stage,context,operation){
   if(failure)return false;
   if(owner)return false;
   owner=stage;
   try{operation();return true;}
   catch(error){
    const snapshot=context();
    failure={stage,tick:snapshot?.tick??null,rules:snapshot?.version??null,
      fighters:snapshot?.players?.map(f=>({slot:f.slot,mode:f.mode,move:f.action,age:f.age}))??[],
      message:String(error?.message??error),stack:typeof error?.stack==="string"?error.stack.slice(0,4000):""};
    report(failure,error);return false;
   }finally{owner=null;}
  }
 };
}
