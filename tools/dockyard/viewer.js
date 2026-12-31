import {movementAudit,bakeMovement,validateMovement,validateDerived} from './shot.js';
import {showcaseTrack} from './showcase.js';
import {venues} from '../../src/league.js';
import {practiceController} from './practice.js';
import {practiceReview} from './take-review.js';
import {landingStudy} from './landing-study.js';
import {intervalPanel} from './interval.js';
import {decodeTake,inspectionPacket,maximumTakeBytes} from './take.js';
import {simulate} from './episode.js';
import {evaluate,rigCache} from './fit.js';
import {loadActor} from '../../src/actors.js';
import {applyPose,bakeBase,fitTrack} from './native.js';
import {stuntPair,bakeDonor,videoGuide} from './guide.js';
import {measurePose} from './geometry.js';
import {highlightFrame} from '../../src/highlight-desk.js';
import {createStage} from './stage.js';
import {validateIntake,reviewTime,markers,displayMatches,rasterMapping,validatePacket,sampleReference,mediaTime} from './reference.js';

const requestedReplay=new URLSearchParams(location.search);
if(requestedReplay.has('replay')){
  import('./replay-viewer.js').then(({openRecordedBout})=>openRecordedBout(requestedReplay.get('replay'))).catch(error=>{
    const title=document.createElement('h1'),message=document.createElement('p'),home=document.createElement('a');
    title.textContent='Recorded bout unavailable';
    message.textContent=error?.message||'The recorded bout viewer could not load.';
    message.setAttribute('role','alert');
    home.href='/';home.textContent='Return to match desk';
    document.body.replaceChildren(title,message,home);
  });
}else{
const reviewVenue=requestedReplay.get('reviewVenue')==='yard'?'yard':'dome';
const revision=typeof __FRWF_LAB_REVISION__==='string'?__FRWF_LAB_REVISION__:'';
const canSample=/^[a-f0-9]{40}$/.test(revision)&&'VideoEncoder' in window&&'VideoDecoder' in window&&!!crypto.subtle;
let neutral;
const $=id=>document.getElementById(id);
const video=document.querySelector('video'),waitFrame=()=>new Promise(requestAnimationFrame);
const fmt=x=>Number(x).toFixed(2);
let stage,ep,base,cache,tick=0,playing=false,loading=true,last=0,partial=0,reference=null,sourceGeneration=0;
let outage=null;
const epoch=Date.now()-performance.now();
let maxNow=Date.now(),pendingMetadata=null;
let presented=null;
const pending=()=>{$('source').dataset.pending=String(video.seeking||video.readyState<2);noteState();};
function decoded(_,frame){
  presented=frame.mediaTime;
  if(reference)noteState();
  video.requestVideoFrameCallback(decoded);
}
video.requestVideoFrameCallback?.(decoded);
video.addEventListener('seeked',pending);
video.addEventListener('loadeddata',pending);
const now=()=>maxNow=Math.max(maxNow,Date.now(),epoch+performance.now());
const names=['Pelvis','Chest','Head',...['Near','Far'].flatMap(s=>['shoulder','elbow','wrist'].map(j=>s+' '+j)),
  ...['Near','Far'].flatMap(s=>['hip','knee','ankle'].map(j=>s+' '+j))];
names.forEach((s,i)=>$('joint').add(new Option(s,i)));
const view=()=>Object.fromEntries(['angle','bones','trails','support','contact','mesh','floor','reduced','points']
  .map(k=>[k,k==='angle'?$(k).value:$(k).checked]));
$('reduced').checked=matchMedia('(prefers-reduced-motion: reduce)').matches;
const interval=intervalPanel({
  pause:()=>play(false),
  seek:(t=tick,q=0)=>seek(t,q),
  valid:()=>!loading&&!outage&&!practice.active()&&!$('dialog').open&&(!reference||now()<reference.until),fail
});
function play(on){
  if(on&&!$('interval').hidden){interval.close();draw();}
  playing=on;last=performance.now();partial=0;
  $('play').setAttribute('aria-label',playing?'Pause replay':'Play replay');
  $('play').textContent=playing?'Ⅱ Pause':'▶ Play';
  if(!on)video.pause();
  if(reference)noteState();
}
function fail(e){
  console.error(e);
  $('loading').hidden=false;$('loading').textContent='Review failed · '+e.message;
}
async function bake(iterator,label,valid=()=>true){
  let last=performance.now(),done=false,peak=0;
  $('loading').textContent=label;
  await waitFrame();
  try{
    for(;;){
      if(!valid())throw Error('The binding changed or expired.');
      const result=iterator.next();
      if(result.done){done=true;return result.value;}
      peak=Math.max(peak,result.value);
      if(performance.now()-last>95){
        $('loading').textContent=label+' · '+Math.round(peak*100)+'%';
        await waitFrame();
        last=performance.now();
      }
    }
  }finally{if(!done)iterator.return();}
}

const review=practiceReview({now,onChange:practiceAvailability,revision});
const practice=practiceController({
  getStage:()=>stage,getCache:()=>cache,
  getTake:review.approved,now,
  available:()=>!loading&&!outage&&(!reference||!!review.approved()),
  returnToReview:()=>{practiceAvailability();draw();}
});
function practiceAvailability(){
  $('sampleTools').hidden=!canSample||!!reference||!!ep?.reversal;
  $('sampleTake').disabled=!!(loading||outage||reference||practice.active()||ep?.reversal);
  $('sampleRigs').disabled=$('sampleTake').disabled;
  $('showcase').disabled=!!(loading||outage||reference||practice.active());
  $('derived').disabled=!!(loading||outage||reference||practice.active());
  $('practice').disabled=!!(loading||outage||reference&&!review.approved()&&!practice.active());
  $('practice').title=reference&&!review.approved()?'Remove the local reference before playing':'';
}
$('practice').addEventListener('click',()=>{
  interval.close();
  play(false);
  if(review.approved()){
    $('source').hidden=$('guideLabel').hidden=true;
    $('stage').classList.remove('split');
  }
},{capture:true});

const blocked=['seat','approach','reverse','slam','play','openSource','variant','toggle','warning','prev','next','seek','landingStudy'];
function lock(on){
  loading=on;on=on||!!outage;
  practiceAvailability();
  if(on){interval.close();$('inspectGrips').hidden=true;}
  for(const id of blocked)$(id).disabled=on;
  $('loading').hidden=!on;
}
async function build(reversal){
  play(false);lock(true);
  clearLanding();
  if(reference)clearReference('Route changed. Attach a matching local reference.');
  $('skinStudy').disabled=reversal;
  if($('variant').value==='surface')$('variant').value='native';
  $('loading').textContent='Preparing fitted rigs…';
  $('title').textContent=reversal?'Slam reversal':'Dockyard Slam';
  $('slam').setAttribute('aria-pressed',!reversal);$('reverse').setAttribute('aria-pressed',reversal);
  ep=simulate({seat:Number($('seat').value),reversal,approach:$('approach').value==='1'});
  // Keep the GPU rig and its cloned materials for the lifetime of the
  // renderer. Each take gets a fresh, unrendered pair with no animation
  // history. Never recycle a partially posed actor as a new bind pose.
  base?.actors.forEach(a=>a.release());
  base=null;
  if(stage)stage.reset();
  else {stage=await createStage($('ring'),ep.options.ids,venues[reviewVenue]);cache=rigCache(stage.actors);neutral=cache.save();}
  const start=performance.now(),donors=[],bakers=[];
  try{
    for(const id of stuntPair)donors.push(await loadActor(id));
    const guide=await bake(bakeDonor(ep,donors),'01 / 04   Recording the control pair');
    for(const id of ep.options.ids)bakers.push(await loadActor(id));
    base=await bake(bakeBase(ep,bakers),'02 / 04   Measuring the original fits');
    if(cache.shape!==base.cache.shape)throw Error('Displayed and fitted hierarchies differ');
    ep.guide=ep.demoGuide=guide;
    ep.demoRaw=ep.raw=await bake(fitTrack(ep,base,guide,{correct:false}),'03 / 04   Applying the control');
    ep.demo=ep.track=await bake(fitTrack(ep,base,guide),'04 / 04   Solving grips and steps');
  }finally{
    donors.forEach(a=>a.release());
    if(!base)bakers.forEach(a=>a.release());
  }
  ep.bakeMs=performance.now()-start;
  $('seek').max=ep.frames.length-1;
  $('chapters').replaceChildren();$('beats').replaceChildren();
  for(const m of ep.marks){
    const btn=document.createElement('button');btn.textContent=m.label+'  '+m.tick;
    btn.onclick=()=>seek(m.tick);$('chapters').append(btn);
    const mark=document.createElement('i');mark.style.left=(m.tick*100/$('seek').max)+'%';$('beats').append(mark);
  }
  for(const k of ['seat','approach','reverse','slam','play','openSource'])$(k).disabled=false;
  lock(false);
  seek(reversal?ep.beat:ep.beat-21);
}

function clearReference(reason='Reference removed.'){
  interval.close();
  clearLanding();
  review.reset();
  $('sampleFiles').hidden=true;$('sampleError').textContent='';
  if(reference?.motion){
    $('ring').setAttribute('aria-label','3D replay. Drag to orbit, shift-drag to pan and scroll to zoom.');
    $('seek').setAttribute('aria-label','Simulation tick');
    $('seek').removeAttribute('aria-valuetext');
    document.body.classList.remove('fitting','showcase','triptych','derived');
    $('fitInfo').hidden=$('prior').hidden=$('saveFit').hidden=$('exitExample').hidden=$('liftPhases').hidden=true;
    $('prior').width=0;$('seek').max=ep.frames.length-1;
    $('rate').value=reference.previousRate;
    $('title').textContent='Dockyard Slam';tick=ep.beat;stage.reset();
  }
  sourceGeneration++;reference=null;presented=null;
  practiceAvailability();
  showSignal(null,null);
  $('window').replaceChildren();$('windowRow').hidden=true;
  $('annotate').checked=false;$('annotations').hidden=true;
  $('noteTools').hidden=true;$('source').dataset.annotate='false';
  $('noteState').textContent='';
  pendingMetadata?.();
  $('residualRow').hidden=true;$('residuals').checked=false;
  $('guideLabel').textContent='';$('jointInfo').textContent='';
  if(ep?.demo){ep.track=ep.demo;ep.raw=ep.demoRaw;ep.guide=ep.demoGuide;ep.study=null;}
  if($('variant').value==='surface')$('variant').value='native';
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
  if(reference && now()>=reference.until){
    clearReference('Original evidence deadline reached.');
    if(practice.active())practice.leave();
    return true;
  }
  return false;
}
// A media element can report a requested time while still displaying the
// previous picture. Require a compositor timestamp for a new observation.
function noteState(){
  const packet=reference?.packet;
  const editing=!!packet?.native&&$('annotate').checked;
  $('annotations').hidden=!packet?.native;
  $('noteTools').hidden=!editing;
  $('source').dataset.annotate='false';
  if(!editing)return null;
  const ref=sampleReference(packet,ep,tick);
  const valid=!playing&&!loading&&!interval.between()&&!$('source').hidden&&!video.seeking&&video.readyState>=2&&
    Number.isInteger(ref?.source)&&!ref.hold&&!ref.synthetic&&Number.isFinite(presented)&&
    Math.abs(presented-ref.time)<.001&&Math.abs(video.currentTime-ref.time)<.001&&now()<reference.until;
  const actor=ref?.actors[Number($('actor').value)]?.id,joint=names[Number($('joint').value)];
  $('source').dataset.annotate=String(valid);
  $('withhold').disabled=!valid;
  $('undo').disabled=$('saveNotes').disabled=!reference.notes.length;
  const msg=valid?'Click the video for '+actor+' · '+joint+' · frame '+ref.source:
    video.requestVideoFrameCallback?'Pause on a linked whole video frame to mark a joint.':'Frame callbacks unavailable. Notes disabled.';
  $('noteState').textContent=msg+' · '+reference.notes.length+' edits';
  return valid?{actor,joint:joint.toLowerCase().replace(' ','_'),source_frame:ref.source,pts:ref.pts}:null;
}
function writeNote(xy){
  const stamp=noteState();
  if(!stamp||expire())return;
  if(reference.notes.length>=1000){$('noteState').textContent='Edit limit reached. Save the notes or undo an edit.';return;}
  reference.notes.push({...stamp,kind:xy?'manual_visible':'withhold',xy});
  draw();
}
function notes(){
  const byPoint=new Map();
  for(const p of reference.notes)byPoint.set(JSON.stringify([p.source_frame,p.actor,p.joint]),p);
  return [...byPoint.values()];
}
$('landmarks').onclick=e=>{
  if(!noteState())return;
  const rect=$('landmarks').getBoundingClientRect();
  const xy=rasterMapping(rect.width,rect.height,video,reference.packet).pixel(e.clientX-rect.left,e.clientY-rect.top);
  if(xy)writeNote(xy);
};
$('annotate').onchange=()=>{
  if($('annotate').checked){
    play(false);$('layout').value='split';$('points').checked=true;
  }
  draw();
};
$('withhold').onclick=()=>writeNote(null);
$('undo').onclick=()=>{if(reference&&!expire()){reference.notes.pop();draw();}};
$('saveNotes').onclick=()=>{
  if(!reference?.packet?.native||expire()||!reference.notes.length)return;
  const p=reference.packet;
  const stamp=Object.fromEntries(['source_sha256','candidate_sha256','job_fingerprint','clip_id','rights_ref','expires_at'].map(k=>[k,p[k]]));
  const file={schema:'frwf2.dockyard.annotations.v1',...stamp,source_kind:p.native.sourceKind,training_eligible:false,points:notes()};
  const url=URL.createObjectURL(new Blob([JSON.stringify(file)+'\n'],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='dockyard-notes.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
};

function showSignal(data,cue){
  const canvas=$('scope'), ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,480,112);
  $('values').textContent='';
  $('signal').hidden=!data?.cells||!cue;
  if($('signal').hidden)return;
  const {cells,pts_s:pts}=data, i=cue.frame;
  const w=data.windows[$('window').selectedIndex];
  const lo=Math.max(w?.start??0,i-90), hi=Math.min(w?.end??pts.length,i+91);
  const scale=100/Math.max(1,...cells.slice(lo,hi).flat());
  const x=j=>478*(pts[j]-pts[lo])/(pts[hi-1]-pts[lo]||1)+1;
  ctx.fillStyle='#ffffff88';
  ctx.fillRect(x(i),0,2,112);
  ['#ffbc77','#63e2da'].forEach((color,k)=>{
    ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();
    for(let j=lo;j<hi;j++){
      if(!cells[j])continue;
      const y=108-scale*cells[j][k];
      if(j===lo||!cells[j-1])ctx.moveTo(x(j),y);
      else ctx.lineTo(x(j),y);
    }
    ctx.stroke();
  });
  $('values').textContent=cells[i]?cells[i].map(fmt).join(' / '):'Reset';
}

function syncVideo(ref,rate){
  const packet=reference.packet,offset=Number($('offset').value);
  const intake=reference.intake;
  const seconds=reference.motion?reference.motion[tick].sample.pts-intake.pts_s[intake.windows[$('window').selectedIndex].marker]+1e-7:(tick-ep.beat)/ep.hz;
  const cue=intake?reviewTime(intake,$('window').selectedIndex,seconds,offset):null;
  showSignal(intake,cue);
  const time=intake?(cue?.time??null):mediaTime(tick,ep,offset,packet);
  const layout=$('layout').value;
  const visible=layout!=='off'&&time!==null&&time>=0&&time<video.duration;
  $('source').hidden=!visible;
  $('stage').classList.toggle('split',layout==='split'&&visible);
  $('source').style.opacity=layout==='split'?1:Number($('opacity').value)/100;
  if(!visible)video.pause();
  else {
    if(!playing||packet||intake){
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
    const synthetic=packet.native?.sourceKind==='synthetic';
    $('guideLabel').hidden=false;
    $('guideLabel').textContent=packet.clip_id+' · Guide '+ref.index+' · '+(ref.synthetic?'Synthetic':
      ref.source===null?'No source link':'Source '+fmt(ref.source)+' · PTS '+ref.pts.toFixed(4))+
      ' · '+(synthetic?(manual+inferred)+' synthetic':manual+' manual / '+inferred+' inferred')+
      ' / '+(30-manual-inferred)+' absent';
    $('status').textContent=(synthetic?'Lilac · synthetic projection. ':
      'Cyan · manual 2D. Amber · inferred. ')+(reference.take?'Lime · estimated 3D. ':'Lime · authored depth. ')+(ref.hold??'')+
      ($('residuals').checked?' Squares · approximate projection in source pixels.':'');
  }else{
    $('guideLabel').hidden=true;
    $('status').textContent=intake?visible?
      'Timing only · frame '+cue.frame+' · PTS '+cue.pts.toFixed(3)+' s'+
      (cue.uncertainty?' · manual cue ±'+cue.uncertainty+' frames':'')+
      (cue.reasons.length?' · review boundary near '+cue.reasons.join(' / '):'')+' · No pose link.':
      'Image only · hidden, outside the window or in a clock gap.':
      packet?'No linked candidate on this tick or route. Procedural fallback.':
      visible?'Manual alignment · '+fmt(time)+' s · Uncalibrated image space.':'Video hidden or outside the selected interval.';
  }
  const key=({engine:'engine',native:'retarget',raw:'retarget',surface:'retarget'})[$('variant').value];
  $('residualRow').hidden=!packet?.native||!key;
  pending();
  markers($('landmarks'),video,packet,$('points').checked&&visible?ref:null,
    key&&$('residuals').checked?selected().frames[tick].projection:null,key,$('annotate').checked?notes():[]);
}
function speed(){
  if(reference?.motion)return Number($('rate').value);
  const cinema=$('angle').value==='cinema'&&!$('reduced').checked;
  return Number($('rate').value)*(highlightFrame(ep.clip,tick,cinema)?.rate??1);
}
function selected(){
  const kind=$('variant').value;
  return kind==='raw'?ep.raw:kind==='surface'&&ep.study?ep.study:ep.track;
}
async function chooseTrack(){
  if($('variant').value!=='surface'||ep.study)return draw();
  play(false);
  lock(true);
  const generation=sourceGeneration;
  const valid=()=>generation===sourceGeneration&&(!reference||now()<reference.until);
  try{
    ep.study=await bake(fitTrack(ep,base,ep.guide,{surface:true}),'Checking experimental wrist offsets',valid);
  }catch(error){
    $('variant').value='native';
    if(valid())throw error;
    expire();
  }finally{
    lock(false);
    draw();
  }
}
function diagnostic(){
  const track=$('variant').value;
  if(!['native','raw','surface','engine'].includes(track))return {alerts:[]};
  const proof=track!=='engine'?selected().metrics:ep.metrics;
  const alerts=[...proof.alerts];
  if(track==='surface')for(const f of selected().frames){
    if(f.players.some(p=>p.edits.some(e=>e.basis==='experimental-surface-fit'&&Math.hypot(...e.offset)>.04)))
      alerts.push({tick:f.tick,code:'wrist moved over 40 mm'});
  }
  const key=track!=='engine'?'hit':'old';
  for(const [tick,list] of selected().surfaces.frames.entries()){
    if(list.some(r=>r[key].volume.buried))alerts.push({tick,code:'wrist or palm inside skin'});
    if(list.some(r=>r[key].volume.uncertain))alerts.push({tick,code:'uncertain skin boundary'});
    if(list.some(r=>r[key].intersection))alerts.push({tick,code:'intersecting grip surfaces'});
    else if(list.some(r=>r[key].gap>.015))alerts.push({tick,code:'grip separation'});
  }
  for(const r of proof.recovery)
    for(const tick of r.unbracedRiseTicks)alerts.push({tick,code:'rise without a nearby boot or hand'});
  return {alerts:alerts.sort((a,b)=>a.tick-b.tick)};
}

function trace(rows){
  const canvas=$('trace'),w=canvas.width=Math.round(canvas.clientWidth*devicePixelRatio);
  const h=canvas.height=Math.round(38*devicePixelRatio);
  if(!w||!h)return;
  const ctx=canvas.getContext('2d'),x=t=>t*w/(rows.length-1);
  const held=selected().metrics.transfer.loadedTicks;
  if(held.length){
    ctx.fillStyle='#d1fc5222';
    ctx.fillRect(x(held[0]),0,x(held.at(-1)+1)-x(held[0]),h);
  }
  for(const [i,color] of ['#66d9ff','#ff9367'].entries()){
    ctx.strokeStyle=color;ctx.lineWidth=1.6*devicePixelRatio;ctx.beginPath();
    rows.forEach((r,t)=>ctx.lineTo(x(t),h*(1-r.players[i].bones.pelvis[1]/1.75)));
    ctx.stroke();
  }
  for(const a of diagnostic().alerts){
    ctx.fillStyle='#ffb45e';ctx.fillRect(x(a.tick)-1,h*.8,2*devicePixelRatio,h*.2);
  }
  ctx.fillStyle='#eaffb1';ctx.fillRect(x(tick)-1,0,devicePixelRatio*1.5,h);
  $('traceKey').textContent=held.length?'Hold '+held[0]+'–'+held.at(-1):'No bearing samples';
}
$('trace').onclick=e=>{
  if(!loading)seek(Math.round(e.offsetX/$('trace').clientWidth*(ep.frames.length-1)));
};
$('toggle').onclick=()=>{
  $('variant').value=['native','surface','raw'].includes($('variant').value)?'engine':'native';draw();
};

const mm=v=>v==null?'—':(v*1000).toFixed(1);
function metrics(variant,geometry,ref,contacts){
  const active=selected(),frame=active.frames[tick],native=['native','raw','surface'].includes(variant),m=active.metrics;
  const original=ep.metrics,cmp=active.comparison,proof=diagnostic();
  const alerts=proof.alerts,warning=alerts.find(a=>a.tick===tick);
  const source=reference?.packet?.native;
  const linked=frame.players.some(p=>p.edits.some(e=>Array.isArray(e.basis)));
  $('trackLabel').dataset.fit=String(native);
  $('trackLabel').textContent=variant==='surface'?'SKIN STUDY  /  OFFSETS':variant==='raw'?'GUIDE ONLY  /  '+(source?'VIDEO':'SCRIPTED'):native?source?
    linked?'VIDEO GUIDE  /  FITTED':'PROCEDURAL FALLBACK  /  FITTED':
    'RIG TRANSFER  /  SCRIPTED':$('variant').selectedOptions[0].textContent.toUpperCase();
  $('donor').textContent=!native?'Same 60 Hz command tape':source?
    (source.sourceKind==='synthetic'?'Synthetic video':'Local guide')+' · '+reference.packet.clip_id+
    (reference.packet.nativeSource?' · fitted FK':'')+(reference.take?' · estimated depth':' · authored depth'):
    'Chelsea + Wrecking Ball → Chad + Dale · scripted control';
  $('toggle').textContent=native?'Show original':'Show transfer';
  $('metric').textContent='Boot depth  '+mm(original.support.penetrationM)+' → '+mm(m.support.penetrationM)+' mm';
  const gap=geometry.flatMap(g=>g.hands.map(h=>h.gap));
  const post=geometry.find(g=>g.post)?.post;
  const transfer=geometry[m.transfer.holder];
  const lead=transfer.leadProjection,margin=transfer.supportArea?.marginM;
  $('contactInfo').textContent='Sole L/R  '+geometry.map(g=>g.boots.map(b=>mm(b.y)).join('/')).join('  ·  ')+' mm\n'+
    (gap.length?'Sampled  '+gap.map(mm).join(' / ')+' mm':'No loaded grip sample')+
    (post?'\nAssumed '+post.side+' brace  '+mm(post.floorM)+' mm · palm skin':'')+
    (lead===null?'':'\nLead projection  '+(lead*100).toFixed(0)+'% · torso proxy')+
    (margin==null?'':'\nBoot hull  '+mm(Math.abs(margin))+' mm '+(margin<0?'outside':'inside'));
  $('meshInfo').dataset.warning=String(contacts.some(c=>c.intersection||c.volume.buried||c.volume.uncertain));
  $('meshInfo').textContent=contacts.map(h=>(h.slot?'Dale':'Chad')+' '+(h.side<0?'L':'R')+' • '+h.name+'  '+
    (h.intersection?'mesh crossing':mm(h.gap)+' mm')+
    (h.volume.buried?' · inside '+mm(h.volume.deepestM)+' mm':'')+
    (h.volume.uncertain?' · uncertain':'')).join('\n');
  const name=m.transfer.bearing,exact=active.surfaces.summary[name];
  const loadedMargin=t=>mm(t.marginM?.min);
  const stance=m.transfer.stance,unresolved=cmp.unresolved;
  const warningsAtTick=unresolved.handoffs.filter(a=>a.tick===tick);
  const angle=n=>n==null?'unknown':fmt(n)+' rad';
  const count=Object.values(unresolved.crossingPairs).reduce((sum,n)=>sum+n,0);
  $('compare').textContent='Original → '+(variant==='surface'?'skin study':variant==='raw'?'guide only':'rig transfer')+'\n'+
    'Peak '+name+' gap  '+mm(exact?.beforeMaxM)+' → '+mm(exact?.afterMaxM)+' mm\n'+
    'Crossings  '+exact?.beforeIntersections+' → '+exact?.afterIntersections+' / '+exact?.pairs+' hand samples\n'+
    (exact?'Inside skin  '+exact.volume.before.buried+' → '+exact.volume.after.buried+
      ' · '+exact.volume.after.missed+' without crossing\n':'')+
    'Min loaded margin  '+loadedMargin(original.transfer)+' → '+loadedMargin(m.transfer)+' mm\n'+
    (name==='waist'?'Planted drift  '+mm(stance.driftM?.max)+' mm · '+(stance.driftM?.samples??0)+'/'+m.transfer.loadedTicks.length+' ticks\n'+
      'Min sole separation axis  '+mm(stance.opposedSeparationM?.min)+' mm\n':'')+
    'Gait slide  '+mm(original.support.gait.peakSlide)+' → '+mm(m.support.gait.peakSlide)+' mm\n'+
    'Body jerk  '+cmp.jerkChangePct.body.toFixed(1)+'%  ·  Hands  '+cmp.jerkChangePct.hands.toFixed(1)+'%\n'+
    'Both ready  T '+ep.both+'  ·  '+m.guideActorTicks+' guided actor-ticks\n'+
    'Review · '+count+' crossing samples · '+unresolved.handoffs.length+' handoff warnings. Static support estimate.';
  $('warning').textContent=!['engine','raw','native','surface'].includes(variant)?'Comparison only':
    alerts.length?'Next warning · '+new Set(alerts.map(a=>a.tick)).size:'No flagged ticks';
  $('warning').disabled=!alerts.length;
  const actor=ref?.actors[Number($('actor').value)],j=Number($('joint').value);
  $('jointInfo').textContent=actor?[
    !actor.points[j]?'2D absent':source?.sourceKind==='synthetic'?'Synthetic projection':'2D '+actor.points[j].kind,
    actor.fill[j],actor.depth,'Support '+(actor.support?.mode??'unknown'),
    actor.points[j]?.confidence!=null?'Confidence '+Math.round(100*actor.points[j].confidence)+'%':'Confidence unavailable'
  ].join(' · '):'No linked observation. Pose supplied by the scripted control or native performance.';
  const projection=native&&source&&!interval.between()&&frame.projection;
  $('note').textContent=(warning?'T '+tick+' · '+warning.code+'. ':'')+
    (variant==='surface'&&cmp.surfaceFit?'Review hold · Wrist offsets up to '+mm(cmp.surfaceFit.maxWristM)+' mm. Original grip goals changed. ':
      native&&cmp.holds.length?'Review hold · '+cmp.holds.join(', ')+'. ':'')+
    (native&&warningsAtTick.length?warningsAtTick.map(w=>
      'Facing '+angle(w.facingChangeRad)+' · fitted turn '+angle(w.rigChangeRad)+'. ').join(''):'')+
    (projection?'Approx. image RMS '+fmt(projection.engineRmsPx)+' → '+fmt(projection.retargetRmsPx)+' px.':
    variant==='guided'?'Wrist-only image guide. Unverified depth.':
    'Flat mat assumption. No force or collision proof.');
}

function solveMovement(data){
  if(ep.reversal||ep.seat!==0||!ep.approach)throw Error('Choose the standard Slam with approach and seat zero.');
  base.cache.restore(neutral);
  return bakeMovement(data,base.actors,ep);
}

function presentMovement(data,motion,example){
  Object.assign(reference,{motion,example,cut:data.cut,notesSha:data.notes_sha256,previousRate:$('rate').value});
  $('seek').max=motion.length-1;
  $('rate').value='.5';tick=example?72:Math.min(88,motion.length-1);stage.reset();
  $('fitInfo').hidden=$('prior').hidden=$('exitExample').hidden=false;
  $('liftPhases').hidden=!example;$('saveFit').hidden=example;
  $('seek').setAttribute('aria-label','Comparison timeline');
  $('ring').setAttribute('aria-label',example?'Authored inverted lift on fitted wrestlers':'Estimated movement on 3D rigs, depth authored');
  document.body.classList.add('fitting',example?'showcase':reference.intake?'triptych':'derived');
  $('stage').classList.add('split');
  $('title').textContent=example?'The inverted lift':'Movement review · '+venues[reviewVenue].name;
  practiceAvailability();
}

async function openExample(){
  if(reference||practice.active()||loading||outage)return;
  play(false);
  if(ep.reversal||ep.seat!==0||!ep.approach){
    $('seat').value='0';$('approach').value='1';await build(false);
  }
  const data=showcaseTrack(),motion=solveMovement(data);
  reference={until:Infinity,notes:[]};
  presentMovement(data,motion,true);
  const url=new URL(location.href);url.searchParams.set('example','lift');history.replaceState(null,'',url);
  draw();
}
$('showcase').onclick=()=>openExample().catch(fail);
$('derived').onchange=async()=>{
  const file=$('derived').files[0],generation=sourceGeneration;
  $('derived').value='';$('dataError').textContent='';
  try{
    if(!file||file.size>4*1024*1024)throw Error('Choose a derived track up to 4 MiB.');
    const data=validateDerived(JSON.parse(await file.text()));
    if(generation!==sourceGeneration||reference||loading||practice.active())return;
    play(false);
    const motion=solveMovement(data);
    reference={until:Infinity,notes:[]};
    presentMovement(data,motion,false);draw();
  }catch(e){$('dataError').textContent=e.message;}
};
$('exitExample').onclick=()=>{
  play(false);clearReference();
  document.body.classList.remove('derived');
  const url=new URL(location.href);url.searchParams.delete('example');history.replaceState(null,'',url);
  draw();$('showcase').focus();
};
$('liftPhases').onclick=e=>{if(e.target.dataset.at)seek(Number(e.target.dataset.at));};
$('saveFit').onclick=()=>{
  if(!reference?.motion||reference.example||expire())return;
  const file={schema:'frwf2.movement.audit.v1',notes_sha256:reference.notesSha,venue:reviewVenue,
    training_eligible:false,runtime_promoted:false,rows:movementAudit(reference.motion,ep.demo)};
  if(reference.intake)Object.assign(file,{expires_at:reference.intake.expires_at,source_sha256:reference.intake.source_sha256});
  const url=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='movement-audit.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
};
function drawMovement(){
  const {sample,index,snapshot,players,geometry}=reference.motion[tick];
  const row=ep.frames[index],old=ep.demo.frames[index];
  const settings={angle:'fit',mesh:true,floor:true,reduced:true};
  if(reference.intake)syncVideo(null,speed());
  cache.restore(row.snapshot);
  stage.actors.forEach((a,i)=>applyPose(a,ep.demo.rigs[i],old.local[i]));
  stage.draw(row,ep,settings,old.players,[],null,old.geometry);
  const prior=$('prior'),ring=$('ring');
  if(prior.width!==ring.width||prior.height!==ring.height){prior.width=ring.width;prior.height=ring.height;}
  prior.getContext('2d').drawImage(ring,0,0);
  cache.restore(snapshot);
  stage.draw(row,ep,settings,players,[],null,geometry);
  const label=reference.example?'Authored example':sample.frame>=reference.cut?'Authored landing':'Estimated motion';
  $('seek').value=tick;
  $('seek').setAttribute('aria-valuetext',fmt(tick/60)+' seconds, '+label);
  $('phase').textContent='01   /   SCRIPTED';$('frame').textContent='T '+index;
  $('stamp').textContent='02   /   '+(reference.example?'INVERTED LIFT':'ESTIMATED FIT');
  $('clock').textContent=fmt(tick/60)+' / '+fmt(lastTick()/60)+' s';
  $('fitInfo').textContent=reference.example?'Synthetic demonstration   ·   60 Hz   ·   Review only':
    (reference.intake?'Original video in centre   ·   ':'')+label+'   ·   Depth authored   ·   Frame '+sample.frame;
  $('status').textContent='Review hold · scripted grip targets differ. Original gameplay retained.';
  for(const b of $('liftPhases').children)b.setAttribute('aria-pressed',Number(b.dataset.at)===tick);
}

let landing=null;
function clearLanding(){
  landing=null;
  $('landingStudy').checked=false;
  $('landingInfo').hidden=true;
  $('landingInfo').textContent='';
}
$('landingStudy').onchange=async()=>{
  if(!$('landingStudy').checked||!ep||loading||outage){clearLanding();draw();return;}
  play(false);lock(true);
  const id=sourceGeneration;
  const live=()=>id===sourceGeneration&&(!reference||now()<reference.until);
  try{
    $('variant').value='native';
    const result=await bake(landingStudy(ep,base,ep.track),'Solving the paired landing',live);
    if(!live())return;
    landing=result;
    $('landingInfo').hidden=false;
    if(!landing.frames[tick])tick=ep.beat;
  }catch(e){
    clearLanding();
    if(live()){$('landingInfo').textContent=e.message;$('landingInfo').hidden=false;}
  }finally{lock(false);draw();}
};
function draw(){
  if(loading||outage)return;
  if(practice.active()){practice.draw();return;}
  expire();
  if(reference?.motion){drawMovement();return;}
  const row=ep.frames[tick],settings={...view(),actor:Number($('actor').value)},variant=$('variant').value;
  if(landing){
    const frame=landing.frames[tick],d=frame?.diagnostics;
    settings.alternative=frame?.players;
    $('landingInfo').textContent=d?'Lavender · experimental response to the rig transfer. '+d.steps+
      ' substeps · '+d.ground+' ground and '+d.pair+' pair solver contacts · '+d.sweptThrough+
      ' swept warnings · '+fmt(1000*d.peakConstraintGapM)+' mm joint error. No damage effect.':
      'Landing comparison · T '+landing.totals.start+'–'+landing.totals.end;
  }
  const ref=sampleReference(reference?.packet,ep,tick);
  if(reference)syncVideo(ref,speed());
  cache.restore(row.snapshot);
  let players=row.players,geometry=row.geometry,rows=ep.frames;
  for(const [i,a] of stage.actors.entries())a.qualification=row.players[i].fit;
  if(['native','raw','surface'].includes(variant)){
    rows=selected().frames;
    const frame=rows[tick];
    stage.actors.forEach((a,i)=>applyPose(a,selected().rigs[i],frame.local[i]));
    players=frame.players;geometry=frame.geometry;
  }else if(variant!=='engine'){
    base.cache.restore(row.snapshot);
    base.actors.forEach((a,i)=>a.qualification=row.players[i].fit);
    players=evaluate(row,base.actors,variant,ref?.guide);
    geometry=measurePose(base.actors,base.probes,row,players);
    cache.restore(base.cache.save());
  }
  const fitted=['native','raw','surface','engine'].includes(variant);
  const sample=interval.draw(ep,base,rows,tick,!!reference,fitted&&!landing);
  const contacts=sample?.contacts??(fitted?selected().surfaces.frames[tick].map(r=>variant!=='engine'?r.hit:r.old):[]);
  if(sample){
    if(sample.quarter){
      stage.actors.forEach((a,i)=>applyPose(a,base.rigs[i],sample.local[i]));
      players=sample.players;
      geometry=sample.geometry;
    }
    settings.inspect=true;
    settings.handOwner=sample.slot;
    if(reference)noteState();
  }
  const trail=rows.slice(Math.max(0,tick-30),tick+1).map(r=>r.players);
  if(sample?.quarter){trail.shift();trail.push(players);}
  stage.draw(row,ep,settings,players,trail,ref,geometry,contacts);
  trace(rows);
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
  metrics(variant,geometry,ref,contacts);
  if(sample?.quarter){
    const t=tick+sample.quarter/4;
    $('frame').textContent='T '+t;
    $('clock').textContent=(t/60).toFixed(4)+' s';
    $('stamp').textContent='INTERPOLATED · '+sample.quarter+'/4';
    $('trackLabel').textContent+=' · EVENTS T '+tick;
  }
}
const lastTick=()=>reference?.motion?reference.motion.length-1:ep.frames.length-1;
function seek(t,quarter=0){
  play(false);
  if(loading)return;
  tick=Math.max(0,Math.min(lastTick(),t));
  interval.select(quarter);
  draw();
}
function animate(at){
  if(practice.active()){
    practice.frame(at);
    requestAnimationFrame(animate);return;
  }
  if(!loading && playing){
    // A stalled decoder must not show marks from a later frame over old pixels.
    if((reference?.packet||reference?.intake)&&!$('source').hidden&&video.seeking){
      last=at;requestAnimationFrame(animate);return;
    }
    const elapsed=Math.min(100,at-last);last=at;partial+=elapsed*.06;
    const before=tick;
    while(partial>=1/speed()){
      partial-=1/speed();
      if(tick<lastTick())tick++;
      else if($('loop').checked)tick=0;
      else {play(false);break;}
    }
    if(before!==tick||!playing)draw();
  }
  requestAnimationFrame(animate);
}
$('warning').onclick=()=>{
  const {alerts}=diagnostic();
  seek((alerts.find(x=>x.tick>tick)??alerts[0]).tick);
};
$('play').onclick=()=>{if(tick===lastTick())seek(0);play(!playing);};
$('prev').onclick=()=>seek(tick-1);$('next').onclick=()=>seek(tick+1);
$('seek').oninput=e=>seek(Number(e.target.value));
$('zoomIn').onclick=()=>stage?.zoom(.85);$('zoomOut').onclick=()=>stage?.zoom(1/.85);
$('reset').onclick=()=>{stage?.reset();draw();};
$('variant').oninput=()=>chooseTrack().catch(fail);
for(const id of ['actor','joint','mesh','floor','bones','trails','support','contact','angle','reduced','rate','points','residuals','layout','opacity','offset','window'])
  $(id).oninput=draw;
for(const id of ['slam','reverse','seat','approach']){
  const change=()=>{if(!loading)build(id==='reverse'||id!=='slam'&&ep.reversal).catch(fail);};
  if(id==='seat'||id==='approach')$(id).onchange=change;else $(id).onclick=change;
}
document.onkeydown=e=>{
  if(practice.active()){
    if(!outage&&!e.ctrlKey&&!e.metaKey&&!e.altKey)practice.key(e);
    return;
  }
  if(loading||$('dialog').open||['INPUT','SELECT','BUTTON'].includes(e.target.tagName))return;
  const key={Space:'play',ArrowRight:'next',ArrowLeft:'prev'}[e.code];
  if(key){e.preventDefault();$(key).click();}
};
$('openSource').onclick=()=>{play(false);$('error').textContent='';$('dialog').showModal();};
$('packet').onchange=()=>{$('expiryRow').hidden=!!$('packet').files.length;$('expiry').required=!$('expiryRow').hidden;};
$('cancel').onclick=()=>$('dialog').close();
$('dialog').onclose=()=>{
  if(!reference){
    clearReference('Reference canceled.');
    if(ep?.demo){lock(false);draw();}
  }
  $('attach').disabled=false;
  $('import').reset();$('packet').onchange();
};
$('clear').onclick=()=>{clearReference();draw();};
$('import').onsubmit=event=>{
  event.preventDefault();
  if($('attach').disabled||reference||loading)return;
  attach($('videoFile').files[0],$('packet').files[0]);
};
$('sampleTake').onclick=async()=>{
  if(!canSample||loading||ep.reversal||reference||outage||practice.active())return;
  play(false);lock(true);
  $('sampleError').textContent='';
  const generation=++sourceGeneration;
  try{
    const {makeSample}=await import('./browser-calibration.js');
    const sample=await makeSample(ep,revision,(step,n,total)=>{
      if(generation!==sourceGeneration||outage)throw Error('Sample canceled.');
      $('loading').textContent=step+' · '+Math.round(100*n/total)+'%';
    },{renderRigs:$('sampleRigs').checked});
    if(generation!==sourceGeneration||outage)throw Error('Sample canceled.');
    await attach(sample.video,null,sample);
  }catch(e){
    $('sampleError').textContent=e.message;lock(false);
  }
};
function downloadSample(motion){
  if(expire()||!reference?.sample)return;
  const {video,artifact}=reference.sample;
  const url=URL.createObjectURL(motion?new Blob([artifact]):video);
  const a=document.createElement('a');a.href=url;a.download='paired-sample.'+(motion?'frwm':'webm');
  a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
$('saveFilm').onclick=()=>downloadSample(false);
$('saveMotion').onclick=()=>downloadSample(true);
async function attach(file,json,sample=null){
  $('attach').disabled=true;
  const generation=++sourceGeneration;
  let url=null;
  try{
    if(!file||file.size>512*1024*1024||json?.size>32*1024*1024||!sample&&!$('authorized').checked)
      throw Error('Check authorization and file size (512 MiB video, 32 MiB packet).');
    let packet=sample?inspectionPacket(sample.take):null,intake=null,movement=null,take=sample?.take??null;
    if(json){
      const binary=/\.frwm$/i.test(json.name);
      if(binary&&(json.size>maximumTakeBytes||file.size>128*1024*1024))throw Error('Compiled file or video exceeds the motion budget.');
      const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
      const data=binary?null:JSON.parse(await json.text());
      if(binary){
        take=await decodeTake(new Uint8Array(await json.arrayBuffer()),{source:hash,now:now()});
        if(ep.reversal||ep.seat!==take.header.seat||ep.approach!==take.header.approach)
          throw Error('Select the matching Slam, initiator and opening first.');
        packet=inspectionPacket(take);
      }
      else if(data?.schema==='frwf2.dockyard.intake.v1')intake=validateIntake(data,hash,now());
      else if(data?.schema==='frwf2.movement.review.v1'){
        intake=validateMovement(data,hash,now());movement=data;
      }
      else packet=validatePacket(data,hash,now());
    }
    const deadline=packet||intake?Date.parse((packet??intake).expires_at):new Date($('expiry').value).getTime();
    if(!Number.isFinite(deadline)||deadline<=now())throw Error('Evidence has expired or has no original deadline.');
    if(sourceGeneration!==generation)return;
    url=URL.createObjectURL(file);
    await new Promise((resolve,reject)=>{
      const finish=error=>{
        clearTimeout(timer);video.onloadedmetadata=null;video.onerror=null;
        pendingMetadata=null;
        if(error)reject(error);else resolve();
      };
      pendingMetadata=()=>finish(Error('Reference canceled.'));
      const timer=setTimeout(()=>finish(Error('Timed out reading local media.')),15000);
      video.onloadedmetadata=()=>finish();
      video.onerror=()=>finish(Error('This browser cannot decode the video.'));
      video.src=url;
    });
    if(sourceGeneration!==generation||deadline<=now()||!Number.isFinite(video.duration))throw Error('Source unavailable.');
    if(intake&&intake.pts_s.at(-1)-intake.pts_s[0]>=video.duration+.001)throw Error('Video clock mismatch.');
    if((packet||intake)&&!displayMatches(packet??intake,video.videoWidth,video.videoHeight))
      throw Error('Decoded display size differs from the reference.');
    if(take&&take.guide.frames.some(f=>f&&f.time>=video.duration+.001))throw Error('Video clock mismatch.');
    if(packet?.native){
      const guide=take?.guide??videoGuide(ep,packet);
      if(!guide)throw Error('Choose the matching route, seat and opening first.');
      lock(true);
      const live=()=>generation===sourceGeneration&&deadline>now();
      const raw=await bake(fitTrack(ep,base,guide,{correct:false}),'Applying the reviewed guide',live);
      const track=await bake(fitTrack(ep,base,guide),'Checking the corrected take',live);
      if(!track.metrics.guideActorTicks)throw Error('No usable joint directions.');
      clearLanding();
      ep.raw=raw;ep.track=track;ep.guide=guide;ep.study=null;
      $('variant').value='native';
    }
    if(generation!==sourceGeneration||deadline<=now()||!sample&&!$('dialog').open)throw Error('Source unavailable.');
    const motion=movement?solveMovement(movement):null;
    if(now()>=deadline)throw Error('Expired during solve');
    reference={packet,intake,take,sample,until:deadline,notes:[]};
    $('sampleFiles').hidden=!sample;
    if(take)review.bind(take,ep,ep.track,reviewVenue);
    $('windowRow').hidden=!intake?.windows.length;
    for(const w of intake?.windows??[])$('window').add(new Option(w.id+' · '+(intake.pts_s[w.marker]-intake.pts_s[0]).toFixed(2)+' s',w.id));
    $('guided').disabled=!packet||packet.clip_id==='G02'||packet.quality?.status!=='structural review only';$('offsetRow').hidden=!!packet||!!intake?.windows.length;
    $('offset').value=String(ep.beat/60);$('layout').value=intake||take?'split':'overlay';
    if(motion){
      $('window').value=movement.window;
      presentMovement(movement,motion,false);
    }
    $('reference').hidden=false;$('openSource').hidden=true;
    lock(false);
    if(sample){$('attach').disabled=false;stage.reset();}else $('dialog').close();
    draw();
  }catch(err){
    if(url)URL.revokeObjectURL(url);
    if(sourceGeneration!==generation)return;
    $('attach').disabled=false;
    if(!reference){
      video.pause();video.removeAttribute('src');video.load();
      ep.raw=ep.demoRaw;ep.track=ep.demo;ep.guide=ep.demoGuide;ep.study=null;lock(false);draw();
    }
    $(sample?'sampleError':'error').textContent=err.message;
  }
}
setInterval(()=>{if(expire())draw();},500);
document.addEventListener('visibilitychange',()=>{if(document.hidden){play(false);practice.pause();}else draw();});
window.addEventListener('pagehide',()=>{if(practice.active())practice.leave();play(false);clearReference();if(ep?.demo){lock(false);draw();}});
// A browser may never restore a lost context. Replace just the render
// surface after a timeout, keeping the fitted take, private source and tick.
function watchGraphics(canvas){
  function resume(){
    if(outage!==canvas)return;
    outage=null;
    lock(loading);
    if(!loading)draw();
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    if(canvas!==$('ring')||outage)return;
    practice.pause();outage=canvas;play(false);lock(loading);
    $('loading').textContent='Restoring graphics…';
    setTimeout(async()=>{
      if(outage!==canvas||canvas!==$('ring')||!stage)return;
      try{
        canvas.removeEventListener('webglcontextrestored',resume);
        const replacement=canvas.cloneNode(false);
        canvas.replaceWith(replacement);
        watchGraphics(replacement);
        const fresh=await createStage(replacement,ep.options.ids,venues[reviewVenue]);
        const next=rigCache(fresh.actors);
        if(next.shape!==cache.shape)throw Error('Restored render rig differs');
        stage.release();
        stage=fresh;cache=next;
        resume();
      }catch(error){fail(error);}
    },1600);
  });
  canvas.addEventListener('webglcontextrestored',resume);
}
watchGraphics($('ring'));
new ResizeObserver(()=>draw()).observe($('world'));
requestAnimationFrame(animate);
build(false).then(()=>{
  if(requestedReplay.get('example')==='lift')return openExample();
}).catch(fail);
}
