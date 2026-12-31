// Isolated loopback page. Host APIs select a match and clock intervals.
// They cannot submit a command, move, guard, custom pose or outcome.
import {DefaultLoadingManager,Vector3} from 'three';
import {Input} from '../../src/input.js';
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition,canCover,DT,HZ} from '../../src/simulation.js';
import {currentRules,venues} from '../../src/league.js';
import {localCombatCommand} from '../../src/local-combat-context.js';
import {rushRoute} from '../../src/breakneck.js';
import {legalLocalSenton} from '../../src/mat-exchange.js';
import {Arena} from '../../src/arena.js';
import {createCombatTrace} from '../../src/combat-trace.js';
import {createVisualActionAudit} from '../../src/visual-action-audit.js';
import {graphics,thumbnail} from './standing-play-frame.mjs';
import {decisionClock} from './standing-play-clock.mjs';
import {openBookTrial} from './standing-book.mjs';

import {contextFrames} from './context-play-frame.mjs';
import {actionKeys} from './context-keys.mjs';

let context=null;
const canvas=document.querySelector('#arena'),clock=document.querySelector('#clock');
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const trace=createCombatTrace(32),audit=createVisualActionAudit(32);
const events=[],frames=[],shots=[],states=[],replayed=[],decisions=[],tape=[];
let m,copy,advance,seat,start,arena,opening,direction,active=null,sampling=false,ready=false,loading=false,failed=false,skin=null;
const check=(ok,reason)=>{if(!ok)throw Error(reason);};
DefaultLoadingManager.onStart=()=>{loading=true;};
DefaultLoadingManager.onLoad=()=>{loading=false;};
DefaultLoadingManager.onError=()=>{failed=true;};
const sha=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))]
  .map(b=>b.toString(16).padStart(2,'0')).join('');

function trusted(e){
  if(!ready)return;
  const mapped=/^Key[WASDIJKBVHL]$|^ShiftLeft$/.test(e.code)||context&&Object.values(actionKeys).includes(e.code);
  if(events.length>=512||!e.isTrusted||e.repeat||!mapped){
    failed=true;return;
  }
  events.push({type:e.type,slot:active,tick:m.tick,code:e.code,at:e.timeStamp,trusted:e.isTrusted});
}
for(const type of ['keydown','keyup'])window.addEventListener(type,trusted,true);
const pad=document.querySelector('#stick');
let pointer=null,bookTrial,badPointer;
function trustedPointer(e){
  if(!ready||pad.hidden)return;
  const down=e.type==='pointerdown';
  if(down?e.target!==pad:pointer===null)return;
  const rect=pad.getBoundingClientRect();
  const offset=e.clientX-rect.left-64;
  if(!e.isTrusted||active!==seat||events.length>=512||e.pointerType!=='mouse'||e.button!==0||
     rect.width!==128||rect.height!==128||Math.abs(offset)!==24||e.clientY!==rect.top+64||
     (down?pointer!==null:pointer!==e.pointerId)){
    badPointer??={type:e.type,tick:m.tick,seat,active,width:rect.width,height:rect.height,
      x:offset,y:e.clientY-rect.top-64,kind:e.pointerType,button:e.button,owned:pointer===e.pointerId};
    failed=true;return;
  }
  pointer=down?e.pointerId:null;
  events.push({type:e.type,slot:active,tick:m.tick,code:Math.sign(offset),at:e.timeStamp,trusted:e.isTrusted});
}
for(const type of ['pointerdown','pointerup'])window.addEventListener(type,trustedPointer,true);
const inputs=[0,1].map(slot=>{
  const button=document.querySelector('#owner-'+slot);
  button.addEventListener('click',e=>{
    if(!ready||!e.isTrusted||inputs.some(input=>input.held.size||input.edges.length)){failed=true;return;}
    active=slot;
    // Space belongs to a focused button. Finish choosing the seat
    // before sending game keys, including the perched Jump.
    if(context){
      canvas.focus({preventScroll:true});
      if(document.activeElement!==canvas)failed=true;
    }
    for(const i of [0,1])document.querySelector('#owner-'+i).setAttribute('aria-pressed',String(i===slot));
  });
  const input=new Input(()=>ready&&(sampling||active===slot),null,null,()=>currentRules);
  input.onTrace=(entry,device)=>{
    if(context)context.capture(slot,entry,device,m.tick);
    else if(slot===seat)trace.capture(entry,device,slot,m.tick,performance.now(),m.players[slot].mode);
    else failed=true;
  };
  return input;
});

