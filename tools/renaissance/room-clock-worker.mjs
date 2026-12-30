// Diagnostic entry only. Wrangler's deployed main stays edge/worker.js.
// Observe the same clock passed by RingRoom.begin's interval to expiry.
// Expiry still runs first with its original timestamp on every invocation.
import {RingRoom as OrdinaryRoom,FightLab as OrdinaryLab} from '../../edge/worker.js';
import {cadence,clockTag,showTag} from './room-cadence.mjs';
import {dispatchTag,observeDispatch} from './room-dispatch.mjs';
export {default,FederationLadder,WrestlerRegistry,CornerCoach} from '../../edge/worker.js';

export class RingRoom extends OrdinaryRoom{
  constructor(ctx,env){
    super(ctx,env);
    if(env?.FRWF_LOCAL_DISPATCH==='1')
      observeDispatch(this,row=>console.log(dispatchTag+JSON.stringify(row)));
  }
  async begin(){
    this.pulse=cadence(row=>console.log(clockTag+JSON.stringify(row)));
    return super.begin();
  }
  expireInputs(at){
    const result=super.expireInputs(at);
    try{this.pulse?.(at,Date.now(),this.match.tick,this.missing.size);}catch{}
    return result;
  }
}

export class FightLab extends OrdinaryLab{
  async alarm(info){
    const start=Date.now();
    const state=await super.alarm(info);
    if(state?.kind==='show'){
      try{console.log(showTag+JSON.stringify([start,Date.now(),state.sequence,
        state.current?.end??0,state.next?.end??0,state.failures]));}catch{}
    }
    return state;
  }
}
