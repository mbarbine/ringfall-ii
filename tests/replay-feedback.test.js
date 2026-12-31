// tests/replay-feedback.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {capturePlan,describeReplay,validReport,lifetime,maxBody} from "../src/replay-report.js";
import {feedbackRoute,feedbackInbox} from "../edge/replay-feedback.js";
import {AdmissionLedger} from "../edge/admission.js";
import {makeReel} from "../src/film-room.js";

const image="data:image/jpeg;base64,/9j/"+("A".repeat(200))+"/9k=";
const shot={tick:256,angle:2,impact:297,start:220,end:353};
function example(){
  const meta=describeReplay({shot,clip:{event:{type:"break",label:"Bin crumples",outcome:"hit"}},
    frame:{events:[],players:[{id:"chad",design:{name:"private"}}],options:{mode:"singles",venue:"dome",seed:11},version:39},
    build:"a".repeat(40),online:false,blood:true,reduced:false,quality:"high"},"human");
  return {...meta,views:capturePlan(shot,true).map(v=>({...v,width:512,height:900,image,landmarks:[],camera:Array(8).fill(1)})),
    rating:2.5,note:"",tags:["overlap","fake"]};
}
function database(){
  const db=new DatabaseSync(":memory:");
  return {sql:{exec:(q,...args)=>{const rows=db.prepare(q).all(...args);return {toArray:()=>rows};}},
    transactionSync:fn=>fn(),async setAlarm(n){this.alarm=n;}};
}
function environment(){
  const store=database(),ledger=new AdmissionLedger(database());
  const env={FEEDBACK_REVIEW_KEY:"r".repeat(40),
    LAB:{idFromName:n=>n,get:()=>({fetch:(u,opt)=>feedbackInbox(store,new Request(u,opt))})},
    LADDER:{idFromName:n=>n,get:()=>({fetch:(u,opt)=>ledger.apply(JSON.parse(opt.body))})}};
  return {env,store};
}
const url="https://example.invalid/api/replay-feedback";
const post=(value,origin="https://example.invalid")=>new Request(url,{method:"POST",
  headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(value)});
const read=(env,id="")=>feedbackRoute(new Request(url+(id?"?id="+id:""),
  {headers:{Authorization:"Bearer "+env.FEEDBACK_REVIEW_KEY}}),env);

test("two views of F256 stay together and do not inherit a later hit",()=>{
  const r=example();
  assert.ok(validReport(r));assert.equal(r.outcome,"unknown");assert.equal(r.highlightOutcome,"hit");
  assert.deepEqual(r.views.map(v=>[v.tick,v.angle]),[[256,"Reverse"],[256,"Auto"],[256,"Side"],
    [256,"High"],[256,"Tight"],[255,"Reverse"],[257,"Reverse"]]);
  assert.equal(capturePlan({...shot,end:256},true).length,6);
  assert.doesNotMatch(JSON.stringify(r),/seed|design|private/);
});
test("real punch replay preserves contact, seat, move and original deadline",()=>{
  const {film}=makeReel("punch"),event=film.best.event,frame=film.at(event.t);
  const deadline=Date.now()+2000;
  const meta=describeReplay({shot:{...shot,tick:event.t,impact:event.t},frame,clip:film.best,deadline},"agent");
  assert.equal(meta.outcome,"hit");assert.equal(meta.contacts.at(-1).attacker,0);
  assert.equal(meta.move,event.move);assert.equal(meta.expires,deadline);
});
test("reject invalid fields, missing evidence, nested extras, duplicate frames and expired reports",()=>{
  for(const mutate of [r=>r.commands=[],r=>r.views=[],r=>r.views[1]=r.views[0],
    r=>r.views[0].extra=1,r=>r.views[0].tick++,r=>r.views[0].landmarks=[[0]],r=>r.views[0].image="data:text/html,hi",
    r=>r.views[0].image=image+"a".repeat(132000),r=>r.rating=11,r=>r.tags=["fake","retest"],
    r=>r.tags=["constructor"],r=>r.note="a".repeat(241),r=>r.expires=Date.now(),
    r=>r.expires=r.created+lifetime+1]){
    const r=example();mutate(r);assert.equal(validReport(r),false);
  }
});
test("only explicit same-origin submissions reach an enabled inbox. Reads require reviewer access",async()=>{
  const {env}=environment(),r=example();
  assert.equal((await feedbackRoute(post(r),{})).status,503);
  assert.equal((await feedbackRoute(post(r,"https://other.invalid"),env)).status,403);
  assert.equal((await feedbackRoute(new Request(url),env)).status,403);
  assert.equal((await feedbackRoute(post({...r,views:[]}),env)).status,400);
  assert.equal((await feedbackRoute(post({data:"x".repeat(maxBody)}),env)).status,413);
  assert.deepEqual(await (await read(env)).json(),[]);
});
test("identical retries share one receipt. Summary excludes images and notes. Alarm purges evidence",async()=>{
  const {env,store}=environment(),r=example();
  const res=await feedbackRoute(post(r),env);
  assert.equal(res.status,201);
  const receipt=await res.json();
  assert.equal(store.alarm,r.expires);
  assert.deepEqual(await (await feedbackRoute(post(r),env)).json(),receipt);
  const list=await (await read(env)).json();
  assert.equal(list.length,1);assert.ok(!("views" in list[0]||"note" in list[0]));
  assert.deepEqual(await (await read(env,receipt.id)).json(),r);
  store.sql.exec("UPDATE replay_reports SET expires=0");
  await feedbackInbox(store);
  assert.equal((await read(env,receipt.id)).status,404);
});
test("the dedicated feedback budget limits retries even when the body is unchanged",async()=>{
  const {env}=environment(),r=example();
  for(let i=0;i<12;i++)assert.equal((await feedbackRoute(post(r),env)).status,201);
  assert.equal((await feedbackRoute(post(r),env)).status,429);
});
test("an accepted report notifies the configured review address. Images stay in the inbox",async()=>{
  const {env}=environment(),r=example(),sent=[];
  env.FEEDBACK_EMAIL="fear@muse.ai";
  env.FEEDBACK_MAIL={send:async message=>{sent.push(message);}};
  const res=await feedbackRoute(post(r),env);
  assert.equal(res.status,201);
  const receipt=await res.json();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,"fear@muse.ai");
  assert.match(sent[0].subject,/Bin crumples · F 256/);
  assert.match(sent[0].text,new RegExp("Receipt: "+receipt.id));
  assert.match(sent[0].text,/Body overlap, Impact looked fake/);
  assert.ok(!sent[0].text.includes("data:image"));
});
test("a failing or unconfigured delivery never changes the intake answer",async()=>{
  const {env}=environment(),r=example();
  let calls=0;
  env.FEEDBACK_MAIL={send:async()=>{calls++;}};
  assert.equal((await feedbackRoute(post(r),env)).status,201);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,0);
  env.FEEDBACK_EMAIL="fear@muse.ai";
  env.FEEDBACK_MAIL={send:async()=>{throw Error("mail down");}};
  assert.equal((await feedbackRoute(post({...r,note:"second"}),env)).status,201);
});

