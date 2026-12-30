import {openShadowPolicy} from './refinement-policy.js';

let policy=null,last=0;
self.onmessage=async({data})=>{
  if(!Number.isSafeInteger(data?.id)||data.id!==last+1)return;
  last=data.id;
  let value=null;
  if(data.type==='load'&&last===1){
    policy=await openShadowPolicy(data.bytes,data.pin);
    value={ready:policy.ready,sha256:policy.sha256,reason:policy.reason};
  }else if(data.type==='infer'&&policy?.ready){
    value=policy.infer(data.x);
  }
  self.postMessage({id:data.id,value});
};
