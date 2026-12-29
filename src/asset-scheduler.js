// src/asset-scheduler.js
// Bound concurrent top-level asset loads; existing source caches own sharing/lifetime.
export class AssetScheduler {
  #active=0;#pending=[];#sequence=0;#completed=0;#failed=0;#peak=0;#queued=new WeakMap();
  constructor(limit=6){if(!Number.isInteger(limit)||limit<1||limit>16)throw new RangeError("Invalid asset concurrency");this.limit=limit;}
  run(load,priority=0){
    if(typeof load!=="function"||!Number.isFinite(priority))return Promise.reject(new TypeError("Invalid asset request"));
    let job;
    const request=new Promise((resolve,reject)=>{job={load,priority,order:this.#sequence++,resolve,reject};});
    job.request=request;
    this.#queued.set(request,job);
    this.#pending.push(job);
    this.#sort();
    this.#drain();
    return request;
  }
  // A real match can adopt a queued desk request without downloading it twice.
  promote(request,priority){
    const job=this.#queued.get(request);
    if(!job||!Number.isFinite(priority)||priority<=job.priority)return false;
    job.priority=priority;
    this.#sort();
    return true;
  }
  #sort(){this.#pending.sort((a,b)=>b.priority-a.priority||a.order-b.order);}
  #drain(){
    while(this.#active<this.limit&&this.#pending.length){
      const job=this.#pending.shift();this.#active++;this.#peak=Math.max(this.#peak,this.#active);
      this.#queued.delete(job.request);
      Promise.resolve().then(job.load).then(
        value=>this.#settle(job,true,value),
        error=>this.#settle(job,false,error));
    }
  }
  // Release capacity before exposing the result; admit queued work in priority order.
  #settle(job,ok,value){
    this.#active--;
    if(ok){this.#completed++;job.resolve(value);}
    else{this.#failed++;job.reject(value);}
    this.#drain();
  }
  stats(){return {active:this.#active,queued:this.#pending.length,completed:this.#completed,failed:this.#failed,peak:this.#peak,limit:this.limit}}
}
export const assetScheduler=new AssetScheduler(6);
