// Pause-only display samples. Keep the command, source frame, target and
// event from the preceding whole tick, including across a load or release.
import {applyPose} from './native.js';
import {inspect} from './fit.js';
import {measurePose} from './geometry.js';
import {betweenPoses} from './support-sweep.mjs';
import {supportQuery} from './surface.mjs';
import {inspectHandVolume} from './skin-volume.js';

export function quarterAt(tick,quarter,delta,length){
  if(![tick,quarter,delta,length].every(Number.isSafeInteger)||tick<0||tick>=length||
    quarter<0||quarter>3||tick===length-1&&quarter)throw Error('Invalid pose interval');
  const step=Math.min((length-1)*4,Math.max(0,tick*4+quarter+delta));
  return {tick:Math.floor(step/4),quarter:step%4};
}

export function inspectInterval(ep,base,frames,tick,quarter,slot=ep.seat){
  quarterAt(tick,quarter,0,frames.length);
  const row=ep.frames[tick],before=frames[tick],after=frames[tick+1];
  const index=f=>f?.match?.tick??f?.tick;
  if(ep.frames.length!==frames.length||index(row)!==tick||index(before)!==tick||
    quarter&&index(after)!==tick+1||![0,1].includes(ep.seat)||![0,1].includes(slot))throw Error('Unmatched fitted interval');
  const {actors,probes,rigs,cache}=base;
  const local=quarter?before.local.map((a,i)=>betweenPoses(a,after.local[i],quarter/4)):before.local;
  const snapshot=cache.save(),fits=actors.map(a=>a.qualification);
  try{
    cache.restore(row.snapshot);
    actors.forEach((a,i)=>{
      a.qualification=row.players[i].fit;
      applyPose(a,rigs[i],local[i]);
    });
    const players=actors.map((a,i)=>inspect(a,row.match.players[i],actors[1-i]));
    const geometry=measurePose(actors,probes,row,players);
    const contacts=actors[slot].contacts.map(({arm},k)=>{
      const query=supportQuery(probes,slot,k),pair=query.witnesses();
      const volume=inspectHandVolume(probes[1-slot].skin,arm);
      const region=pair.hand.gap<=pair.arm.gap?'hand':'arm';
      const state=volume.uncertain?'uncertain':volume.buried?'inside':
        pair[region].intersection?'crossing':'clear';
      return {slot,side:2*k-1,name:region==='arm'?'forearm':'hand',state,volume,
        handM:pair.hand.gap,armM:pair.arm.gap,...pair[region]};
    });
    if(contacts.length!==2)throw Error('Missing wrist measurement');
    return {tick,quarter,slot,local,players,geometry,contacts};
  }finally{
    cache.restore(snapshot);
    actors.forEach((a,i)=>{a.qualification=fits[i];});
  }
}

const mm=x=>(x*1000).toFixed(1)+' mm';
const headings=['Left','Right'];
const label=['','¼','½','¾'];
const kinds={inside:'Inside',uncertain:'Check',crossing:'Cross',clear:'Clear'};

