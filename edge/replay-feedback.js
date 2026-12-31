// edge/replay-feedback.js
import {admission,requestSource} from "./admission.js";
import {smallJSON} from "./request.js";
import {maxBody,validReport,lifetime} from "../src/replay-report.js";

const reply=(body,status=200)=>Response.json(body,{status,headers:{
  "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"
}});
const objectId=env=>env.LAB.idFromName("private-replay-feedback-v1");
export const isFeedbackInbox=(ctx,env)=>!!ctx.id&&!!env?.LAB&&String(ctx.id)===String(objectId(env));
const digest=async value=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("");

export async function feedbackRoute(request,env){
  const key=env.FEEDBACK_REVIEW_KEY;
  if(typeof key!=="string"||key.length<32)return reply({error:"Review inbox disabled"},503);
  if(request.method==="GET"){
    const actual=await digest(request.headers.get("authorization")??"");
    const expected=await digest("Bearer "+key);
    if(actual.reduce((diff,n,i)=>diff|(n^expected[i]),0))return reply({error:"Private review"},403);
    const id=new URL(request.url).searchParams.get("id");
    if(id!==null&&!/^[a-f0-9]{64}$/.test(id))return reply({error:"Invalid receipt"},400);
    return env.LAB.get(objectId(env)).fetch("https://feedback/inbox"+(id?"?id="+id:""));
  }
  if(request.method!=="POST")return reply({error:"Unsupported method"},405);
  if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Use game origin"},403);
  const allowed=await admission(env,{action:"consume",kind:"feedback",source:await requestSource(request)});
  if(!allowed.ok)return allowed;
  const body=await smallJSON(request,maxBody);
  if(body.error)return body.error;
  if(!validReport(body.value))return reply({error:"Invalid or expired report"},400);
  return env.LAB.get(objectId(env)).fetch("https://feedback/inbox",{method:"POST",
    headers:{"Content-Type":"application/json"},body:JSON.stringify(body.value)});
}

// Dedicated object, serialized by FightLab.exclusive. Keep image data out of
// lists, scheduled evaluations, telemetry, logs and learning. One bounded row
// per submission, including retransmissions of an identical payload.
export async function feedbackInbox(storage,request){
  const sql=storage.sql,now=Date.now();
  sql.exec("CREATE TABLE IF NOT EXISTS replay_reports (id TEXT PRIMARY KEY, expires INTEGER, summary TEXT, report TEXT)");
  sql.exec("DELETE FROM replay_reports WHERE expires<=?",now);
  const next=()=>sql.exec("SELECT min(expires) AS deadline FROM replay_reports").toArray()[0].deadline;
  if(!request){
    const deadline=next();
    if(deadline!==null)await storage.setAlarm(deadline);
    return;
  }
  const url=new URL(request.url);
  if(url.pathname!=="/inbox")return reply({error:"Unknown path"},404);
  if(request.method==="GET"){
    const id=url.searchParams.get("id");
    if(!id)return reply(sql.exec("SELECT id,summary FROM replay_reports ORDER BY expires").toArray()
      .map(row=>({id:row.id,...JSON.parse(row.summary)})));
    const row=sql.exec("SELECT report FROM replay_reports WHERE id=? AND expires>?",id,Date.now()).toArray()[0];
    return row?reply(JSON.parse(row.report)):reply({error:"Missing or expired"},404);
  }
  const body=await smallJSON(request,maxBody);
  if(body.error)return body.error;
  const data=body.value;
  if(!validReport(data))return reply({error:"Invalid report"},400);
  const report=JSON.stringify(data),id=hex(await digest(report));
  const expires=Math.min(data.expires,now+lifetime);
  const {build,tick,angle,source,tags,rating,event}=data;
  if(!sql.exec("SELECT id FROM replay_reports WHERE id=?",id).toArray().length){
    if(sql.exec("SELECT count(*) AS n FROM replay_reports").toArray()[0].n>=40)
      return reply({error:"Inbox full"},429);
    await storage.setAlarm(Math.min(next()??expires,expires));
    if(expires<=Date.now())return reply({error:"Report expired"},410);
    sql.exec("INSERT INTO replay_reports VALUES(?,?,?,?)",id,expires,
      JSON.stringify({expires,build,tick,angle,source,tags,rating,event}),report);
  }
  return reply({id,expires},201);
}
