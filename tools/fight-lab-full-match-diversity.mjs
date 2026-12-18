// tools/fight-lab-full-match-diversity.mjs
// Read-only measurement. Do not select or publish an experimental policy.
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";
const round=x=>Math.round(x*10000)/10000;
const mean=(rows,key)=>round(rows.reduce((n,r)=>n+r[key],0)/rows.length);
export function summarizeFullMatches(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length%2)throw Error("Paired full-match receipts required");
  const paired=[];
  for(let i=0;i<rows.length;i+=2){
    const a=rows[i],b=rows[i+1];
    for(const r of [a,b]){
      if(!Array.isArray(r.ids)||r.ids.length!==2||r.ids[0]===r.ids[1]||
         !Array.isArray(r.hits)||r.hits.length!==2||!r.hits.every(n=>Number.isSafeInteger(n)&&n>=0)||
         !["distinct","families","share","quiet","changes","seconds"].every(k=>Number.isFinite(r[k])&&r[k]>=0)||
         !Array.isArray(r.issues)||!Array.isArray(r.opening))throw Error("Invalid full-match receipt");
    }
    if(a.ids[0]!==b.ids[1]||a.ids[1]!==b.ids[0]||a.seed!==b.seed||a.venue!==b.venue||
       a.rules!==b.rules||a.format!==b.format||a.difficulty!==b.difficulty||a.strategy!==b.strategy)
      throw Error("Reciprocal fixture mismatch");
    const total=a.hits[0]+a.hits[1]+b.hits[0]+b.hits[1];
    paired.push({ids:a.ids,seed:a.seed,venue:a.venue,
      fighter0HitShare:total?round((a.hits[0]+b.hits[1])/total):null,
      seat0HitShare:total?round((a.hits[0]+b.hits[0])/total):null,
      sharedWinner:a.winner!=null&&a.winner===b.winner,
      repeatOpening:a.opening.length>0&&a.opening.join("/")===b.opening.join("/")});
  }
  return {bouts:rows.length,pairs:paired.length,meanDistinct:mean(rows,"distinct"),meanFamilies:mean(rows,"families"),
    meanRepeat:mean(rows,"share"),worstLull:Math.max(...rows.map(r=>r.quiet)),meanControlChanges:mean(rows,"changes"),
    meanSeconds:mean(rows,"seconds"),flagged:rows.filter(r=>r.issues.length).length,
    finishCounts:rows.reduce((counts,r)=>{const k=String(r.finish??"unknown");counts[k]=(counts[k]??0)+1;return counts;},Object.create(null)),paired};
}
export function fullMatchFixtures(ids,seed,count){
  if(!Array.isArray(ids)||ids.length<2||new Set(ids).size!==ids.length||!Number.isSafeInteger(seed)||
     seed<0||seed>0xffffffff||!Number.isSafeInteger(count)||count<1||count>1000)throw Error("Invalid full-match fixtures");
  const venues=["dome","turkey_dome","yard","backstage","underground"];
  return Array.from({length:count},(_,i)=>{
    const a=i%ids.length,b=(a+1+Math.floor(i/ids.length)%(ids.length-1))%ids.length;
    const venue=venues[i%venues.length];
    const f={ids:[ids[a],ids[b]],seed:(seed+i)>>>0,venue,format:["yard","backstage"].includes(venue)?"brawl":"standard",difficulty:"normal"};
    return [f,{...f,ids:f.ids.toReversed()}];
  }).flat();
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const {values}=parseArgs({options:{pairs:{type:"string",default:"24"},seed:{type:"string",default:"730001"}},allowPositionals:false});
 const [{roster},{measureBout},{currentRules}]=await Promise.all([import("../src/league.js"),import("../src/card-lab.js"),import("../src/simulation.js")]);
 const fixtures=fullMatchFixtures(roster.map(r=>r.id),Number(values.seed),Number(values.pairs));
 const rows=fixtures.map(f=>measureBout({...f,rules:currentRules,strategy:"classic"}));
 console.log(JSON.stringify({schema:1,scope:"offline-only",rules:currentRules,canPublish:false,...summarizeFullMatches(rows),rows},null,2));
}
