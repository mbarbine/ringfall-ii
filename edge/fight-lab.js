// edge/fight-lab.js
import { cardRounds, rotation } from "../src/card-lab.js";
import { runScheduled } from "./lab-turns.js";
import {isFeedbackInbox,feedbackInbox} from "./replay-feedback.js";
import { currentRules } from "../src/simulation.js";
import { strategies } from "../src/trials.js";
import { air,channel,channelName,rotateShow } from "./channel.js";
import { labHealth } from "./health.js";
import { createTelemetryAggregate, mergeAggregate, absorbRecord } from "../src/match-telemetry.js";
import { analyzeAggregate, proposeTable } from "../src/telemetry-analysis.js";
import { DIFFICULTY_TABLES, currentDifficultyTableVersion } from "../src/cpu-difficulty-table.js";
import { forgePersona, forgeRecap } from "./persona-forge.js";
import { smallJSON } from "./request.js";
import { normalizeTelemetryRecord, telemetryMaxBytes } from "./telemetry-policy.js";

// One isolated object per ruleset. Only scheduled work can run the simulator.
// No player accounts, ranked results, inputs or browser identifiers are read.
export const labName="rules-"+currentRules;

// Historical telemetry mixed scheduled evaluations with anonymous submissions.
// Retain those keys for review; begin an explicitly sourced aggregate instead
// of treating unverifiable historical data as evidence for CPU proposals.
const evaluated = {aggregate:"evaluated-telemetry-v1",report:"evaluated-telemetry-report-v1",
  proposal:"evaluated-telemetry-proposal-v1"};
const submitted = {aggregate:"submitted-telemetry-v1",report:"submitted-telemetry-report-v1"};
export const lab=env=>env.LAB.get(env.LAB.idFromName(labName));

export class FightLab {
  constructor(ctx,env) { this.ctx=ctx;this.env=env;this.pending=Promise.resolve(); }

  // Storage awaits can admit another request. Keep bookings and promotions
  // serialized so an alarm and a cold visitor cannot replace one another.
  exclusive(action) {
    const job=this.pending.then(action,action);
    this.pending=job.catch(()=>{});
    return job;
  }

  async active(kind) {
    // Stored rules can already have been overwritten by an old deployment.
    // Only the canonical object identity may schedule current-epoch work.
    if(!this.ctx.id || !this.env?.LAB)return true;
    const expected=this.env.LAB.idFromName(kind==="show"?channelName:labName);
    if(String(this.ctx.id)===String(expected))return true;
    await this.ctx.storage.deleteAlarm();
    if(!await this.ctx.storage.get("retired"))
      await this.ctx.storage.put("retired",{kind,retiredAt:Date.now(),rules:currentRules});
    return false;
  }

  async publishPolicy(card) {
    if(!this.env?.LAB || !card?.trial)return;
    const sent=await channel(this.env).fetch("https://show/policy",{method:"POST",
      body:JSON.stringify({strategy:card.trial.selected,at:card.at})});
    if(!sent.ok)throw Error("Show policy update failed");
  }

  async saveEvaluation(next,history) {
    const storage=this.ctx.storage;
    const checkpoint={cards:[next,...history].slice(0,8)};
    if(next.telemetry) {
      const agg=await storage.get(evaluated.aggregate)??createTelemetryAggregate();
      mergeAggregate(agg,next.telemetry);
      checkpoint[evaluated.aggregate]=agg;
      checkpoint[evaluated.report]=analyzeAggregate(agg);
      checkpoint[evaluated.proposal]=proposeTable(
        DIFFICULTY_TABLES[currentDifficultyTableVersion],agg,"cpu-diff-v2");
    }
    // One atomic write prevents a completed-card marker from surviving a
    // missing aggregate/report and making the next delivery skip that evidence.
    await storage.put(checkpoint);
  }

  async update(when) {
    if(!Number.isSafeInteger(when) || when<0)throw Error("Invalid rotation time");
    const storage=this.ctx.storage;
    if(!await this.active("lab"))return;
    const history=await storage.get("cards")??[];
    const cycle=Math.floor(when/rotation)*rotation;
    if(history[0]?.at>=cycle) {
      const prior=await storage.get("health")??{},began=Date.now();
      try {
        await this.publishPolicy(history[0]);
        if(prior.failures)await storage.put("health",{...prior,failures:0,
          lastAttemptAt:began,lastSuccessAt:Date.now()});
      } catch(error) {
        await this.failed(prior,began);
        throw error;
      }
      if(await storage.getAlarm()===null)
        await storage.setAlarm(Math.max(Date.now()+1000,history[0].at+rotation));
      return;
    }
    const began=Date.now(),prior=await storage.get("health")??{};
    await storage.put("health",{...prior,lastAttemptAt:began});
    try {
      const next=await runScheduled(cardRounds(cycle,history,true));
      next.computeMs=Date.now()-began;
      await this.saveEvaluation(next,history);
      await this.publishPolicy(next);
      await storage.put("health",{lastAttemptAt:began,lastSuccessAt:Date.now(),
        computeMs:next.computeMs,failures:0});
      await storage.setAlarm(Math.max(Date.now()+1000,cycle+rotation));
      console.log("Fight Lab",next.at,next.rules,next.count,next.flagged.length,next.pick?.seed,
        "computeMs",next.computeMs);
    } catch(error) {
      await this.failed(prior,began);
      throw error;
    }
  }

