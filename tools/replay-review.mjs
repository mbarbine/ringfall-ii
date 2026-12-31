// tools/replay-review.mjs
import {readFileSync,statSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {fighters,moves} from "../src/league.js";
import {actions} from "../src/mat-exchange.js";
import {validReport,maxBody,angles} from "../src/replay-report.js";

// Overlay the playtest report on the registries. Never rewrite engine move
// outcomes, captured measurements or machine passes as a subjective verdict.
export function backlog(){
  const rows=new Map();
  for(const [id,m] of Object.entries(moves)){
    if(!["prop","utility"].includes(m.category))rows.set(id,[m.displayName,m.category]);
  }
  for(const [id,m] of Object.entries(actions))if(!moves[id])rows.set(id,[m.name,"mat"]);
  return Array.from(rows,([id,[name,category]])=>({
    id,name,category,priority:id==="elbow_drop"||["grapple","clinch"].includes(category)?"P0":"P1",
    reported:"Faked / missed",scope:"Group playtest",verification:"Needs reproduction"
  })).sort((a,b)=>a.priority.localeCompare(b.priority)||a.id.localeCompare(b.id,"en"));
}

export function compare(before,after){
  if(!validReport(before)||!validReport(after))throw Error("Invalid or expired report");
  const mismatches=["rules","venue","mode","scene","online","actors","quality","reduced","blood",
    "highlight","event","move","tick","impact","angle"].filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]));
  if([before.build,after.build].includes("unknown")||before.build===after.build)mismatches.push("build");
  if(before.tags.includes("retest")||after.created<=before.created)mismatches.push("sequence");
  for(const v of before.views){
    if(!after.views.some(w=>v.tick===w.tick&&v.angle===w.angle&&v.width===w.width&&v.height===w.height))
      mismatches.push(v.angle+" "+v.tick);
  }
  if(!angles.every(angle=>after.views.some(v=>v.tick===after.tick&&v.angle===angle)))mismatches.push("angle coverage");
  return {status:mismatches.length?"Unmatched":after.tags.includes("retest")?"Needs visual sign-off":"Still reported",
    mismatches,builds:[before.build,after.build],tags:[before.tags,after.tags],
    outcomes:[before.outcome,after.outcome],ratings:[before.rating,after.rating],trainingEligible:false};
}

// Screen-space framing candidate only. A cropped tight shot can be intentional.
export function outsideFrame(view){
  const names=["head","pelvis","leftFoot","rightFoot","leftHand","rightHand"];
  return view.landmarks.flatMap((row,slot)=>names.flatMap((joint,i)=>
    row.slice(6*i+3,6*i+6).some(v=>Math.abs(v)>1)?[{slot,joint}]:[]));
}

export function triage(rows){
  const groups=new Map();
  for(const r of rows){
    if(!validReport(r))throw Error("Invalid or expired report");
    const move=r.contacts.findLast(c=>c.tick===r.tick)?.move??(r.impact===r.tick?r.move:"unknown");
    const key=JSON.stringify([r.build,move,r.event,r.venue,r.actors,r.tick,r.angle]);
    if(!groups.has(key))groups.set(key,{build:r.build,move,event:r.event,tick:r.tick,angle:r.angle,
      venue:r.venue,actors:r.actors,counts:{},outcomes:Object.create(null),croppedViews:0,human:0,agent:0,trainingEligible:false});
    const g=groups.get(key);
    g[r.source]++;
    g.croppedViews+=r.views.filter(v=>outsideFrame(v).length).length;
    for(const tag of r.tags)g.counts[tag]=(g.counts[tag]??0)+1;
    g.outcomes[r.outcome]=(Object.hasOwn(g.outcomes,r.outcome)?g.outcomes[r.outcome]:0)+1;
  }
  return Array.from(groups.values()).sort((a,b)=>(b.human+b.agent)-(a.human+a.agent));
}
// A capture supplies the roster pair and viewing preference, never geometry,
// model paths or match inputs. Keep synthetic fixtures separate from evidence.
export async function probe(report){
  const [source]=triage([report]);
  if(source.actors.length!==2 || !source.actors.every(id=>Object.hasOwn(fighters,id)))
    throw Error("The clearance check requires two catalog fighters");
  const {measurePair}=await import("./impact-clearance.mjs");
  const fixtures=[];
  for(const slot of [0,1])fixtures.push(await measurePair(source.actors,{slot,reduced:report.reduced}));
  return {source,scope:"Controlled elbow drop and front grapple, both seats",
    reproducedOriginal:false,trainingEligible:false,fixtures};
}

function load(path){
  if(statSync(path).size>maxBody)throw Error("Oversized report");
  return JSON.parse(readFileSync(path,"utf8"));
}
async function inbox(id){
  const key=process.env.FEEDBACK_REVIEW_KEY;
  if(!key||key.length<32||id&&!/^[a-f0-9]{64}$/.test(id))throw Error("Reviewer credential or receipt missing");
  const url=new URL("https://frwf2.ja1.io/api/replay-feedback");
  if(id)url.searchParams.set("id",id);
  const res=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000),
    headers:{authorization:"Bearer "+key}});
  if(!res.ok)throw Error("Inbox unavailable ("+res.status+")");
  const value=await res.json();
  if(id&&!validReport(value))throw Error("Expired or invalid submission");
  if(!id&&!Array.isArray(value))throw Error("Invalid inbox index");
  return value;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [command,...args]=process.argv.slice(2);
  if(command==="backlog"){
    const rows=backlog();
    console.log(Object.keys(rows[0]).join(","));
    for(const row of rows)console.log(Object.values(row).map(s=>'"'+s.replaceAll('"','""')+'"').join(","));
  }else if(command==="compare"&&args.length===2)console.log(JSON.stringify(compare(...args.map(load)),null,2));
  else if(command==="triage"&&args.length)console.log(JSON.stringify(triage([...new Set(args)].map(load)),null,2));
  else if(command==="probe"&&args.length===1)console.log(JSON.stringify(await probe(load(args[0])),null,2));
  else if(command==="inbox"&&args.length<=1)console.log(JSON.stringify(await inbox(args[0])));
  else throw Error("Use backlog, triage <reports…>, probe <report>, compare <before> <after> or inbox [receipt]");
}