import {backlog,compare,triage} from "../tools/replay-review.mjs";
test("the flagged review queue contains grapples and mat actions without overwriting per-move verdicts",()=>{
  const rows=backlog();
  assert.equal(rows.length,new Set(rows.map(r=>r.id)).size);
  assert.ok(rows.find(r=>r.id==="elbow_drop"&&r.priority==="P0"));
  assert.equal(rows.filter(r=>r.category==="grapple").length,109);
  assert.equal(rows.filter(r=>r.category==="clinch").length,13);
  assert.ok(rows.every(r=>r.verification==="Needs reproduction"));
});
test("triage keeps source separate, cannot attribute an unrelated highlight to the current frame",()=>{
  const r=example();r.move="elbow_drop";
  const [row]=triage([r,{...r,source:"agent"}]);
  assert.equal(row.move,"unknown");assert.equal(row.counts.fake,2);
  assert.equal(row.human,1);assert.equal(row.agent,1);assert.equal(row.trainingEligible,false);
  assert.ok(!("views" in row)&&!("note" in row));
});
test("different builds and corresponding views are necessary but never sufficient to clear a case",()=>{
  const first=example(),last={...example(),created:first.created+1,build:"b".repeat(40),tags:["retest"]};
  assert.equal(compare(first,last).status,"Needs visual sign-off");
  assert.equal(compare(first,{...last,tags:["miss"]}).status,"Still reported");
  for(const diff of [{build:first.build},{venue:"backyard"},{views:last.views.slice(0,2)},{actors:["dale"]}])
    assert.equal(compare(first,{...last,...diff}).status,"Unmatched");
});

test("Worker routes reports only to the private FightLab object and its alarm expires them",async()=>{
  const {default:worker,FightLab}=await import("../edge/worker.js");
  const {env,store}=environment();
  const expected="private-replay-feedback-v1",lab=new FightLab({id:expected,storage:store},env);
  env.LAB.get=id=>{
    assert.equal(id,expected);
    return {fetch:(url,options)=>lab.fetch(new Request(url,options))};
  };
  const report=example(),send=()=>worker.fetch(post(report),env);
  const [one,two]=await Promise.all([send(),send()]);
  assert.equal(one.status,201);assert.deepEqual(await one.json(),await two.json());
  const index=await worker.fetch(new Request(url,{headers:{Authorization:"Bearer "+env.FEEDBACK_REVIEW_KEY}}),env);
  assert.equal((await index.json()).length,1);
  store.sql.exec("UPDATE replay_reports SET expires=0");
  await lab.alarm();
  assert.deepEqual(await (await read(env)).json(),[]);
});

test("landmark outliers signal a framing review only and are excluded from room submissions",()=>{
  const r=example(),points=Array(36).fill(0);
  points[4]=1.02;r.views[0].landmarks=[points];
  const [row]=triage([r]);
  assert.equal(row.croppedViews,1);assert.equal(row.trainingEligible,false);
  assert.equal(validReport({...r,online:true}),false);
});

test("schema 2 carries the last recorded event as prior context, never as the frame's own",()=>{
  const meta=describeReplay({shot:{tick:300,angle:2,impact:297,start:220,end:353},clip:{},
    frame:{events:[{t:250,type:"throw",move:"slam",outcome:"down"},{t:299,type:"strike",move:"punch",outcome:"hit"}],
      players:[{id:"chad"},{id:"dale"}],options:{mode:"singles",venue:"dome",seed:11},version:39},
    build:"a".repeat(40),online:false,blood:true,reduced:false,quality:"high"},"human");
  assert.equal(meta.schema,2);
  assert.equal(meta.event,"unknown");assert.equal(meta.outcome,"unknown");
  assert.deepEqual(meta.lastEvent,{tick:299,type:"strike",move:"punch",outcome:"hit"});
  const report={...meta,views:capturePlan({tick:300,angle:2,start:220,end:353},true).map(v=>
    ({...v,width:512,height:900,image,landmarks:[],camera:Array(8).fill(1)})),
    rating:null,note:"Legs",tags:["physics"]};
  assert.equal(validReport(report),true);
  assert.equal(validReport({...report,lastEvent:{...meta.lastEvent,tick:301}}),false);
  assert.equal(validReport({...report,lastEvent:null}),true);
  const {lastEvent,...rest}=report;
  assert.equal(validReport({...rest,schema:1}),true);
});