  async failed(prior,began) {
    const failures=Math.min(6,(prior.failures??0)+1);
    await this.ctx.storage.put("health",{...prior,lastAttemptAt:began,failures});
    await this.ctx.storage.setAlarm(Date.now()+Math.min(300000,15000*2**failures));
  }

  async alarm(info={}) {
    return this.exclusive(async()=>{
      try {
        if(isFeedbackInbox(this.ctx,this.env))return await feedbackInbox(this.ctx.storage);
        const state=await this.ctx.storage.get("channel");
        if(!await this.active(state?.kind==="show"?"show":"lab"))return;
        if(state?.kind==="show")return await rotateShow(this.ctx.storage,Date.now(),state);
        await this.update(Date.now());
      } catch(error) {
        // A persistent service fault must not exhaust Cloudflare's finite retry
        // count and leave the channel permanently asleep.
        const alarm=await this.ctx.storage.getAlarm();
        if(alarm==null || alarm<=Date.now())
          await this.ctx.storage.setAlarm(Date.now()+Math.min(300000,15000*2**(info.retryCount??0)));
        throw error;
      }
    });
  }

  async fetch(request) {
    if(isFeedbackInbox(this.ctx,this.env))return this.exclusive(()=>feedbackInbox(this.ctx.storage,request));
    // Notes read completed cards and own separate cache keys. Optional remote
    // inference must not own the serialization queue for bookings or telemetry.
    const path=new URL(request.url).pathname;
    if(request.method==="GET" && ["/persona","/recap"].includes(path))return this.respond(request);
    return this.exclusive(()=>this.respond(request));
  }

  async respond(request) {
    const path=new URL(request.url).pathname;
    if(!await this.active(path==="/air" || path==="/policy"?"show":"lab"))
      return Response.json({error:"Rules epoch retired",rules:currentRules},{status:410,
        headers:{"Cache-Control":"no-store"}});
    if(path==="/air" && request.method==="GET")return air(this.ctx.storage);
    if(path==="/persona" && request.method==="GET") {
      const fighter=new URL(request.url).searchParams.get("fighter");
      const forged=await forgePersona(this.env,this.ctx.storage,fighter);
      if(!forged)return Response.json({error:"Unknown fighter"},{status:404});
      return Response.json(forged,{headers:{"Cache-Control":"no-store"}});
    }
    if(path==="/recap" && request.method==="GET") {
      const cards=await this.ctx.storage.get("cards")??[];
      const featured=cards.find(c=>c.pick);
      const forged=featured?.pick?.telemetry
        ? await forgeRecap(this.env,this.ctx.storage,featured.pick.telemetry,featured.at)
        : null;
      if(!forged)return Response.json({error:"No featured bout yet"},{status:404});
      return Response.json(forged,{headers:{"Cache-Control":"no-store"}});
    }
    if(path==="/telemetry") {
      const storage=this.ctx.storage;
      if(request.method==="POST") {
        const body=await smallJSON(request,telemetryMaxBytes);
        if(body.error)return body.error;
        const record=normalizeTelemetryRecord(body.value);
        if(!record)return Response.json({error:"Invalid telemetry record"},{status:400,
          headers:{"Cache-Control":"no-store"}});
        const agg=await storage.get(submitted.aggregate)??createTelemetryAggregate();
        absorbRecord(agg,record);
        await storage.put({[submitted.aggregate]:agg,[submitted.report]:analyzeAggregate(agg)});
        return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
      }
      if(request.method==="GET") {
        return Response.json({
          source:"scheduled-evaluations",
          report:await storage.get(evaluated.report)??null,
          proposal:await storage.get(evaluated.proposal)??null,
          submitted:{source:"unverified-client",report:await storage.get(submitted.report)??null},
        },{headers:{"Cache-Control":"no-store"}});
      }
      return new Response("Method not allowed",{status:405});
    }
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
    // Cron is the primary schedule; reads also repair a lost wake-up for a
    // stale report without running a simulation on a visitor request.
    if(latest && await storage.getAlarm()===null)
      await storage.setAlarm(Math.max(Date.now()+1000,latest.at+rotation));
    const health=labHealth(latest,await storage.get("health"),Date.now(),await storage.getAlarm());
    const featured=cards.find(c=>c.pick);
    return Response.json({
      rules:currentRules,health,latest,match:featured?.pick??null,selectedAt:featured?.at??null,
      telemetrySource:"scheduled-evaluations",
      telemetry:await storage.get(evaluated.report)??null,
      telemetryProposal:await storage.get(evaluated.proposal)??null,
      nextAt:latest?latest.at+rotation:null,
      history:cards.slice(1).map(({trial,at,count,distinct,share,quiet,families,changes,parries,counters,withHighKick,throwKinds,firstSeconds,openings,carryKinds,carryReversals,matHits,flagged,pick})=>({
        decision:trial?.decision,selected:trial?.selected,at,count,distinct,share,quiet,families,changes,parries,counters,withHighKick,throwKinds,firstSeconds,openings,carryKinds,carryReversals,matHits,flagged:flagged.length,seed:pick?.seed??null
      }))
    },{headers:{"Cache-Control":"no-store"}});
  }
}