// On demand, keep no more than one interval in memory. Compute the selected
// sample first. Yield between the other samples so an orbit or a seek wins.
export function intervalPanel({pause,seek,valid,fail}){
  const byId=id=>document.getElementById(id);
  const toggle=byId('inspectGrips'),panel=byId('interval');
  const buttons=[...byId('samples').querySelectorAll('button')];
  const owners=[...byId('handOwner').querySelectorAll('button')];
  let opened=false,step=0,current=null,job=0,owner=null;
  function discard(){
    cancelAnimationFrame(job);
    current=null;
    buttons.forEach((button,j)=>{
      button.setAttribute('aria-pressed','false');
      button.removeAttribute('aria-label');
      for(const cell of button.querySelectorAll('span')){
        cell.textContent='…';
        delete cell.dataset.state;
      }
      if(!j)button.firstElementChild.textContent='';
    });
    byId('distance').replaceChildren();
    byId('intervalNote').textContent=byId('sampleTitle').textContent='';
  }
  function close(){
    if(opened||current)discard();
    step=0;opened=false;panel.hidden=true;owner=null;
    owners.forEach(b=>b.setAttribute('aria-pressed','false'));
    toggle.setAttribute('aria-expanded','false');
    toggle.textContent='Inspect hands';
  }
  toggle.onclick=()=>{
    if(!valid())return;
    if(opened)close();
    else{
      pause();opened=true;
      panel.hidden=false;
      toggle.setAttribute('aria-expanded','true');
      toggle.textContent='Close hand view';
    }
    seek();
  };
  function move(delta){
    if(!current||!valid())return;
    const next=quarterAt(current.tick,step,delta,current.frames.length);
    seek(next.tick,next.quarter);
  }
  owners.forEach((button,i)=>button.onclick=()=>{
    if(!current||!valid()||current.slot===i)return;
    owner=i;
    seek(current.tick,step);
  });
  buttons.forEach((button,j)=>button.onclick=()=>move(j-step));
  byId('backQuarter').onclick=()=>move(-1);
  byId('nextQuarter').onclick=()=>move(1);

  function read(data,j){
    if(data.samples[j])return data.samples[j];
    const {ep,base,frames,tick}=data;
    const result=inspectInterval(ep,base,frames,tick,j,data.slot);
    const button=buttons[j],states=result.contacts.map(c=>kinds[c.state]);
    button.querySelectorAll('span').forEach((cell,k)=>{
      cell.textContent=states[k];
      cell.dataset.state=result.contacts[k].state;
    });
    button.setAttribute('aria-label',owners[data.slot].textContent+', tick '+(tick+j/4)+', left '+states[0]+', right '+states[1]);
    data.samples[j]=result;
    return result;
  }
  function fill(data){
    if(current!==data||!valid())return;
    const next=buttons.findIndex((button,j)=>!button.disabled&&!data.samples[j]);
    if(next<0)return;
    try{read(data,next);}
    catch(error){close();fail(error);return;}
    job=requestAnimationFrame(()=>fill(data));
  }
  function draw(ep,base,frames,tick,hasSource,enabled){
    toggle.hidden=!enabled;
    if(!enabled)close();
    if(!opened)return null;
    const slot=owner??ep.seat;
    if(current?.frames!==frames||current.tick!==tick||current.slot!==slot){
      discard();
      owners.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===slot)));
      current={ep,base,frames,tick,slot,samples:[]};
      const data=current;
      buttons[0].firstElementChild.textContent='T '+tick;
      buttons.forEach((b,j)=>{
        b.disabled=!!j&&tick===frames.length-1;
        if(b.disabled)for(const cell of b.querySelectorAll('span'))cell.textContent='—';
      });
      job=requestAnimationFrame(()=>fill(data));
    }
    if(tick===frames.length-1)step=0;
    const sample=read(current,step);
    byId('backQuarter').disabled=!tick&&!step;
    byId('nextQuarter').disabled=tick===frames.length-1;
    buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===step)));
    const name=owners[slot].textContent;
    byId('sampleTitle').textContent=name+' · T '+tick+label[step]+' · '+(step?'Interpolated':'Whole tick');
    const rows=sample.contacts.map(({handM,armM,volume},k)=>{
      const div=document.createElement('div'),skin=document.createElement('span');
      div.textContent=headings[k]+' · Hand '+mm(handM)+' · Arm '+mm(armM);
      skin.textContent='Wrist '+volume.wrist.state+' · Palm '+volume.palm.state;
      div.append(skin);return div;
    });
    byId('distance').replaceChildren(...rows);
    byId('intervalNote').textContent='Nearest skin surfaces. Red marks a crossing. Check means the skin boundary is uncertain.'+
      (step?' '+(hasSource?'Video, events and targets':'Events and targets')+' stay at T '+tick+'.':'');
    return sample;
  }
  return {close,draw,between:()=>opened&&step!==0,select(quarter){step=opened?quarter:0;}};
}
