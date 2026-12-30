// Local interactive branch of the same paired exchange. The scratch actors
// own chronological pose history. The shared stage displays snapshots only.
// The input, alternative and score never leave this module or enter storage.
import {loadActor} from '../../src/actors.js';
import {highlightFrame} from '../../src/highlight-desk.js';
import {audit,bakeFrame,rigCache} from './fit.js';
import {scenario,beginTrial,contrast,fittedDifference,lastAge} from './decision.js';
import {matchPractice} from '../../src/motion-lab-matching.js';
import {applyPose} from './native.js';

const $=id=>document.getElementById(id),label=(id,text)=>{
  if($(id).textContent!==text)$(id).textContent=text;
};
const nextFrame=()=>new Promise(requestAnimationFrame);
const fighter=['Chad','Dale'];
const outcome=ep=>ep.reversal?'Reversal':'Slam';
const pad=n=>String(n).padStart(2,'0');
const ids=['chad','dale'];
const menu=['drillTitle','drillHud','drillDeck','lesson'];
const firstShot={live:true};

async function recording(getTake,now){
  const actors=[];
  try{
    for(const id of ids){
      const a=await loadActor(id);
      a.qualification={};
      actors.push(a);
    }
    const cache=rigCache(actors);
    let tick=0,previous,diverged=false;
    return {record(row){
      if(row.match.tick!==tick++)throw Error('Missing chronological pose');
      row.players=bakeFrame(row,actors);
      row.snapshot=cache.save();
      const take=getTake();
      if(take&&!diverged){
        const sample=matchPractice([take],row,previous,now());
        // Once a command branches out of the take, never graft a later
        // matching pose onto the new outcome or recovery.
        if(!sample)diverged=true;
        else {
          row.players=sample.frame.players;
          row.transfer=sample;
        }
        previous=row.players;
      }
    },release:()=>actors.splice(0).forEach(a=>a.release())};
  }catch(e){
    actors.forEach(a=>a.release());
    throw e;
  }
}

function facts(entries){
  $('facts').replaceChildren(...entries.map(([key,value])=>{
    const row=document.createElement('div'),k=document.createElement('dt'),v=document.createElement('dd');
    k.textContent=key;v.textContent=value;
    row.append(k,v);
    return row;
  }));
}