// Read the same majority-weight patches as the standing fit study on the
// actual meshes submitted to this camera, including fingers and toes.
function patch(actor,joint){
  const mesh=actor.surfaces[0]?.mesh,bone=actor.bones[joint],selected=new Set([bone]);
  check(mesh?.isSkinnedMesh&&mesh.visible&&bone,'Missing contact surface.');
  if(/Hand$|Foot$/.test(joint))bone.traverse(b=>{if(b.isBone)selected.add(b);});
  const use=mesh.skeleton.bones.map(b=>selected.has(b)),points=[];
  const {skinWeight:w,skinIndex:j}=mesh.geometry.attributes;
  mesh.skeleton.update();
  for(let i=0;i<j.count;i++){
    let sum=0;
    for(let k=0;k<4;k++)if(use[j.getComponent(i,k)])sum+=w.getComponent(i,k);
    if(sum<=.5)continue;
    const v=mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
    check(v.toArray().every(Number.isFinite),'Invalid fitted skin.');
    points.push({i,v});
  }
  return points.sort((a,b)=>a.v.x-b.v.x);
}
const projected=p=>p.clone().project(arena.camera).toArray();
function contact({from,to}){
  const a=patch(arena.actors[seat],from),b=patch(arena.actors[1-seat],to);
  let best=null,min=Infinity,left=0;
  for(const p of a){
    while(left<b.length&&b[left].v.x<p.v.x-min)left++;
    for(let j=left;j<b.length&&b[j].v.x<=p.v.x+min;j++){
      const d=p.v.distanceTo(b[j].v);
      if(d>=min)continue;
      min=d;
      best={tick:m.tick,from,to,vertices:[a.length,b.length],indices:[p.i,b[j].i],gapM:d,
        worldM:[p.v.toArray(),b[j].v.toArray()],ndc:[projected(p.v),projected(b[j].v)]};
    }
  }
  return best;
}
const names=['pelvis','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
function observe(){
  if(context){
    inputs.forEach((input,i)=>input.observeAuthority(m.players[i]));
    return;
  }
  const f=m.players[seat];
  inputs[seat].observeAuthority(f);
  audit.receipts(f);
  trace.authority(m,seat,performance.now());
}
function draw(){
  const visual=structuredClone(m);
  arena.draw(visual,DT);
  const {presented,visible:v}=arena.cinemaEvidence;
  check(presented&&v.current&&v.owner==='arena'&&v.tick===m.tick&&v.poseTick===m.tick&&
    v.renderFrame>v.renderBefore&&arena.quality==='performance'&&!arena.renderer.getContext().isContextLost(),
    'Missing WebGL submission at tick '+m.tick+' ('+(arena.renderer.getContext().isContextLost()?
      'context lost':JSON.stringify({presented,owner:v.owner,current:v.current,pose:v.poseTick,
      submitted:v.tick,frame:v.renderFrame,before:v.renderBefore,quality:arena.quality}))+').');
  const f=visual.players[seat],at=performance.now();
  if(!context){
    const sample=audit.frame(f,arena.actors[seat],at);
    trace.frame(visual,arena.actors,sample,at);
    check(frames.length<192,'Standing observation exceeds its window.');
  }
  if(m.tick<(context?.first??start-4))return;
  const bodies=arena.actors.map(actor=>{
    check(actor.root.visible,'Hidden actor.');
    return Object.fromEntries(names.map(k=>[k,actor.bones[k].matrixWorld.elements.slice(12,15)]));
  });
  const ndc=bodies.map(b=>['head','chest','pelvis'].map(k=>projected(new Vector3(...b[k]))));
  if(context)return context.inspect(canvas,arena.actors,visual,bodies,ndc,v.renderFrame);
  frames.push({tick:m.tick,poseTick:v.poseTick,index:v.renderFrame,bodies,ndc,
    modes:visual.players.map(p=>p.mode),move:f.action??null,instance:f.actionInstance});
  const row=trace.report().rows.find(r=>r.start?.tick===start);
  if(!row)return;
  const result=row.results[0],tick=m.tick;
  if(result?.pose?.geometry&&result.tick===tick)skin=contact(result.pose.geometry);
  const phase=result?.tick===tick?'contact':!result&&f.age>=1?'entry':
    tick===result?.tick+3?'response':row.end&&visual.players.every(p=>p.mode==='ready')?'ready':
    row.end&&f.mode==='attack'&&f.actionInstance>row.start.instance?'next':null;
  if(phase&&!shots.some(s=>s.phase===phase))shots.push(thumbnail(canvas,phase,tick));
}
async function tick(){
  await nextFrame();
  if(badPointer)throw Error('Rejected standing pointer '+JSON.stringify(badPointer));
  check(ready&&!failed&&active!==null&&document.visibilityState==='visible'&&m.phase==='live'&&
    !Array.from(navigator.getGamepads?.()??[]).some(Boolean),'Unexpected standing input or clock.');
  let raw;
  sampling=true;
  try{raw=Object.fromEntries(inputs.map((input,i)=>[i,input.sample(m.players[i],m.version)]));}
  finally{sampling=false;}
  const packet={...raw},value={raw,packet};
  for(const i of context?[0,1]:[seat]){
    if(context&&!raw[i].act)continue;
    context?.dispatch(i,inputs[i],raw[i],m.tick);
    const sent=direction?direction.send(m,i,raw[i]):localCombatCommand(m,m.players[i],m.players[1-i],raw[i],
      venues[m.options.venue],rushRoute,canCover,legalLocalSenton);
    inputs[i].noteTranslation(raw[i],sent);
    packet[i]=sent;
  }
  const old=tape.at(-1);
  if(old&&JSON.stringify(value)===JSON.stringify(old.value))old.count++;
  else tape.push({tick:m.tick+1,count:1,value:structuredClone(value)});
  advance(copy,JSON.parse(JSON.stringify(packet)));
  advance(m,packet);
  check(m.tick===states.length+1,'Authority clock discontinuity.');
  bookTrial?.observe(tape.at(-1).value.packet);
  observe();
  draw();
  const text=JSON.stringify(m);
  check(text===JSON.stringify(copy),'Replay differs after submission.');
  const [primary,shadow,clockHash]=await Promise.all([sha(text+'\n'),sha(JSON.stringify(copy)+'\n'),
    sha(JSON.stringify(decisionClock(m))+'\n')]);
  states.push(primary);replayed.push(shadow);decisions.push(clockHash);
  clock.textContent='Authority tick '+m.tick;
}

window.standingPlay={
  async begin(request){
    const {options,local}=request;
    check(!m&&options.rules===currentRules&&currentRules===39&&options.mode==='singles'&&
      (options.venue==='dome'||request.context&&options.venue==='yard')&&
      options.ids.length===2&&HZ===60&&DT===1/60&&[0,1].includes(request.seat)&&
      Number.isSafeInteger(request.start)&&request.start>0&&request.start<=1024,'Invalid opening.');
    seat=request.seat;start=request.start;
    if(request.context){
      check(!request.book&&(!request.arithmetic||request.profile==='arm-reference-v1'),'Unexpected context modifier.');
      context=contextFrames(request.context,seat);
      document.querySelector('nav strong').textContent='Paired play';
    }
    if(request.pointer===true){
      pad.hidden=false;
      document.body.classList.add('with-stick');
    }
    if(request.arithmetic!==undefined){
      check(/^[a-f0-9]{64}$/.test(request.arithmetic),'Bad arithmetic pin.');
      const response=await fetch('/tools/renaissance/standing-play-authority.mjs',{cache:'no-store'});
      const code=await response.text();
      check(response.ok&&await sha(code)===request.arithmetic,'Unmatched arithmetic pin.');
      const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
      try{direction=await import(/* @vite-ignore */ url);}finally{URL.revokeObjectURL(url);}
      check(['direction-v1','arm-reference-v1'].includes(request.profile)&&direction.arithmetic===request.profile,
        'Unknown private direction version.');
      m=direction.open(options,local);copy=direction.open(options,local);
      advance=direction.advance;
    }else{
      check(request.profile===undefined,'Unpinned arithmetic.');
      m=createMatch(structuredClone(options));copy=createMatch(structuredClone(options));
      advance=local?stepOpenRulesExhibition:step;
      if(local){enableOpenRulesExhibition(m);enableOpenRulesExhibition(copy);}
    }
    if(request.book!==undefined){
      check(!direction,'Direction studies cannot use a private book.');
      bookTrial=openBookTrial(request,m,copy);
    }
    check(JSON.stringify(m)===JSON.stringify(copy),'Opening replay drift.');
    opening={options,local,seat,start,state:await sha(JSON.stringify(m)+'\n')};
    if(direction)opening.arithmetic=request.arithmetic;
    if(bookTrial)opening.book=request.book;
    arena=new Arena(canvas,false,'performance');
    arena.configure('performance',false);
    await arena.setCard(options.ids,options.venue);
    do{await nextFrame();}while(loading&&!failed);
    check(!failed&&arena.actors.every((a,i)=>a.id===options.ids[i])&&arena.actors.length===2&&arena.decoration,
      'Arena assets unavailable.');
    observe();ready=true;
  },
  async frames(count){
    check(Number.isSafeInteger(count)&&count>0&&m.tick+count<=1024,'Invalid interval.');
    for(let i=0;i<count;i++)await tick();
    return m.tick;
  },
  release(){
    ready=false;
    if(arena){
      arena.renderer.dispose();
      arena.renderer.forceContextLoss();
      arena=null;
    }
  },
  finish(){
    check(ready&&!failed&&pointer===null&&inputs.every(i=>!i.held.size&&!i.edges.length&&!i.stick.x&&!i.stick.z),
      'Unreleased input.');
    ready=false;
    if(context)return {opening,graphics:graphics(canvas),events,tape,states,replayed,decisions,ticks:m.tick,...context.read()};
    return {opening,graphics:graphics(canvas),events,tape,states,replayed,decisions,frames,shots,skin,
      ...(bookTrial?{books:bookTrial.report()}:{}),
      trace:trace.report(),audit:audit.report(),ticks:m.tick};
  }
};
