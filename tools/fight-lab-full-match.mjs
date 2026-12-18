// tools/fight-lab-full-match.mjs
// Offline qualification. No live policy selection or authority changes.
import {parseArgs} from "node:util";
import {createHash} from "node:crypto";
import {auditBout} from "./match-audit-metrics.mjs";
import {roster} from "../src/league.js";
import {createMatch,step,HZ} from "../src/simulation.js";
import {currentRules} from "../src/league.js";

const {values}=parseArgs({options:{pairs:{type:"string",default:"8"},seconds:{type:"string",default:"180"},seed:{type:"string",default:"418001"},"verify-determinism":{type:"boolean"}},allowPositionals:false});
const pairs=Number(values.pairs),seconds=Number(values.seconds),seed=Number(values.seed);
if(!Number.isSafeInteger(pairs)||pairs<1||pairs>100||!Number.isSafeInteger(seconds)||seconds<15||seconds>600||!Number.isSafeInteger(seed)||seed<1||seed>0xffffffff-pairs)throw Error("Invalid bounded cohort");
const venues=["dome","yard","backstage","underground","turkey_dome"];
function run(){
  const rows=[];
  for(let i=0;i<pairs;i++){
    const a=roster[i%roster.length].id,b=roster[(i+7)%roster.length].id,venue=venues[i%venues.length];
    const fixture={rules:currentRules,venue,seed:seed+i,strategy:"classic",difficulty:"normal",format:venue==="backstage"?"brawl":"standard"};
    for(let seat=0;seat<2;seat++){
      const ids=seat?[b,a]:[a,b],m=createMatch({...fixture,ids});
      if(m.version!==currentRules||m.options.ids.join("/")!==ids.join("/")||m.options.seed!==fixture.seed||m.options.venue!==venue||m.options.format!==fixture.format||(m.options.strategy??"classic")!=="classic")throw Error("Normalized fixture: "+JSON.stringify({...fixture,ids}));
      const events=[];let serial=m.serial??0;
      while(!m.result&&m.tick<seconds*HZ){
        const t=m.tick;step(m);
        if(m.tick<=t&&!m.result)throw Error("Match stalled");
        for(const e of m.events)if(e.n>serial)events.push(e);
        serial=m.serial;
      }
      const metrics=auditBout(events,m.tick,HZ);
      const digest=createHash("sha256").update(JSON.stringify({events,result:m.result??null,tick:m.tick})).digest("hex");
      rows.push({pair:i,seat,ids,seed:fixture.seed,venue,format:fixture.format,ticks:m.tick,
        result:m.result??null,metrics,digest});
    }
  }
  const finished=rows.filter(r=>r.result);
  const seats=[0,1].map(seat=>{
    const metrics=rows.map(r=>r.metrics[seat]);
    return {wins:finished.filter(r=>r.result.winner===seat).length,
      landed:metrics.reduce((a,m)=>a+m.landed,0),attempts:metrics.reduce((a,m)=>a+m.attempts,0),
      meanDistinct:metrics.reduce((a,m)=>a+m.distinct,0)/rows.length,
      meanEntropy:metrics.reduce((a,m)=>a+m.entropy,0)/rows.length,
      repeatRate:metrics.reduce((a,m)=>a+m.transitions,0)?metrics.reduce((a,m)=>a+m.repeat,0)/metrics.reduce((a,m)=>a+m.transitions,0):null,
      maxLullSeconds:Math.max(...metrics.map(m=>m.maxLullSeconds))};
  });
  return {schema:1,rules:currentRules,pairs,seconds,seed,bouts:rows.length,finished:finished.length,
    timedOut:rows.length-finished.length,draws:finished.filter(r=>r.result.winner==null).length,
    finishMethods:finished.reduce((a,r)=>{const key=String(r.result.method);a[key]=(a[key]??0)+1;return a},{}),
    seats,seatWinGap:finished.length?Math.abs(seats[0].wins-seats[1].wins)/finished.length:null,rows};
}
const report=run();
if(values["verify-determinism"]&&JSON.stringify(run())!==JSON.stringify(report))throw Error("Full-match audit not deterministic");
console.log(JSON.stringify(report,null,2));