function summary(ep,{sweep,fork,result,other,alternative,difference,warnings},inspect){
  const {age,receipt,deltaTicks,closest}=result;
  const n=Math.abs(deltaTicks);
  label('scoreLabel','01  /  YOUR RESULT');
  label('result',ep.reversal?'You reversed it':age===null?'No counter':n+' tick'+(n===1?'':'s')+(deltaTicks<0?' early':' late'));
  const next=ep.reversal?'Your grab interrupted the queued Slam.':
    (age===null?'No response reached the grip. ':'The game read '+(receipt?.reason??'the input')+'. ')+
    'Try tick '+closest+' after the tie-up.';
  label('explain',next+' This opening allowed a reversal on ticks '+sweep.openings[0]+'–'+sweep.openings.at(-1)+'.');
  const tickLabel=t=>'T '+t;
  facts([['Tie-up',tickLabel(sweep.start)],['Your input',age===null?'None':tickLabel(result.press)+' / +'+age],
    ['Input receipt',receipt?receipt.status+' · '+receipt.reason:'—'],
    [outcome(ep),tickLabel(ep.beat)],['Control returns',tickLabel(result.returnToControl)]]);
  $('sweep').replaceChildren(...sweep.trials.slice(1).map(r=>{
    const bar=document.createElement('span');
    if(r.outcome==='reversal')bar.classList.add('win');
    if(r.age===age)bar.classList.add('pressed');
    if(r.age===alternative.age)bar.classList.add('alt');
    bar.title='Tick +'+r.age+' · '+r.outcome;
    return bar;
  }));
  $('windowChart').hidden=false;
  label('mine','You · '+outcome(ep));
  label('other','Other · '+outcome(other));
  const change=fork.change==='omit'?'Omit your grab':fork.change==='retime'?
    'Move your grab to tick '+fork.alternative:'Add a grab at tick '+fork.alternative;
  const sameResult=ep.reversal===other.reversal;
  const message=sameResult?' and the result stays a ':' and the result becomes a ';
  label('contrast',change+message+outcome(other).toLowerCase()+
    '. Both takes have the same attacker inputs and identical game states through tick '+fork.commonThrough+'.');
  const choices=[null,...sweep.trials.slice(1).map(x=>x.age)].filter(t=>t!==age);
  $('branchAge').replaceChildren(...choices.map(t=>{
    const option=document.createElement('option');
    option.value=String(t??0);
    option.textContent=t===null?'No grab':'Grab +'+t+' tick'+(t===1?'':'s');
    option.selected=t===alternative.age;
    return option;
  }));
  $('tryBranch').disabled=true;
  const input=alternative.age===null?'No grab':'+'+alternative.age+' · '+(alternative.receipt?.reason??'No receipt');
  label('branchReceipt',input+' · T '+other.beat+' · Ready T '+alternative.returnToControl);
  const first=difference.first.flatMap((v,i)=>v?[{...v,name:fighter[i]}]:[]).sort((a,b)=>a.tick-b.tick);
  const detected=first[0];
  const part=detected?.joint.replace(/[A-Z]/g,x=>' '+x.toLowerCase());
  label('firstDelta',detected?
    'First 1 cm change among seven markers per rig · '+detected.name+' · '+part+' at T '+detected.tick+
      ' (+'+detected.delayTicks+' ticks from input change).':
    'No 1 cm difference among seven markers per rig from T '+difference.start+' to '+difference.end+'.');
  $('toChange').hidden=!detected;
  $('toChange').onclick=detected?()=>inspect(1,detected.tick,detected.name+' · '+part+' · ≥ 1 cm'):null;
  let warningIndex=0;
  $('toAlert').hidden=!warnings.length;
  label('toAlert',warnings.length?'Check poses · '+warnings.length:'');
  label('alertSummary','');
  $('toAlert').onclick=warnings.length?()=>{
    const item=warnings[warningIndex];
    const which=item.tick<=fork.commonThrough?'both takes':item.index?'alternative':'your take';
    inspect(item.index,item.tick,'Check '+fighter[item.slot]+' · '+item.bone.replace(/[A-Z]/g,x=>' '+x.toLowerCase()));
    label('alertSummary',(warningIndex+1)+' / '+warnings.length+' · Suspected snap · '+which+
      ' at T '+item.tick+' · '+fighter[item.slot]+' · '+item.from.mode+' → '+item.to.mode+
      ' · '+item.bone.replace(/[A-Z]/g,x=>' '+x.toLowerCase())+'.');
    warningIndex=(warningIndex+1)%warnings.length;
  }:null;
  label('fork','Lavender shows the other pose at the same tick. It ends when that take ends.');
}

