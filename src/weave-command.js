// src/weave-command.js
// The weave owns exactly one reserved return. Every other edge is explicit.
export function reserveWeaveReply(f,input,tick,receipt){
 if(!input?.act)return;
 if(tick<=f.guardContact.impact||!['punch','kick','grapple'].includes(input.act)){
  receipt(f,tick,input,'rejected','weave-window');return;
 }
 if(f.weaveReply){receipt(f,tick,input,'rejected','weave-return-occupied');return;}
 f.weaveReply={...input};receipt(f,tick,input,'queued','weave-return');
}
export function releaseWeaveReply(m,f,p,contact,api){
 const reply=f.weaveReply;
 f.weaveReply=null;api.ready(f);
 if(contact.evaded)f.guardContact=contact;
 if(!reply)return;
 if(!contact.evaded||!api.returnOpen(m,f,p)){
  api.inputReceipt(f,m.tick,reply,'canceled','weave-return-closed');return;
 }
 f.activePressId=reply.pressId??null;
 try{
  const accepted=api.answerParry(m,f,p,reply);
  if(accepted)api.completeTransition(f);
  api.inputReceipt(f,m.tick,reply,accepted?'started':'rejected',accepted?'weave-return':'weave-return-unavailable',
   accepted?{move:f.action,target:f.target,actionInstance:f.actionInstance}:{});
 }finally{f.activePressId=null;}
}
