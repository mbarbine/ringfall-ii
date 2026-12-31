// Synchronous, offline replay of both seats with exact delivered packets.
// Full match and decision hashes include every tick. Separately retain
// receipts and durations so a small HP difference cannot hide a lost start.
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition,currentRules} from '../../src/simulation.js';
import {decisionClock} from './standing-play-clock.mjs';
import {withDirections} from './replay-angle.mjs';
import {withContactStudy} from './strike-side.mjs';

function control(m){
  return [m.phase,m.result?.winner??null,m.players.map(p=>[p.mode,p.age,p.duration,p.action,p.actionStartedAt,
    p.actionInstance,p.actionPressId,p.target,!!p.guard,!!p.hit,
    p.inputReceipts.map(r=>[r.seq,r.tick,r.pressedAt,r.status,r.pressId,r.reason,r.move,r.actionInstance,r.target])]),
    m.events.filter(e=>e.t===m.tick).map(e=>[e.n,e.type,e.slot,e.target,e.attacker,e.defender,e.move,e.outcome])];
}

const encode=new TextEncoder();
async function digest(text){
  const bytes=await crypto.subtle.digest('SHA-256',encode.encode(text+'\n'));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}

export async function integrate({options,local,tape},method){
  const [direction,policy,...extra]=method.split('/');
  if(extra.length||!['native','angle'].includes(direction)||currentRules!==39||options?.rules!==39||
    options.mode!=='singles'||options.venue!=='dome'||typeof local!=='boolean'||
    !Array.isArray(tape)||!tape.length||tape.length>1024)throw Error('Invalid centered-strike replay');
  const states=[],decisions=[],controls=[],changes=[];
  const {contacts}=withContactStudy(policy,()=>withDirections(direction,()=>{
    const m=createMatch(structuredClone(options)),advance=local?stepOpenRulesExhibition:step;
    if(local)enableOpenRulesExhibition(m);
    let previous=null;
    for(const {tick,count,value} of tape){
      if(!Number.isSafeInteger(count)||count<1||tick!==m.tick+1||m.tick+count>1024||
        !value?.packet?.[0]||!value.packet[1])throw Error('Unbounded or discontinuous packet tape');
      for(let j=0;j<count;j++){
        advance(m,structuredClone(value.packet));
        if(m.tick!==states.length+1)throw Error('Strike replay clock mismatch');
        states.push(JSON.stringify(m));
        decisions.push(JSON.stringify(decisionClock(m)));
        controls.push(JSON.stringify(control(m)));
        const actions=m.players.map(p=>[p.mode,p.duration,p.actionInstance,p.actionPressId]);
        const key=JSON.stringify(actions);
        if(previous!==key||m.events.some(e=>e.t===m.tick&&e.outcome)){
          changes.push({tick:m.tick,actions,balance:m.players.map(p=>p.poise),hp:m.players.map(p=>p.hp)});
          previous=key;
        }
      }
    }
  }));
  const hashes=await Promise.all([states,decisions,controls].map(arr=>Promise.all(arr.map(digest))));
  return {states:hashes[0],decisions:hashes[1],controls:hashes[2],changes,contacts};
}
