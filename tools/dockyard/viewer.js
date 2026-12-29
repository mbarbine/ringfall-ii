import {simulate} from './episode.js';
import {audit,bakeFrame,rigCache,evaluate} from './fit.js';
import {highlightFrame} from '../../src/highlight-desk.js';
import {createStage} from './stage.js';
import {markers,validatePacket,sampleReference,mediaTime} from './reference.js';

const $=id=>document.getElementById(id);
const video=document.querySelector('video'),waitFrame=()=>new Promise(requestAnimationFrame);
const fmt=x=>Number(x).toFixed(2);
let stage,ep,cache,tick=0,playing=false,loading=true,last=0,partial=0,reference=null,sourceGeneration=0;
const epoch=Date.now()-performance.now();
let maxNow=Date.now();
const now=()=>maxNow=Math.max(maxNow,Date.now(),epoch+performance.now());
const names=['Pelvis','Chest','Head',...['Near','Far'].flatMap(s=>['shoulder','elbow','wrist'].map(j=>s+' '+j)),
  ...['Near','Far'].flatMap(s=>['hip','knee','ankle'].map(j=>s+' '+j))];
names.forEach((s,i)=>$('joint').add(new Option(s,i)));
const view=()=>Object.fromEntries(['angle','bones','trails','support','contact','mesh','floor','reduced','points']
  .map(k=>[k,k==='angle'?$(k).value:$(k).checked]));
$('reduced').checked=matchMedia('(prefers-reduced-motion: reduce)').matches;
function play(on){
  playing=on;last=performance.now();partial=0;
  $('play').textContent=playing?'Ⅱ Pause':'▶ Play';
  if(!on)video.pause();
}
function fail(e){
  console.error(e);
  $('loading').hidden=false;$('loading').textContent='Review failed · '+e.message;
}
async function build(reversal){
  play(false);loading=true;
  for(const k of ['seat','approach','reverse','slam','play','openSource'])$(k).disabled=true;
  $('loading').hidden=false;$('loading').textContent='Preparing fitted rigs…';
  $('title').textContent=reversal?'Slam reversal':'Dockyard Slam';
  $('slam').setAttribute('aria-pressed',!reversal);$('reverse').setAttribute('aria-pressed',reversal);
  ep=simulate({seat:Number($('seat').value),reversal,approach:$('approach').value==='1'});
  if(stage)stage.release();
  stage=await createStage($('ring'));cache=rigCache(stage.actors);
  const start=performance.now();
  for(const [i,row] of ep.frames.entries()){
    row.players=bakeFrame(row,stage.actors);
    row.snapshot=cache.save();
    const alt=evaluate(row,stage.actors,'corrected');
    row.fixed=alt;cache.restore(row.snapshot);
    if(i%15===0){
      $('loading').textContent='Fitting both rigs · '+Math.round(100*i/ep.frames.length)+'%';
      await waitFrame();
    }
  }
  ep.bakeMs=performance.now()-start;
  ep.original=audit(ep.frames);ep.corrected=audit(ep.frames.map(r=>({...r,players:r.fixed})));
  $('seek').max=ep.frames.length-1;
  $('chapters').replaceChildren();$('beats').replaceChildren();
  for(const m of ep.marks){
    const btn=document.createElement('button');btn.textContent=m.label+'  '+m.tick;
    btn.onclick=()=>seek(m.tick);$('chapters').append(btn);
    const mark=document.createElement('i');mark.style.left=(m.tick*100/$('seek').max)+'%';$('beats').append(mark);
  }
  for(const k of ['seat','approach','reverse','slam','play','openSource'])$(k).disabled=false;
  loading=false;$('loading').hidden=true;
  seek(reversal?ep.beat:ep.beat-21);
}

