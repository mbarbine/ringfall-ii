// tools/dockyard/replay-viewer.js
// A retained bout has a separate viewer so a failed real-tape request can
// never silently show the scripted Dockyard demonstration.
import {ArenaRuntime,disposeArena} from '../../src/arena-runtime.js';
import {createReplayLibrary,indexedReplayStore} from '../../src/replay-library.js';
import {loadMotionLabReplay,MOTION_REPLAY_WINDOW_TICKS} from '../../src/motion-lab-replay.js';
import {currentRules,venues,fighters} from '../../src/league.js';
import {advanceReview,exchangeChapters,exchangeTempo} from './replay-tempo.js';
import './replay-style.css';

const $=id=>document.getElementById(id);
const clock=tick=>Math.floor(tick/3600)+':'+String(Math.floor(tick/60)%60).padStart(2,'0');
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));

export async function openRecordedBout(id){
  document.body.classList.add('replay-review');
  document.body.innerHTML=`
    <header><div class="brand"><i>FRWF<span>2</span></i><b>Motion Lab</b></div>
      <nav class="controls"><a href="/">Match desk</a><a href="/motion-lab">Scripted lab</a></nav></header>
    <main><section class="workspace">
      <div class="title"><div><small>YOUR RECORDED BOUT</small><h1 id="bout-title">Checking the recording</h1></div></div>
      <div class="screen"><div id="bout-stage"><canvas id="bout-canvas" aria-label="Recorded bout motion review"></canvas>
        <div id="bout-status" role="status">Loading this browser’s recording…</div></div>
        <div class="cameras"><label>Camera <select id="bout-camera"></select></label>
          <label><input id="bout-reduced" type="checkbox"> Reduce motion</label>
          <label><input id="bout-blood" type="checkbox"> Blood effects</label></div></div>
      <section class="transport" aria-label="Recorded bout playback">
        <div class="controls"><button id="bout-back" disabled aria-label="Previous recorded tick">❮</button>
          <button id="bout-play" class="primary" disabled>Play</button>
          <button id="bout-next" disabled aria-label="Next recorded tick">❯</button>
          <output id="bout-time" aria-live="off">—</output><span class="spacer"></span>
          <label>Speed <select id="bout-rate" disabled><option value="1">1×</option><option value=".5">½×</option>
            <option value=".25">¼×</option><option value=".125">⅛×</option>
            <option id="bout-auto" value="exchanges">Slow exchanges</option></select></label>
          <span id="bout-tempo" hidden></span></div>
        <input id="bout-seek" aria-label="Recorded match tick" type="range" min="0" max="1" value="0" disabled>
        <div class="controls"><button id="bout-earlier" disabled>Earlier window</button><button id="bout-later" disabled>Later window</button>
          <label>Jump to <select id="bout-events" disabled><option>Checking events…</option></select></label></div>
        <p id="bout-window">Review windows hold up to six seconds of the original match.</p>
      </section>
      <footer>The bout is reconstructed from its recorded inputs, with its recorded fighters and venue. Motion uses the current renderer; this is not captured video.</footer>
    </section><aside>
      <section id="bout-detail" hidden aria-label="Exchange detail">
        <div class="controls"><small id="bout-count"></small><span class="spacer"></span>
          <button id="bout-prev-exchange" aria-label="Previous exchange">❮</button>
          <button id="bout-next-exchange" aria-label="Next exchange">❯</button></div>
        <h2 id="bout-move"></h2><p id="bout-pair"></p>
        <div id="bout-phases" class="controls" role="group" aria-label="Go to recorded tick"></div>
        <p id="bout-distance"></p>
        <p id="bout-hint">Choose Slow exchanges to ease down to ¼× around each outcome.</p>
      </section>
      <section><small>RECORDING CHECK</small><p id="bout-verification">Checking the opening, every command and the final result.</p>
        <p id="bout-result"></p><p id="bout-venue"></p><p id="bout-expiry"></p></section>
      <section><small>ACTUAL MATCH EVENTS</small><p>These events come from the verified match. Select an event to inspect its movement.</p>
        <ol id="bout-event-list" class="bout-event-list"></ol></section>
      <section><small>PRACTICE THE RESPONSE</small><p>Rehearse the reversal with ordinary match controls.</p>
        <a class="bout-practice" href="/?gym=motion-lab">Play Save the Slam →</a></section>
    </aside></main>`;
  const canvas=$('bout-canvas'),runtime=new ArenaRuntime(canvas);
  const buttons=['bout-back','bout-play','bout-next','bout-seek','bout-earlier','bout-later','bout-events','bout-rate'];
  let review=null,details=null,clip=null,arena=null,tick=0,playing=false,loading=true,closed=false;
  let generation=0,last=null,credit=0,animation=null,expiryTimer=null,current=null;
  let exchanges=[],selected=-1,tempo=null,names=[];
  const reduced=$('bout-reduced'),speed=$('bout-rate');
  reduced.checked=matchMedia('(prefers-reduced-motion: reduce)').matches;
  for(const [value,label] of [[1,'Side'],[2,'Reverse side'],[3,'High'],[4,'Close detail']])
    $('bout-camera').add(new Option(label,String(value)));
  $('bout-camera').value='1';
  const setPlaying=value=>{playing=value;last=null;credit=0;$('bout-play').textContent=value?'Pause':'Play';};
  function setSpeed(){
    $('bout-auto').disabled=reduced.checked;
    if(reduced.checked&&speed.value==='exchanges')speed.value='1';
    $('bout-hint').hidden=reduced.checked||speed.value==='exchanges';
    $('bout-tempo').hidden=speed.value!=='exchanges';
    last=null;credit=0;
    if(tempo&&!loading)showRate(advanceReview(tempo,tick,0,0,speed.value,reduced.checked).rate);
  }
  function showRate(rate){
    if(speed.value!=='exchanges')return;
    const label=rate.toFixed(2)+'×';
    if($('bout-tempo').textContent!==label)$('bout-tempo').textContent=label;
  }
  function showExchange(index){
    if(index<0||index===selected)return;
    const row=exchanges[index];
    selected=index;
    $('bout-count').textContent='EXCHANGE '+(index+1)+' / '+exchanges.length;
    $('bout-prev-exchange').disabled=index===0;
    $('bout-next-exchange').disabled=index===exchanges.length-1;
    $('bout-move').textContent=[row.label,row.outcome,row.zone].filter(Boolean).join(' · ');
    $('bout-pair').textContent=[row.attacker,row.defender].map(i=>'P'+(i+1)+' '+names[i]).join(' → ');
    const metrics=[];
    if(Number.isFinite(row.rangeM))metrics.push(row.rangeM.toFixed(2)+' m apart');
    if(Number.isFinite(row.closingMps))metrics.push((row.closingMps<0?'opening':'closing')+' at '+Math.abs(row.closingMps).toFixed(2)+' m/s');
    $('bout-distance').textContent=metrics.length?'Fighter centers at tick '+(row.tick-1)+' · '+metrics.join(' · '):'';
    $('bout-phases').replaceChildren(...exchangeChapters(row,clip).map(([phase,at])=>{
      const button=document.createElement('button');
      button.textContent=phase+' · '+at;
      button.dataset.tick=at;
      button.onclick=()=>seek(at,index).catch(fail);
      return button;
    }));
  }
  function lock(message){
    loading=true;setPlaying(false);
    $('bout-detail').setAttribute('aria-busy','true');
    for(const name of buttons)$(name).disabled=true;
    $('bout-status').hidden=false;$('bout-status').textContent=message;
  }
  function unlock(){
    loading=false;$('bout-status').hidden=true;
    $('bout-detail').hidden=!exchanges.length;
    $('bout-detail').removeAttribute('aria-busy');
    for(const name of buttons)$(name).disabled=false;
    $('bout-earlier').disabled=clip.start===0;
    $('bout-later').disabled=clip.end===details.through;
    $('bout-back').disabled=tick===clip.start;
    $('bout-next').disabled=tick===clip.end;
  }
  function fail(error){
    if(closed)return;
    stop();canvas.hidden=true;
    lock(error?.message||'This recorded bout could not be verified.');
    $('bout-verification').textContent='Review unavailable. No demonstration has been substituted.';
  }
  function draw(frame,index){
    review.check();clip.check();
    current=frame;tick=frame.tick;
    arena.draw(frame,1/60,{type:'motion-review',slot:0,target:1,t:frame.tick,
      axis:0,reviewAngle:Number($('bout-camera').value),freeze:!playing});
    $('bout-time').textContent=clock(tick)+' · Tick '+tick+' / '+details.through;
    $('bout-seek').value=tick;
    $('bout-back').disabled=tick===clip.start;
    $('bout-next').disabled=tick===clip.end;
    if(index!==undefined)showExchange(index);
    for(const button of $('bout-phases').children){
      if(Number(button.dataset.tick)===tick)button.setAttribute('aria-current','time');
      else button.removeAttribute('aria-current');
    }
    if(!playing)showRate(advanceReview(tempo,tick,0,0,speed.value,reduced.checked).rate);
  }
  async function pose(target,token,index){
    await arena.setCard(details.options.ids,details.options.venue,details.options.designs);
    if(closed||token!==generation)return false;
    arena.blood=$('bout-blood').checked;
    arena.configure('cinema',reduced.checked);
    for(let at=clip.preRollStart;at<target;at++){
      review.check();
      if(closed||token!==generation)return false;
      arena.poseOnDeck(clip.frame(at));
      if((at-clip.preRollStart)%8===7)await nextFrame();
    }
    if(closed||token!==generation)return false;
    arena.snap=true;arena.poseTick=null;
    draw(clip.frame(target),index);
    return true;
  }
  async function seek(target,index){
    if(loading||closed||!clip)return;
    target=Math.max(clip.start,Math.min(clip.end,Math.round(target)));
    setPlaying(false);
    if(index===undefined&&exchanges.length){
      const closest=exchanges.findLastIndex(row=>row.tick<=target);
      index=Math.max(0,closest);
    }
    if(target===tick||target===tick+1){draw(clip.frame(target),index);return;}
    const token=++generation;
    lock('Rebuilding the selected moment…');
    if(await pose(target,token,index))unlock();
  }
  function eventList(){
    const rows=clip.events();
    const labels=new Map(rows.map(event=>[event.n,event.label]));
    exchanges=clip.exchanges().filter(row=>row.tick>=clip.start&&row.tick<=clip.end)
      .map(row=>({...row,label:labels.get(row.serial)||row.move||row.family}));
    tempo=exchangeTempo(clip,exchanges);
    selected=-1;
    $('bout-phases').replaceChildren();
    if(exchanges.length)showExchange(0);
    $('bout-event-list').replaceChildren(...rows.map(event=>{
      const item=document.createElement('li'),button=document.createElement('button');
      const outcome=event.outcome?' · '+event.outcome:'';
      button.textContent='Tick '+event.t+' · '+event.label+outcome;
      const index=exchanges.findIndex(row=>row.serial===event.n);
      button.onclick=()=>seek(event.t,index<0?undefined:index).catch(fail);
      item.append(button);return item;
    }));
    if(!rows.length){const item=document.createElement('li');item.textContent='No resolved match event in this clip.';$('bout-event-list').append(item);}
  }
  async function prepare(start){
    if(closed||!review)return;
    const token=++generation;
    $('bout-detail').hidden=true;
    lock('Verifying the recorded bout…');
    const chosen=await review.prepare(start,{active:()=>!closed&&token===generation,
      yieldWork:nextFrame,onProgress:progress=>{
        if(token===generation)$('bout-status').textContent='Verifying the recorded bout · '+Math.round(progress.tick/progress.through*100)+'%';
      }});
    if(!chosen||closed||token!==generation)return;
    clip=chosen;
    $('bout-seek').min=clip.start;$('bout-seek').max=clip.end;
    $('bout-window').textContent='Window '+clock(clip.start)+'–'+clock(clip.end)+' · Original match ticks '+clip.start+'–'+clip.end;
    const menu=$('bout-events');menu.replaceChildren(new Option('Start of match','0'));
    for(const mark of clip.highlights())menu.add(new Option(clock(mark.tick)+' · '+mark.label,String(Math.max(0,mark.start))));
    menu.add(new Option('Finish · '+details.result.method,String(Math.max(0,details.through-MOTION_REPLAY_WINDOW_TICKS))));
    if(![...menu.options].some(option=>option.value===String(start)))
      menu.add(new Option('Current window · '+clock(start),String(start)));
    menu.value=String(start);
    eventList();
    $('bout-status').textContent='Preparing the recorded fighters…';
    if(!arena){
      const loaded=await runtime.get(details.rules,'cinema');
      if(closed){disposeArena(loaded);return;}
      arena=loaded;
      if(token!==generation)return;
    }
    if(await pose(clip.start,token)){
      $('bout-verification').textContent='Verified · Opening, command sequence and final result match the recording.';
      unlock();
    }
  }
  function animate(at){
    if(closed)return;
    try{
      if(review)review.check();
      if(playing&&!loading&&clip){
        const next=advanceReview(tempo,tick,credit,last===null?0:at-last,speed.value,reduced.checked);
        last=at;credit=next.credit;showRate(next.rate);
        if(next.tick>tick){
          for(let n=tick+1;n<next.tick;n++)arena.poseOnDeck(clip.frame(n));
          const resolved=exchanges.findLastIndex(row=>row.tick>tick&&row.tick<=next.tick);
          draw(clip.frame(next.tick),resolved);
        }
        if(tick>=clip.end)setPlaying(false);
      }
    }catch(error){fail(error);}
    if(!closed)animation=requestAnimationFrame(animate);
  }
  function stop(){
    closed=true;generation++;setPlaying(false);review?.close();review=null;clip=current=details=tempo=null;
    names=[];exchanges=[];selected=-1;
    $('bout-detail').hidden=true;
    $('bout-phases').replaceChildren();$('bout-event-list').replaceChildren();
    for(const name of ['bout-count','bout-move','bout-pair','bout-distance'])$(name).textContent='';
    cancelAnimationFrame(animation);clearTimeout(expiryTimer);disposeArena(arena);arena=null;
  }
  $('bout-play').onclick=()=>{
    if(loading||!clip)return;
    if(tick===clip.end){seek(clip.start).then(()=>{if(!closed&&!loading)setPlaying(true);}).catch(fail);return;}
    setPlaying(!playing);
  };
  $('bout-back').onclick=()=>seek(tick-1).catch(fail);
  $('bout-next').onclick=()=>seek(tick+1).catch(fail);
  $('bout-seek').onchange=event=>seek(Number(event.currentTarget.value)).catch(fail);
  $('bout-earlier').onclick=()=>prepare(Math.max(0,clip.start-MOTION_REPLAY_WINDOW_TICKS)).catch(fail);
  $('bout-later').onclick=()=>prepare(Math.min(details.through,clip.end)).catch(fail);
  $('bout-events').onchange=event=>prepare(Number(event.currentTarget.value)).catch(fail);
  function jump(index){
    if(exchanges[index])seek(exchanges[index].tick,index).catch(fail);
  }
  $('bout-prev-exchange').onclick=()=>jump(selected-1);
  $('bout-next-exchange').onclick=()=>jump(selected+1);
  speed.onchange=setSpeed;
  setSpeed();
  for(const name of ['bout-camera','bout-reduced','bout-blood'])$(name).onchange=()=>{
    if(name==='bout-reduced')setSpeed();
    if(!arena||!current||loading)return;
    try{
      arena.blood=$('bout-blood').checked;
      arena.configure('cinema',reduced.checked);arena.snap=true;arena.poseTick=null;draw(current);
    }catch(error){fail(error);}
  };
  document.addEventListener('visibilitychange',()=>{
    setPlaying(false);
    if(!closed&&review)try{review.check();}catch(error){fail(error);}
  });
  window.addEventListener('pagehide',stop,{once:true});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();fail(Error('Graphics were interrupted. Reload this recorded bout to review it again.'));});
  try{
    const library=createReplayLibrary({store:indexedReplayStore(window.indexedDB),maxRules:currentRules});
    review=await loadMotionLabReplay(library,id);
    if(closed){review.close();return;}
    details=review.details();
    names=details.options.ids.map((fighter,slot)=>details.options.designs?.[slot]?.name||fighters[fighter]?.name||fighter);
    $('bout-title').textContent=names.join(' vs ');
    document.title=names.join(' vs ')+' · Motion Lab';
    $('bout-result').textContent=(details.result.winner===null?'Draw':names[details.result.winner]+' won')+' · '+details.result.method+' · '+clock(details.through);
    $('bout-venue').textContent='Recorded venue · '+(venues[details.options.venue]?.name??details.options.venue);
    $('bout-expiry').textContent='Available until '+new Date(details.expiresAt).toLocaleString()+'. Nothing is uploaded.';
    expiryTimer=setTimeout(()=>fail(Error('Replay retention has expired.')),Math.max(0,details.expiresAt-Date.now()));
    animation=requestAnimationFrame(animate);
    await prepare(0);
  }catch(error){fail(error);}
}

