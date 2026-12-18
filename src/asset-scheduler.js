// src/asset-scheduler.js
// Bound concurrent top-level asset loads; existing source caches own sharing/lifetime.
export class AssetScheduler {
  #active=0;#pending=[];#sequence=0;#completed=0;#failed=0;#peak=0;
  constructor(limit=6){if(!Number.isInteger(limit)||limit<1||limit>16)throw new RangeError("Invalid asset concurrency");this.limit=limit;}
  run(load,priority=0){
    if(typeof load!=="function"||!Number.isFinite(priority))return Promise.reject(new TypeError("Invalid asset request"));
    return new Promise((resolve,reject)=>{
      this.#pending.push({load,priority,order:this.#sequence++,resolve,reject});
      this.#pending.sort((a,b)=>b.priority-a.priority||a.order-b.order);
      this.#drain();
    });
  }
  #drain(){
    while(this.#active<this.limit&&this.#pending.length){
      const job=this.#pending.shift();this.#active++;this.#peak=Math.max(this.#peak,this.#active);
      Promise.resolve().then(job.load).then(value=>{this.#completed++;job.resolve(value)},error=>{this.#failed++;job.reject(error)})
        .finally(()=>{this.#active--;this.#drain()});
    }
  }
  stats(){return {active:this.#active,queued:this.#pending.length,completed:this.#completed,failed:this.#failed,peak:this.#peak,limit:this.limit}}
}
export const assetScheduler=new AssetScheduler(6);
