// Diagnostic entry only. Wrangler's deployed main stays edge/worker.js.
// Observe the same clock passed by RingRoom.begin's interval to expiry.
// Expiry still runs first with its original timestamp on every invocation.
import {RingRoom as OrdinaryRoom} from '../../edge/worker.js';
import {cadence,clockTag} from './room-cadence.mjs';
export {default,FederationLadder,WrestlerRegistry,CornerCoach,FightLab} from '../../edge/worker.js';

export class RingRoom extends OrdinaryRoom{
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
