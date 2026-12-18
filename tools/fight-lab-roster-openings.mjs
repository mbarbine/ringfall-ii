// Offline only: observe the standard simulation without changing its policy.
import {parseArgs} from "node:util";
import {pathToFileURL} from "node:url";
const openingTypes=["punch","kick","throw","signature","dive-hit","press","whip","counter",
  "grip","reversal","switch"];
export const openingFixtures=Object.freeze([
  Object.freeze({venue:"dome",seed:314161,opponent:"dale",arc:"ring"}),
  Object.freeze({venue:"dome",seed:314162,opponent:"nova",arc:"ring"}),
  Object.freeze({venue:"underground",seed:314163,opponent:"dale",arc:"ring"}),
  Object.freeze({venue:"underground",seed:314164,opponent:"nova",arc:"ring"}),
  Object.freeze({venue:"backstage",seed:314165,opponent:"dale",arc:"brawl"}),
  Object.freeze({venue:"backstage",seed:314166,opponent:"nova",arc:"brawl"}),
]);
const round=n=>Math.round(n*10000)/10000;
const histogram=()=>Object.fromEntries(openingTypes.map(k=>[k,0]));
const total=counts=>Object.values(counts).reduce((a,b)=>a+b,0);
function distance(a,b) {
  const na=total(a),nb=total(b);
  if(!na||!nb)return null;
  return round(openingTypes.reduce((d,k)=>d+Math.abs(a[k]/na-b[k]/nb),0)/2);
}
const sum=(a,b)=>Object.fromEntries(openingTypes.map(k=>[k,a[k]+b[k]]));
export function observeOpening({createMatch,step,HZ},options,seat,windowSeconds=12) {
  const m=createMatch(options), counts=histogram(), acted=[];
  if(m.options.ids.join("/")!==options.ids.join("/")||
     (m.options.strategy??"classic")!=="classic"||m.options.seed!==options.seed||
     m.options.venue!==options.venue||m.options.format!==options.format||
     m.version!==options.rules) throw Error("Opening fixture silently normalized: "+JSON.stringify(options));
  let firstContact=null, firstAction=null;
  while(!m.result && m.tick<windowSeconds*HZ) {
    const previous=m.serial, tick=m.tick;
    step(m);
    if(m.tick<=tick&&!m.result)throw Error("Opening simulation did not advance");
    for(const event of m.events) {
      // Outcome events carry attacker; plain authority beats (e.g. grip) use slot.
      if(event.n<=previous||(event.attacker??event.slot)!==seat)continue;
      if(Object.hasOwn(counts,event.type)) {
        if(firstAction===null)firstAction=event.type;
        counts[event.type]++;
      }
      if(event.outcome==="hit" && event.move) {
        if(firstContact===null)firstContact=round(m.tick/HZ);
        if(acted.length<4)acted.push(event.move);
      }
    }
  }
  return {counts,firstAction,firstContact,opening:acted};
}

export function auditOpenings(roster,measure,rules,fixtures=openingFixtures) {
  if(!Array.isArray(roster)||!roster.length||new Set(roster.map(x=>x.id)).size!==roster.length||
     typeof measure!=="function"||!Number.isSafeInteger(rules)||rules<1||
     !Array.isArray(fixtures)||!fixtures.length||fixtures.length>20||
     new Set(fixtures.map(x=>x.seed)).size!==fixtures.length||
     fixtures.some(f=>!roster.some(x=>x.id===f.opponent)))throw Error("Invalid roster opening matrix");
  const windowSeconds=12;
  const profiles=roster.map(({id,name,stats,archetype,tendency})=>{
    const rows=[];
    for(const f of fixtures) {
      // Exclude same-fighter mirrors from this cross-roster profiling sample;
      // skip both orientations so the remaining exposure stays paired.
      if(f.opponent===id)continue;
      for(const seat of [0,1]) {
        const options={ids:seat?[f.opponent,id]:[id,f.opponent],rules,seed:f.seed,
          venue:f.venue,format:f.arc==="brawl"?"brawl":"standard",strategy:"classic",difficulty:"normal"};
        const receipt=measure(options,seat,windowSeconds);
        if(!receipt?.counts||openingTypes.some(k=>!Number.isSafeInteger(receipt.counts[k])||receipt.counts[k]<0)||
           !Array.isArray(receipt.opening)||receipt.opening.length>4||
           !(receipt.firstContact===null||Number.isFinite(receipt.firstContact)&&receipt.firstContact>=0&&receipt.firstContact<=windowSeconds)||
           !(receipt.firstAction===null||openingTypes.includes(receipt.firstAction)))
          throw Error("Invalid opening receipt for "+JSON.stringify(options));
        rows.push({seat,opponent:f.opponent,venue:f.venue,seed:f.seed,format:options.format,...receipt});
      }
    }
    const seats=[0,1].map(seat=>{
      const matching=rows.filter(row=>row.seat===seat);
      const counts=matching.reduce((a,row)=>sum(a,row.counts),histogram());
      const touches=matching.filter(row=>row.firstContact!==null);
      return {bouts:matching.length,noAction:matching.filter(r=>r.firstAction===null).length,
        noCleanContact:matching.length-touches.length,
        meanFirstContact:touches.length?round(touches.reduce((n,r)=>n+r.firstContact,0)/touches.length):null,
        counts};
    });
    return {id,name,archetype:archetype??null,tendency:tendency??null,styleStats:stats?{power:stats.power,technique:stats.technique}:null,
      seats,seatDistance:distance(seats[0].counts,seats[1].counts),
      signature:sum(seats[0].counts,seats[1].counts),rows};
  });
  const full=profiles.filter(p=>p.rows.length===2*fixtures.length);
  const comparable=[];
  for(const [i,a] of full.entries())for(const b of full.slice(i+1)) {
    const d=distance(a.signature,b.signature);
    if(d!==null)comparable.push({fighters:[a.id,b.id],distance:d});
  }
  comparable.sort((a,b)=>a.distance-b.distance);
  return {schema:1,rules,windowSeconds,fixtures,bouts:profiles.reduce((n,p)=>n+p.rows.length,0),
    comparableFighters:full.length,comparisonPairs:comparable.length,
    closest:comparable.slice(0,5),farthest:comparable.slice(-5).reverse(),profiles};
}

async function main() {
  const {values}=parseArgs({options:{"verify-determinism":{type:"boolean"}},allowPositionals:false});
  const [league,sim]=await Promise.all([import("../src/league.js"),import("../src/simulation.js")]);
  const run=()=>JSON.stringify(auditOpenings(league.roster,(...args)=>observeOpening(sim,...args),sim.currentRules));
  const first=run();
  if(values["verify-determinism"]&&run()!==first)throw Error("Roster opening report is nondeterministic");
  console.log(JSON.stringify(JSON.parse(first),null,2));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