function clearReference(reason='Reference removed.'){
  sourceGeneration++;reference=null;
  video.pause();const url=video.src;
  video.removeAttribute('src');video.load();if(url)URL.revokeObjectURL(url);
  $('source').hidden=true;$('reference').hidden=true;$('openSource').hidden=false;
  $('stage').classList.remove('split');$('guided').disabled=true;$('guideLabel').hidden=true;
  $('landmarks').width=0;$('layout').value='off';$('import').reset();
  $('expiryRow').hidden=false;$('expiry').required=true;
  if($('variant').value==='guided')$('variant').value='engine';
  $('status').textContent=reason;
}
function expire(){
  if(reference && now()>=reference.until){clearReference('Original evidence deadline reached.');return true;}
  return false;
}
function syncVideo(ref,rate){
  const packet=reference.packet,offset=Number($('offset').value);
  const time=mediaTime(tick,ep,offset,packet);
  const layout=$('layout').value;
  const visible=layout!=='off'&&time!==null&&time>=0&&time<video.duration;
  $('source').hidden=!visible;
  $('stage').classList.toggle('split',layout==='split'&&visible);
  $('source').style.opacity=layout==='split'?1:Number($('opacity').value)/100;
  if(!visible)video.pause();
  else {
    if(!playing||packet){
      video.pause();
      if(Math.abs(video.currentTime-time)>.0002)video.currentTime=time;
    }else{
      video.playbackRate=rate;
      if(Math.abs(video.currentTime-time)>1/30)video.currentTime=time;
      if(video.paused)video.play().catch(()=>{});
    }
  }
  if(packet && ref){
    const pts=ref.actors.flatMap(a=>a.points),manual=pts.filter(p=>p?.kind==='manual').length;
    const inferred=pts.filter(p=>p?.kind==='inferred').length;
    $('guideLabel').hidden=false;
    $('guideLabel').textContent=packet.clip_id+' · Guide '+ref.index+' · '+(ref.synthetic?'Synthetic':
      ref.source===null?'No source link':'Source '+fmt(ref.source)+' · PTS '+ref.pts.toFixed(4))+
      ' · '+manual+' manual / '+inferred+' inferred / '+(30-manual-inferred)+' absent';
    $('status').textContent='Lime = fitted proxy. Cyan = manual 2D. Amber = inferred. Depth and support unverified. '+(ref.hold??'');
  }else{
    $('guideLabel').hidden=true;
    $('status').textContent=packet?'No linked candidate on this tick or route. Procedural fallback.':
      visible?'Manual alignment · '+fmt(time)+' s · Uncalibrated image space.':'Video hidden or outside the selected interval.';
  }
  markers($('landmarks'),video,packet,$('points').checked?ref:null);
}
function speed(){
  const cinema=$('angle').value==='cinema'&&!$('reduced').checked;
  return Number($('rate').value)*(highlightFrame(ep.clip,tick,cinema)?.rate??1);
}
function draw(){
  if(loading)return;
  expire();
  const row=ep.frames[tick],settings=view(),variant=$('variant').value;
  const ref=sampleReference(reference?.packet,ep,tick);
  if(reference)syncVideo(ref,speed());
  cache.restore(row.snapshot);
  let players=row.players;
  if(variant!=='engine'){
    for(const [i,a] of stage.actors.entries())a.qualification=row.players[i].fit;
    players=evaluate(row,stage.actors,variant,ref?.guide);
  }
  stage.draw(row,ep,settings,players,ep.frames.slice(Math.max(0,tick-30),tick+1).map(r=>r.players),ref);
  $('seek').value=tick;$('phase').textContent=row.phase;$('frame').textContent='T '+tick;
  $('clock').textContent=fmt(tick/60)+' / '+fmt((ep.frames.length-1)/60)+' s';
  $('stamp').textContent='60 Hz · '+speed().toFixed(2)+'×';
  const chapter=ep.marks.findLastIndex(m=>m.tick<=tick);
  [...$('chapters').children].forEach((b,i)=>b.classList.toggle('current',i===chapter));
  $('stats').replaceChildren(...players.map(p=>{
    const line=document.createElement('div');
    const name=document.createElement('b'),mode=document.createElement('span');
    name.textContent=p.id;mode.textContent=p.mode;
    line.append(name,mode,document.createTextNode(fmt(p.hp)+' HP'));return line;
  }));
  const gap=q=>(q.peakGapM*1000).toFixed(2);
  $('metric').textContent='Peak sole gap · '+gap(ep.original)+' → '+gap(ep.corrected)+' mm';
  const report=variant==='corrected'?ep.corrected:ep.original;
  const warning=report.alerts.find(a=>a.tick===tick);
  const edits=players.flatMap(p=>p.edits);
  $('warning').textContent='Next warning · '+report.alerts.length;
  $('warning').disabled=!report.alerts.length;
  const guide=ref?.actors[Number($('actor').value)],j=Number($('joint').value);
  $('jointInfo').textContent=guide?[
    '2D '+(guide.points[j]?.kind??'absent'),guide.fill[j],guide.depth,
    'Support '+(guide.support?.mode??'unknown'),'Confidence unavailable'
  ].join(' · '):'Engine-generated poses. No linked source evidence on this tick.';
  $('note').textContent=(warning?warning.code+' · ':'')+
    (edits.length?edits.map(e=>e.joint+' '+fmt(1000*Math.hypot(...e.offset))+' mm').join(', '):
     'Both ready at '+ep.both)+'. Ankle proxy on a flat mat. Grip and surface contacts require visual review.';
}
function seek(t){play(false);if(!loading){tick=Math.max(0,Math.min(ep.frames.length-1,t));draw();}}
function animate(at){
  if(!loading && playing){
    const elapsed=Math.min(100,at-last);last=at;partial+=elapsed*.06;
    const before=tick;
    while(partial>=1/speed()){
      partial-=1/speed();
      if(tick<ep.frames.length-1)tick++;
      else if($('loop').checked)tick=0;
      else {play(false);break;}
    }
    if(before!==tick||!playing)draw();
  }
  requestAnimationFrame(animate);
}
$('warning').onclick=()=>{
  const {alerts}=$('variant').value==='corrected'?ep.corrected:ep.original;
  seek((alerts.find(x=>x.tick>tick)??alerts[0]).tick);
};
$('play').onclick=()=>{if(tick===ep.frames.length-1)seek(0);play(!playing);};
$('prev').onclick=()=>seek(tick-1);$('next').onclick=()=>seek(tick+1);
$('seek').oninput=e=>seek(Number(e.target.value));
$('zoomIn').onclick=()=>stage?.zoom(.85);$('zoomOut').onclick=()=>stage?.zoom(1/.85);
$('reset').onclick=()=>{stage?.reset();draw();};
for(const id of ['actor','joint','variant','mesh','floor','bones','trails','support','contact','angle','reduced','rate','points','layout','opacity','offset'])
  $(id).oninput=draw;