export function practiceController({getStage,getCache,available,returnToReview,getTake=()=>null,now=Date.now}){
  let state='closed',round=0,wins=0,played=0,generation=0,trial=null,card=null,writer=null;
  let pair=null,index=0,tick=0,elapsed=0,last=null,rolling=false,readyAt=0;
  let inspection=null;
  const current=()=>pair?.takes[index];
  const active=()=>state!=='closed';
  function phase(to){
    state=to;
    $('drillDeck').dataset.state=to;
    $('attempt').hidden=to==='replay';
    $('filmDesk').hidden=to!=='replay';
    $('branchTools').hidden=$('bodyDelta').hidden=to!=='replay';
    $('pace').disabled=to!=='armed'&&to!=='idle';
    $('begin').disabled=!['armed','playing','paused'].includes(to);
    $('counter').disabled=to!=='playing';
    label('begin',to==='playing'?'Pause':to==='paused'?'Resume':to==='loading'?'Getting ready…':
      to==='checking'?'Checking replay…':'Start round');
  }
  function say(text,tone=''){
    label('instruction',text);
    $('instruction').dataset.tone=tone;
    $('counter').dataset.tone=tone;
  }
  function score(){
    label('record',wins+' / '+played+' reversed');
  }
  function paint(row,ep=firstShot,echo=null){
    const stage=getStage(),cache=getCache();
    if(!stage||!cache||!row?.snapshot)return;
    cache.restore(row.snapshot);
    stage.actors.forEach((a,i)=>a.qualification=row.players[i].fit);
    const angle=ep.live?'ringside':$('filmAngle').value;
    const take=getTake();
    // Apply to the separate display rig *after* restoring the original
    // snapshot. Neither the scratch pose history nor the command tape is
    // modified. A reversal immediately resumes the original performance.
    const sample=take&&row.transfer;
    if(sample)stage.actors.forEach((a,i)=>applyPose(a,sample.rigs[i],sample.frame.local[i]));
    const source=$('practiceSource');
    source.dataset.mode=sample?'take':'original';
    label('practiceSource',sample?'Local take '+take.id.slice(0,10)+' · '+(sample.frame.players.some(
      p=>p.edits.some(e=>Array.isArray(e.basis)))?'Video guidance':'Fitted support')+
      ' · Match rules still control the result.':take?'Original game motion · This branch differs from the take.':
      'Game poses on fitted rigs. No video input. Attempts stay in this tab and are cleared when you exit practice.');
    stage.draw(row,ep,{angle,reduced:$('quiet').checked,mesh:true,floor:true,alternative:echo},
               sample?.frame.players??row.players,[],null,sample?.frame.geometry??null);
  }
  function draw(){
    if(!active())return;
    if(state==='replay'){
      const ep=current(),row=ep.frames[tick],other=pair.takes[1-index].frames[tick];
      paint(row,ep,$('ghost').checked?other?.players:null);
      $('reviewTick').value=tick;
      label('readout','T '+tick+' / '+(ep.frames.length-1));
      label('liveTag',(index?'ALTERNATIVE':'YOUR TAKE')+'   /   '+outcome(ep).toUpperCase()+'   ·   '+rate().toFixed(2)+'×');
      const fork=pair.meta.fork;
      if(inspection){say(inspection);return;}
      say(tick<=fork.commonThrough?'Same opening':tick===fork.firstChangedInput?'Input changes':
        tick===ep.beat?outcome(ep):row.phase,tick===ep.beat?'go':'');
      return;
    }
    if(!trial)return;
    paint(trial.row);
    const who=fighter[1-card.seat].toUpperCase();
    const pace=$('pace').value,learn=pace==='learn',blind=pace==='read';
    const {age,open,accepting}=trial.cue,t=trial.row.match.tick;
    label('liveTag','YOU  /  '+who+'   ·   '+(learn?'0.50×':'1×')+(state!=='armed'?'   ·   T '+t:''));
    if(state==='paused'&&trial.interrupted)label('prompt',trial.timing.peakDecisionMs>150?
      'Unscored · long frame during the response ('+Math.round(trial.timing.peakDecisionMs)+' ms). Resume to finish.':
      'Unscored · paused before the decision. Resume to finish.');
    if(state==='armed')say('Defend as '+fighter[1-card.seat]);
    else if(state==='paused')say(trial.timing.peakDecisionMs>150?'Playback stalled · Resume when ready':'Paused');
    else if(state==='playing'){
      const event=trial.row.match.events.find(e=>['throw','reversal'].includes(e.type));
      const input=trial.attempted!==null;
      $('counter').disabled=input||!!event||age>lastAge;
      if(event)say(event.type==='reversal'?'Reversed!':'Slam landed',event.type==='reversal'?'go':'miss');
      else if(input)say('Grab at tick '+trial.attempted);
      else if(age>lastAge)say('Lift committed');
      else if(blind)say('Read the grip');
      else if(!accepting)say('Watch the approach');
      else if(open)say('Counter now','go');
      else say(age<5?'Tie-up · Wait':'Reversal window closed');
    }
  }
  function stopFilm(){
    rolling=false;last=null;elapsed=0;
    label('roll','▶ Play');
  }
  function discard(){
    generation++;
    writer?.release();
    writer=trial=pair=inspection=null;
    $('branchAge').replaceChildren();
    $('toChange').onclick=$('toAlert').onclick=null;
    label('alertSummary','');
    stopFilm();
  }
  function leave(){
    discard();phase('closed');
    document.body.classList.remove('practice');
    menu.forEach(id=>$(id).hidden=true);
    $('practice').setAttribute('aria-pressed','false');
    label('practice','Play the counter ↗');
    $('sweep').replaceChildren();facts([]);
    for(const id of ['record','instruction','explain','result','fork','contrast','liveTag','mine','other','readout','cadence','branchReceipt','firstDelta','toAlert','scoreLabel'])
      label(id,'');
    $('reviewTick').max=0;
    $('reviewTick').value=0;
    round=wins=played=0;
    getStage()?.reset();
    returnToReview();
  }
  function fail(e){
    if(!active())return;
    discard();phase('error');
    say('Round held','miss');
    label('prompt',e.message+'. Return to review to try again.');
  }
  async function arm(){
    discard();
    const token=generation;
    phase('loading');
    const take=getTake();
    card=take?{seat:take.seat,approach:take.approach,wait:0}:scenario(round);
    getStage().reset();
    $('windowChart').hidden=true;
    $('cadence').hidden=true;
    const defender=fighter[1-card.seat];
    label('roundTitle','COUNTER PRACTICE   /   '+pad(round+1));
    label('matchup',defender+' vs '+fighter[card.seat]);
    label('scoreLabel','01  /  YOUR MOVE');
    label('result','Time the reversal');
    label('explain','You control '+defender+'. Wait for the tie-up. Tap once as the grip settles to switch behind your opponent.');
    label('prompt','Tap Guard + Grab or press G. Only the first input after the tie-up counts.');
    label('contrast','After both recoveries, compare your take with a different response at the same tick. Interrupted rounds are unscored.');
    label('fork','');
    facts([['Defending',defender],['Opening',card.approach?'Walk in':'Close start'],['Attack','Dockyard Slam']]);
    score();say('Preparing the opening');
    const pending=await recording(getTake,now);
    if(token!==generation){pending.release();return;}
    writer=pending;
    trial=beginTrial(card,$('pace').value==='learn'?.5:1);
    writer.record(trial.row);
    phase('armed');draw();
  }
  function start(){
    if(!['armed','paused'].includes(state)||document.hidden||!available())return;
    if(state==='armed'){
      // Keep the prewarmed initial pose. Changing playback rate may never
      // insert, discard or duplicate the first simulation tick.
      const initial=trial.row;
      trial=beginTrial(card,$('pace').value==='learn'?.5:1);
      Object.assign(trial.row,{snapshot:initial.snapshot,players:initial.players,transfer:initial.transfer});
    }
    readyAt=performance.now();
    phase('playing');trial.resume(readyAt);draw();
  }
  function pause(){
    if(state==='playing'){trial.pause();phase('paused');draw();}
    stopFilm();
  }
  function frame(t){
    if(!active()||!available())return;
    if(state==='playing'){
      const before=trial.row.match.tick;
      trial.advance(t,writer.record);
      if(trial.done){check().catch(fail);return;}
      if(!trial.running)phase('paused');
      if(before!==trial.row.match.tick||state==='paused')draw();
    }else if(state==='replay'&&rolling){
      elapsed+=Math.min(100,Math.max(0,t-(last??t)))*.06;
      last=t;
      const before=tick;
      while(rolling&&elapsed>=1/rate()){
        elapsed-=1/rate();
        if(tick<current().frames.length-1)tick++;
        else stopFilm();
      }
      if(tick!==before)draw();
    }
  }
  function defend(){
    if(state!=='playing'||!available())return;
    trial.press(performance.now(),writer.record);
    if(trial.done){check().catch(fail);return;}
    if(!trial.running)phase('paused');
    else if(trial.attempted===null&&trial.cue.age===null)label('prompt','Wait until the tie-up is visible. Then tap once.');
    draw();
  }
  function rate(){
    const ep=current();
    const scale=$('quiet').checked||$('filmAngle').value!=='cinema'?1:(highlightFrame(ep.clip,tick,true)?.rate??1);
    return Number($('filmRate').value)*scale;
  }
  function choose(i,t){
    if(!pair)return;
    stopFilm();
    inspection=null;
    label('alertSummary','');
    index=i;
    const end=current().frames.length-1;
    tick=Math.min(end,Math.max(0,t));
    $('reviewTick').max=end;
    $('mine').setAttribute('aria-pressed',String(i===0));
    $('other').setAttribute('aria-pressed',String(i===1));
    $('ghost').disabled=$('filmAngle').value==='cinema'&&!$('quiet').checked;
    if($('ghost').disabled)$('ghost').checked=false;
    label('fork',t>end?'That take ended. Showing its last tick.':$('ghost').disabled?
      'Cinematic framing follows one take. Choose a fixed camera to compare skeletons.':
      'Lavender shows the other pose at the same tick. It ends when that take ends.');
    getStage().reset();
    draw();
  }
  function inspect(i,t,detail=null){
    if(state!=='replay')return;
    $('filmAngle').value='ringside';
    $('ghost').checked=true;
    choose(i,t);
    inspection=detail;
    if(detail)say(detail);
    // On narrow devices the comparison controls are below the stage.
    // Return the inspected pose to view without smooth motion.
    if(matchMedia('(max-width:940px)').matches)$('stage').scrollIntoView({block:'start',behavior:'instant'});
  }
  async function check(requested=undefined){
    const token=++generation,initial=requested===undefined;
    const mine=initial?trial.finish():pair.takes[0];
    stopFilm();
    phase('checking');
    writer?.release();writer=null;
    say('Checking both outcomes');
    label('prompt','Replaying the same opening with one changed response…');
    await nextFrame();
    if(token!==generation)return;
    const meta=contrast(card,mine,requested),other=meta.other;
    const scratch=await recording(getTake,now);
    try{
      let at=performance.now();
      for(const row of other.frames){
        if(token!==generation)return;
        scratch.record(row);
        if(performance.now()-at>13){await nextFrame();at=performance.now();}
      }
    }finally{scratch.release();}
    if(generation!==token)return;
    // The fixed cameras share one spatial envelope, including both tails.
    // The cinematic path is chosen only after the real exchange is over.
    mine.envelope=other.envelope={frames:[...mine.frames,...other.frames]};
    meta.difference=fittedDifference(mine,other,meta.fork);
    const takes=[mine,other];
    meta.warnings=takes.flatMap((take,index)=>audit(take.frames).alerts
      .filter(a=>a.code==='suspected-pose-handoff-snap'&&(!index||a.tick>meta.fork.commonThrough))
      .map(w=>({...w,index})))
      .sort((a,b)=>Number(b.to.mode==='ready')-Number(a.to.mode==='ready')||a.tick-b.tick);
    pair={takes,meta};
    const scoreable=!trial.interrupted;
    if(initial&&scoreable){played++;wins+=Number(mine.reversal);}
    score();
    summary(mine,meta,inspect);
    const timing=trial.timing;
    label('cadence','Frame intervals · peak '+Math.round(timing.peakDecisionMs)+' ms before decision, '+
      Math.round(timing.peakPlaybackMs)+' ms after. '+timing.slowFrames+' over 150 ms.');
    $('cadence').hidden=false;
    if(!scoreable)label('scoreLabel','INTERRUPTED  /  UNSCORED');
    phase('replay');
    if(initial)choose(0,mine.beat);
    else inspect(1,meta.fork.firstChangedInput);
  }
  function toggle(){
    if(state!=='replay')return;
    if(rolling)stopFilm();
    else{
      if(tick===current().frames.length-1)tick=0;
      inspection=null;
      label('alertSummary','');
      rolling=true;last=performance.now();label('roll','Ⅱ Pause');draw();
    }
  }
  $('practice').onclick=()=>{
    if(active()){leave();return;}
    if(!available())return;
    document.body.classList.add('practice');
    menu.forEach(id=>$(id).hidden=false);
    $('practice').setAttribute('aria-pressed','true');
    label('practice','← Motion review');
    $('quiet').checked=$('reduced').checked;
    arm().catch(fail);
  };
  $('pace').onchange=draw;
  $('begin').onclick=()=>state==='playing'?pause():start();
  $('counter').onpointerdown=e=>{if(e.button===0&&e.isPrimary)defend();};
  $('counter').onclick=e=>{if(e.detail===0)defend();};
  const requestedAge=()=>Number($('branchAge').value)||null;
  $('branchAge').onchange=()=>{$('tryBranch').disabled=!pair||requestedAge()===pair.meta.alternative.age;};
  $('tryBranch').onclick=()=>{
    if(state!=='replay'||!pair||requestedAge()===pair.meta.alternative.age)return;
    check(requestedAge()).catch(fail);
  };
  $('mine').onclick=()=>choose(0,tick);
  $('other').onclick=()=>choose(1,tick);
  $('reviewTick').oninput=e=>choose(index,Number(e.target.value));
  $('filmAngle').onchange=()=>choose(index,tick);
  $('filmRate').onchange=draw;
  $('quiet').onchange=()=>pair?choose(index,tick):draw();
  $('ghost').onchange=draw;
  $('roll').onclick=toggle;
  $('toFork').onclick=()=>choose(index,pair.meta.fork.firstChangedInput);
  $('toResult').onclick=()=>choose(index,current().beat);
  $('toReady').onclick=()=>choose(index,current().ready[1-card.seat]);
  $('retry').onclick=()=>arm().catch(fail);
  $('again').onclick=()=>{round++;arm().catch(fail);};
  function key(e){
    if(e.code==='KeyG'){e.preventDefault();if(!e.repeat)defend();}
    if(e.code==='Escape'){e.preventDefault();leave();}
    if(['SELECT','INPUT','BUTTON'].includes(e.target.tagName))return;
    if(e.code==='Space'&&!e.repeat){
      e.preventDefault();
      if(state==='replay')toggle();
      else if(state==='playing')pause();else start();
    }
    if(state==='replay'&&['ArrowLeft','ArrowRight'].includes(e.code)){
      e.preventDefault();choose(index,tick+(e.code==='ArrowLeft'?-1:1));
    }
  }
  return {active,draw,key,pause,leave,frame:t=>{try{frame(t);}catch(e){fail(e);}}};
}
