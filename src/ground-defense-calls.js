// src/ground-defense-calls.js
// Present existing escape edges only; Guard remains a continuous primary input.
import {actions,bridgeOpen,matKick} from './mat-exchange.js';
import {groundedDefenseCue} from './grounded-defense-cue.js';
import {freeMountReversalOpen,freeEscapeOpen} from './free-mount.js';

const call=(name,act,guard=false)=>({name,command:{act,x:0,z:0,guard,run:false}});
export function groundDefenseCalls(m,f){
 if(m.version<39||m.phase!=='live'||m.result||m.pin||m.lock||m.standCount||
    m.intermission||f.mode!=='grounded'||f.eliminated)return [];
 const g=f.matPlay,owner=m.players[f.target],def=actions[g?.id];
 // A pull-out deliberately starts on opposite sides of the apron. All
 // other pairs must share a floor and the authority's advancing clock.
 const apron=g?.id==='pull_out'&&owner?.outside&&!f.outside;
 if(!def||owner?.mode!=='mat'||owner.eliminated||owner.target!==f.slot||
    owner.action!==g.id||f.action!==g.id||owner.matPlay?.id!==g.id||
    owner.matPlay?.t!==g.t||owner.age!==f.age||!Number.isFinite(f.age)||
    owner.outside!==f.outside&&!apron||
    g.bridge||g.evade)return [];
 const next=Math.floor(f.age)+1;
 if(g.id==='mount'&&g.freestyle&&g.landed){
  const calls=[];
  if(freeMountReversalOpen(f,g,next))calls.push(call('Reverse mount','grapple',true));
  if(freeEscapeOpen(f,g,next)){
   calls.push(call('Escape mount','grapple'),call('Dodge free','dodge'));
  }
  return calls;
 }
 const calls=[];
 // Drag and apron grips release immediately before contact; unlike a
 // rolling drop defense they do not need lateral floor clearance.
 if(['hair_drag','pull_out','leg_drag'].includes(g.id)&&next<def.contact-3&&f.stamina>=5)
  calls.push(call('Slip free','dodge'));
 if(bridgeOpen(m,f,next))calls.push(call('Bridge out','grapple',true));
 const kick=matKick(m,f);
 if(kick==='Roll'&&groundedDefenseCue(m,f)?.kind==='roll')calls.push(call('Roll away','kick'));
 if(kick==='Kick off')calls.push(call('Kick off','kick'));
 if(kick==='Break')calls.push(call('Break grip','grapple'));
 return calls;
}
