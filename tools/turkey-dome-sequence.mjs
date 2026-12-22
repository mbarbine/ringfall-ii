// tools/turkey-dome-sequence.mjs
import {createMatch,step,canCover} from '../src/simulation.js';
import {venues} from '../src/league.js';
import {ringsidePolicy} from '../src/ringside-kit.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {gripPolicy} from '../src/grip-policy.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {floorStrikePolicy} from '../src/strike-context.js';
import {guardPolicy} from '../src/guard-response.js';
import {groundStrikePolicy} from '../src/ground-strikes.js';
import {rushRoute} from '../src/breakneck.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {legalLocalSenton} from '../src/mat-exchange.js';

export function dome(ids,slot=0,observe=()=>{}){
  const m=createMatch({mode:'singles',format:'standard',venue:'turkey_dome',seed:17,ids,
    ringside:ringsidePolicy,gripPolicy,kineticPolicy,equipmentPolicy,guardPolicy,groundStrikes:groundStrikePolicy,
    strikeFalls:true,strikeContact:floorStrikePolicy,impactPolicy:surfaceImpactPolicy,
    spacing:'footwork-v3',directRoutes:'ring-v2'});
  const a=m.players[slot],b=m.players[1-slot];
  const input=(f,p,edge)=>localCombatCommand(m,f,p,{x:0,z:0,...edge,...(edge?.act?{pressId:m.tick+1}:{})},venues.turkey_dome,rushRoute,canCover,legalLocalSenton);
  function play(left={},right={}){
    const commands={[a.slot]:input(a,b,left),[b.slot]:input(b,a,right)};
    step(m,commands);
    observe(m,commands,a,b);
  }
  return {m,a,b,play};
}

// Two human seats from the default opening bell. No warps or state edits.
// In the reverse fixture the wrestlers circle each other before the run.
export function sequence(slot,observe,rollAt=5){
  const {m,a,b,play}=dome(['holly_claw','wrecking_ball'],slot,observe);
  let aligned=0;
  for(let t=1;t<=540;t++){
    let left={},right={};
    if(t<72){
      if(slot && t<24){left={z:1};right={z:-1};}
      else if(slot && t<47){left={x:-1,run:true};right={x:1,run:true};}
      else if(slot){
        if(a.z>.02)left={z:-1};
        if(b.z<-.02)right={z:1};
      }
    }else if(!aligned){
      if(b.x<4.96)right={x:1,run:true};
      if(a.x<3.99)left={x:1,run:true};
      if(b.x>=4.96 && a.x>=3.99)aligned=t;
    }else if(t===aligned+20)left={act:'punch',z:-1};
    else if(t>aligned+60 && a.mode==='ready' && b.mode==='ready' && !b.outside && !m.table.broken)
      left=Math.abs(a.x-b.x)>1.04?{x:1}:{act:'grapple'};
    else if(a.mode==='grip' && a.age===1)left={act:'prop'};
    else if(a.mode==='carrier')left=a.x<5.25?{x:1}:a.age>=38?{act:'kick'}:{};
    else if(!a.outside && b.outside && a.mode==='ready')left=a.z<3.82?{z:1,run:true}:{act:'corner'};
    else if(a.mode==='perched' && a.age===34)left={act:'jump'};
    if(a.airFrom && a.age===rollAt)right={act:'dodge',z:1};
    play(left,right);
  }
  return m;
}

// Ringside start for a repeatable close-range pickup. Everything after
// placement, including the approach angle, is produced by the controllers.
export function chairSequence(slot,observe,escape=false,escapeAttack=null){
  const {m,a,b,play}=dome(['thomas','beer_bandit_bill'],slot,observe);
  Object.assign(a,{x:7,z:1.76,outside:true});
  Object.assign(b,{x:7,z:2.75,outside:true});
  for(let i=0;i<245;i++){
    const escaping=escape && b.mode==='seated' && b.age===9;
    const left=escaping && escapeAttack?{act:escapeAttack}:i===0?{act:'prop'}:i===18?{act:'grapple'}:i===19?{act:'slam'}:i===21?{act:'headbutt'}:{};
    const right=escaping?{act:'dodge'}:
      i>=24 && i<45?{run:true,z:.32}:{};
    play(left,right);
  }
  return m;
}
