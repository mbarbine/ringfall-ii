// edge/fight-lab.js
import { runCard, rotation } from "../src/card-lab.js";
import { currentRules } from "../src/simulation.js";

// One isolated object per ruleset. Only scheduled work can run the simulator.
// No player accounts, ranked results, inputs or browser identifiers are read.
export function lab(env) {
  return env.LAB.get(env.LAB.idFromName("rules-"+currentRules));
}

export class FightLab {
  constructor(ctx) { this.ctx=ctx; }

  async update(when) {
    const storage=this.ctx.storage;
    const history=await storage.get("cards")??[];
    const cycle=Math.floor(when/rotation)*rotation;
    if(history[0]?.at>=cycle)return;
    const next=runCard(cycle,history);
    await storage.put("cards",[next,...history].slice(0,8));
    console.log("Fight Lab",next.at,next.rules,next.count,next.flagged.length,next.pick?.seed);
  }

  async alarm() { await this.update(Date.now()); }

  async fetch(request) {
    if(request.method==="POST") {
      const {scheduledTime}=await request.json();
      await this.update(scheduledTime);
      return new Response(null,{status:204});
    }
    const storage=this.ctx.storage;
    const cards=await storage.get("cards")??[];
    // Bootstrap a newly deployed ruleset without making the first visitor
    // wait for the next UTC slot. The alarm handler is retryable and idempotent.
    if(!cards.length && await storage.getAlarm()===null)
      await storage.setAlarm(Date.now()+1000);
    const latest=cards[0]??null;
    const featured=cards.find(c=>c.pick);
    return Response.json({
      rules:currentRules,latest,match:featured?.pick??null,selectedAt:featured?.at??null,
      nextAt:latest?latest.at+rotation:null,
      history:cards.slice(1).map(({at,count,distinct,share,quiet,families,changes,parries,counters,withHighKick,throwKinds,firstSeconds,openings,carryKinds,carryReversals,flagged,pick})=>({
        at,count,distinct,share,quiet,families,changes,parries,counters,withHighKick,throwKinds,firstSeconds,openings,carryKinds,carryReversals,flagged:flagged.length,seed:pick?.seed??null
      }))
    },{headers:{"Cache-Control":"no-store"}});
  }
}
