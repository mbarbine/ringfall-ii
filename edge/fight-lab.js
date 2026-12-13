// edge/fight-lab.js
import { runCard, rotation } from "../src/card-lab.js";
import { currentRules } from "../src/simulation.js";
import { strategies } from "../src/trials.js";
import { air,channel,rotateShow } from "./channel.js";

// One isolated object per ruleset. Only scheduled work can run the simulator.
// No player accounts, ranked results, inputs or browser identifiers are read.
export function lab(env) {
  return env.LAB.get(env.LAB.idFromName("rules-"+currentRules));
}

export class FightLab {
  constructor(ctx,env) { this.ctx=ctx;this.env=env;this.pending=Promise.resolve(); }

  // Storage awaits can admit another request. Keep bookings and promotions
  // serialized so an alarm and a cold visitor cannot replace one another.
  exclusive(action) {
    const job=this.pending.then(action,action);
    this.pending=job.catch(()=>{});
    return job;
  }

  async publishPolicy(card) {
    if(!this.env?.LAB || !card?.trial)return;
    const sent=await channel(this.env).fetch("https://show/policy",{method:"POST",
      body:JSON.stringify({strategy:card.trial.selected,at:card.at})});
    if(!sent.ok)throw Error("Show policy update failed");
  }

  async update(when) {
    if(!Number.isSafeInteger(when) || when<0)throw Error("Invalid rotation time");
    const storage=this.ctx.storage;
    const history=await storage.get("cards")??[];
    const cycle=Math.floor(when/rotation)*rotation;
    if(history[0]?.at>=cycle) {await this.publishPolicy(history[0]);return;}
    const began=Date.now(),next=runCard(cycle,history);
    next.computeMs=Date.now()-began;
    await storage.put("cards",[next,...history].slice(0,8));
    console.log("Fight Lab",next.at,next.rules,next.count,next.flagged.length,next.pick?.seed);
    await this.publishPolicy(next);
  }

  async alarm(info={}) {
    return this.exclusive(async()=>{
      const id=this.ctx.id, ns=this.env?.LAB;
      const state=await this.ctx.storage.get("channel");
      // A previous deployment can leave an alarm behind. Never migrate
      // its mutable schedule onto the new channel or retry obsolete work.
      if(id && ns && !id.equals(ns.idFromName(
        (state?.kind==="show"?"broadcast-rules-":"rules-")+currentRules))) {
        await this.ctx.storage.deleteAlarm();
        return;
      }
      try {
        if(state?.kind==="show")return await rotateShow(this.ctx.storage,Date.now(),state);
        await this.update(Date.now());
      } catch(error) {
        // A persistent service fault must not exhaust Cloudflare's finite retry
        // count and leave the channel permanently asleep.
        await this.ctx.storage.setAlarm(Date.now()+Math.min(300000,15000*2**(info.retryCount??0)));
        throw error;
      }
    });
  }

  async fetch(request) {
    return this.exclusive(()=>this.respond(request));
  }

  async respond(request) {
    const path=new URL(request.url).pathname;
    if(path==="/air" && request.method==="GET")return air(this.ctx.storage);
    if(path==="/policy" && request.method==="POST") {
      const {strategy,at}=await request.json();
      if(!strategies.includes(strategy) || !Number.isSafeInteger(at) || at<0)
        return new Response("Invalid policy",{status:400});
      const storage=this.ctx.storage,prior=await storage.get("channel");
      if(!prior || at>=(prior.policyAt??0)) {
        await storage.put("channel",{...prior,kind:"show",rules:currentRules,strategy,policyAt:at});
        if(await storage.getAlarm()===null)await storage.setAlarm(Date.now()+100);
      }
      return new Response(null,{status:204});
    }
    if(request.method==="POST") {
      const {scheduledTime}=await request.json();
      if(!Number.isSafeInteger(scheduledTime)||scheduledTime<0)
        return new Response("Invalid rotation time",{status:400});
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
    const lag=latest?Date.now()-latest.at:null;
    const health=!latest?"warming":lag<0?"clock-skew":lag<rotation+300000?"fresh":
      lag<2*rotation?"stale":"stopped";
    return Response.json({
      health,rules:currentRules,latest,match:featured?.pick??null,selectedAt:featured?.at??null,
      nextAt:latest?latest.at+rotation:null,
      history:cards.slice(1).map(({trial,at,count,distinct,share,quiet,families,changes,parries,counters,withHighKick,throwKinds,firstSeconds,openings,carryKinds,carryReversals,matHits,flagged,pick})=>({
        decision:trial?.decision,selected:trial?.selected,at,count,distinct,share,quiet,families,changes,parries,counters,withHighKick,throwKinds,firstSeconds,openings,carryKinds,carryReversals,matHits,flagged:flagged.length,seed:pick?.seed??null
      }))
    },{headers:{"Cache-Control":"no-store"}});
  }
}
