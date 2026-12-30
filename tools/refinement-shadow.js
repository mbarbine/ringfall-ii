// Local lab only. One outstanding request, no queued frame backlog. A null
// result means preserve the baseline sampler. Never block the game clock.
import {MODEL_BYTES,compatiblePin,validObservation} from './refinement-policy.js';

export const DELIVERY_MS=8;
const disabled=reason=>Object.freeze({ready:false,reason,infer:async()=>null,close(){}});
const valid=b=>Array.isArray(b)&&b.length===2&&Number.isInteger(b[0])&&
  Number.isInteger(b[1])&&Math.abs(b[0])<=32&&Math.abs(b[1])<=24;

export async function openShadowWorker(bytes,pin){
  if(typeof Worker==='undefined'||!globalThis.crypto?.subtle||!compatiblePin(pin)||
     !(bytes instanceof Uint8Array)||!bytes.byteLength||bytes.byteLength>MODEL_BYTES)
    return disabled('unavailable');
  let worker,closed=false,pending=null,sequence=0;
  function settle(value){
    const request=pending;
    pending=null;
    if(request){clearTimeout(request.timer);request.resolve(value);}
  }
  function close(){
    closed=true;
    worker?.terminate();
    settle(null);
  }
  function request(message,budget,transfers=[]){
    if(closed||pending)return Promise.resolve(null);
    return new Promise(resolve=>{
      const id=++sequence;
      pending={id,resolve,started:performance.now(),budget,timer:setTimeout(()=>{
        if(pending?.id!==id)return;
        // The caller may continue immediately. Keep the slot occupied until
        // the late reply is drained, or retire an unresponsive worker.
        resolve(null);
        pending.timer=setTimeout(close,1000);
      },budget)};
      try{worker.postMessage({id,...message},transfers);}
      catch{close();}
    });
  }
  try{
    worker=new Worker(new URL('./refinement-worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
      if(!pending||data?.id!==pending.id)return;
      const elapsed=performance.now()-pending.started;
      settle(Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=pending.budget?data.value:null);
    };
    worker.onmessageerror=close;
    worker.onerror=close;
    const copy=new Uint8Array(bytes);
    const {revision,scope,sha256,version,rules}=pin;
    const identity={revision,scope,sha256,version,rules};
    const result=await request({type:'load',pin:identity,bytes:copy},5000,[copy.buffer]);
    if(!result?.ready||result.sha256!==sha256){close();return disabled(result?.reason??'unavailable');}
    return Object.freeze({
      get ready(){return !closed;},
      async infer(x){
        if(!validObservation(x))return null;
        const response=await request({type:'infer',x:x.slice()},DELIVERY_MS);
        return valid(response)?response:null;
      },
      close
    });
  }catch{close();return disabled('unavailable');}
}