for(const id of ['slam','reverse','seat','approach']){
  const change=()=>{if(!loading)build(id==='reverse'||id!=='slam'&&ep.reversal).catch(fail);};
  if(id==='seat'||id==='approach')$(id).onchange=change;else $(id).onclick=change;
}
document.onkeydown=e=>{
  if(loading||$('dialog').open||['INPUT','SELECT','BUTTON'].includes(e.target.tagName))return;
  const key={Space:'play',ArrowRight:'next',ArrowLeft:'prev'}[e.code];
  if(key){e.preventDefault();$(key).click();}
};
$('openSource').onclick=()=>{play(false);$('error').textContent='';$('dialog').showModal();};
$('packet').onchange=()=>{$('expiryRow').hidden=!!$('packet').files.length;$('expiry').required=!$('expiryRow').hidden;};
$('cancel').onclick=()=>$('dialog').close();
$('dialog').onclose=()=>{sourceGeneration++;$('import').reset();$('packet').onchange();};
$('clear').onclick=()=>{clearReference();draw();};
$('import').onsubmit=async event=>{
  event.preventDefault();
  const generation=++sourceGeneration;
  const file=$('videoFile').files[0],json=$('packet').files[0];
  let url=null;
  try{
    if(!file||file.size>512*1024*1024||json?.size>32*1024*1024||!$('authorized').checked)
      throw Error('Check authorization and file size (512 MiB video, 32 MiB packet).');
    let packet=null;
    if(json){
      const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
      packet=validatePacket(JSON.parse(await json.text()),hash,now());
    }
    const deadline=packet?Date.parse(packet.expires_at):new Date($('expiry').value).getTime();
    if(!Number.isFinite(deadline)||deadline<=now())throw Error('Evidence has expired or has no original deadline.');
    if(sourceGeneration!==generation)return;
    url=URL.createObjectURL(file);
    await new Promise((resolve,reject)=>{
      video.onloadedmetadata=resolve;video.onerror=()=>reject(Error('This browser cannot decode the video.'));
      video.src=url;
    });
    if(sourceGeneration!==generation||deadline<=now()||!Number.isFinite(video.duration))throw Error('Source unavailable.');
    reference={packet,until:deadline};
    $('guided').disabled=!packet;$('offsetRow').hidden=!!packet;
    $('offset').value=String(ep.beat/60);$('layout').value='overlay';
    $('reference').hidden=false;$('openSource').hidden=true;
    $('dialog').close();draw();
  }catch(err){
    if(url)URL.revokeObjectURL(url);
    $('error').textContent=err.message;
  }
};
setInterval(()=>{if(expire())draw();},500);
document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false);else draw();});
window.addEventListener('pagehide',()=>{play(false);clearReference();});
new ResizeObserver(()=>draw()).observe($('world'));
requestAnimationFrame(animate);
build(false).catch(fail);
