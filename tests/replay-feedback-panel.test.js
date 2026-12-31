// tests/replay-feedback-panel.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {makeReel,transport} from "../src/film-room.js";
import {installReplayFeedback} from "../src/replay-feedback.js";
import {arrangeResult} from "../src/result-card.js";
import {validReport} from "../src/replay-report.js";

// Host fixture. The simulation, highlight, transport and controller are real.
// The DOM and encoded pixels are doubles, never visual acceptance evidence.
class Element {
  children=[];dataset={};value="";classList={add:()=>{}};
  append(...items){
    for(const node of items){
      if(typeof node==="object"){
        if(node.parent)node.parent.children=node.parent.children.filter(n=>n!==node);
        node.parent=this;
      }
      this.children.push(node);
    }
  }
  replaceChildren(){this.children=[];}
  addEventListener(){}
  setAttribute(k,v){this[k]=v;}
  getAttribute(k){return this[k];}
  showModal(){this.open=true;}
  close(){this.open=false;}
  checkValidity(){return true;}
  getContext(){return {drawImage(){},getImageData:()=>({data:[88,45,60,255]})};}
  toDataURL(){return "data:image/jpeg;base64,/9j/"+"A".repeat(160)+"/9k=";}
}
function host(t){
  const elements=new Map();
  const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  const globals={document:{getElementById:get,createElement:()=>new Element(),body:{insertAdjacentHTML(){}}},
    window:{},Image:Element,requestAnimationFrame:fn=>queueMicrotask(fn)};
  for(const [k,v] of Object.entries(globals)){
    const old=globalThis[k];globalThis[k]=v;
    t.after(()=>{if(old===undefined)delete globalThis[k];else globalThis[k]=old;});
  }
  return get;
}

test("result actions keep their handlers, return above the score table and reset scroll",t=>{
  const get=host(t),actions=get("actions"),overlay=get("overlay");
  overlay.querySelector=()=>get("article");
  const names=["Change the finish","Rematch","Timeline","Watch replay","Review in Motion Lab","Impact replay","Corner coach","Match desk"];
  for(const name of names)actions.append(Object.assign(new Element(),{textContent:name,onclick:()=>name}));
  arrangeResult(overlay,actions);
  assert.deepEqual(actions.children.slice(0,-1).map(b=>b.onclick()),["Rematch","Review in Motion Lab","Impact replay","Match desk"]);
  assert.deepEqual(actions.children.at(-1).children.slice(1).map(b=>b.onclick()),["Change the finish","Timeline","Watch replay","Corner coach"]);
  assert.equal(get("article").scrollTop,0);
});
test("feedback freezes the displayed tick. Expansion, retry, explicit submit and agent use one controller",async t=>{
  const get=host(t),{film}=makeReel("punch"),clip=film.best;
  const tools=transport(()=>shot,()=>{},()=>{}),shot=tools.start(clip,null),calls=[],sent=[];
  Object.assign(shot,{tick:20.2,rate:.125,loop:true,angle:2});
  const controller=installReplayFeedback({
    agent:true,freeze:tools.freeze,restore:()=>{},
    current:()=>({shot,clip,frame:film.at(shot.tick),quality:"cinema",reduced:false,online:false,blood:true}),
    draw:(tick,angle)=>{
      calls.push([tick,angle]);
      return {canvas:{width:375,height:690},camera:{position:{toArray:()=>[0,0,1]},
        quaternion:{toArray:()=>[0,0,0,1]},fov:50},renderer:{getContext:()=>({isContextLost:()=>false})}};
    }
  });
  try{
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    sent.push(JSON.parse(opts.body));
    return sent.length===1?Response.json({error:"Review inbox disabled"},{status:503}):
      Response.json({id:"a".repeat(64)},{status:201});
  });
  const tap=name=>get("feedback-"+name).onclick();
  await tap("open");
  assert.deepEqual(calls,[[20,2]]);
  await tap("more");
  assert.equal(calls.length,7);
  assert.equal(shot.playing,false);assert.equal(shot.tick,20);
  assert.equal(shot.rate,.125);assert.equal(shot.loop,true);assert.equal(shot.angle,2);
  assert.equal(sent.length,0);
  get("feedback-tags").children[0].onclick();
  get("feedback-other").children[0].onclick();
  await tap("send");
  assert.equal(get("feedback-send").disabled,false);
  assert.ok(validReport(sent[0]));assert.deepEqual(sent[0].tags,["fake","overlap"]);
  await tap("send");assert.deepEqual(sent[0],sent[1]);
  assert.equal(get("feedback-send").disabled,true);
  tap("close");
  assert.equal(get("feedback-views").children.length,0);
  get("film-next").onclick();get("film-angle").onclick();
  const agent=await window.frwfReplayFeedback();
  assert.equal(agent.tick,21);assert.equal(agent.angle,"High");assert.equal(agent.source,"agent");
  assert.equal(agent.views.length,7);assert.equal(sent.length,2);
  }finally{controller.close();}
});
test("typed feedback survives a closed panel and is cleared only by delivery",async t=>{
  const get=host(t),{film}=makeReel("punch"),clip=film.best;
  const tools=transport(()=>shot,()=>{},()=>{}),shot=tools.start(clip,null),sent=[];
  Object.assign(shot,{tick:20.2,rate:.125,loop:true,angle:2});
  const controller=installReplayFeedback({
    freeze:tools.freeze,restore:()=>{},
    current:()=>({shot,clip,frame:film.at(shot.tick),quality:"cinema",reduced:false,online:false,blood:true}),
    draw:()=>({canvas:{width:375,height:690},camera:{position:{toArray:()=>[0,0,1]},
      quaternion:{toArray:()=>[0,0,0,1]},fov:50},renderer:{getContext:()=>({isContextLost:()=>false})}})
  });
  try{
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    sent.push(JSON.parse(opts.body));
    return Response.json({id:"b".repeat(64)},{status:201});
  });
  const tap=name=>get("feedback-"+name).onclick();
  await tap("open");
  get("feedback-note").value="Dales legs bent the wrong direction";
  get("feedback-rating").value="10";
  get("feedback-tags").children[0].onclick();
  get("feedback-other").children[0].onclick();
  tap("close");
  await tap("open");
  await tap("send");
  assert.equal(sent.length,1);
  assert.equal(sent[0].note,"Dales legs bent the wrong direction");
  assert.equal(sent[0].rating,10);
  assert.deepEqual(sent[0].tags,["fake","overlap"]);
  tap("close");
  await tap("open");
  get("feedback-tags").children[0].onclick();
  await tap("send");
  assert.equal(sent.length,2);
  assert.equal(sent[1].note,"");
  assert.equal(sent[1].rating,null);
  assert.deepEqual(sent[1].tags,["fake"]);
  }finally{controller.close();}
});
