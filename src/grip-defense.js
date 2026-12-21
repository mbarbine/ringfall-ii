// src/grip-defense.js
import {counterOpen,counterCost} from './chain.js';
import {counterWindow} from './infighting.js';
import {linkedClinch} from './grip-policy.js';
import {liveStruggle} from './struggle.js';

// Read the same next tick as step(). An ordinary breakout needs repeated
// taps. Only a caught strike gives Grab an immediate breakaway.
export function gripDefense(m,f){
 const owner=m.players[f.target],tick=Math.floor(m.tick)+1;
 if(owner?.mode!=='grip'||owner.target!==f.slot||owner.outside!==f.outside||
    f.eliminated||owner.eliminated||f.breakout?.out)return {cue:'No escape available'};
 const caught=counterWindow(m,f,tick);
 const early=counterOpen({...f,age:Math.floor(f.age)+1});
 const live=liveStruggle(m);
 const tap=live&&!caught;
 const reverse=f.stamina>=counterCost(f) && (caught||early) &&
   (f.switches<2 || (!caught&&live&&!linkedClinch(m)));
 const escape=caught||(!live&&early)||tap&&tick>=(f.breakout?.last??-99)+3;
 const incoming=owner.inside&&!owner.inside.outcome;
 const guard=incoming&&f.stamina>=4;
 const cue=caught?reverse?'Grab now · Guard + Grab takes control':'Grab now · Break free':
   reverse?'Tap to escape · Guard + Grab to reverse':
   guard?live?'Guard the strike · Tap to escape':'Guard the strike':
   tap?'Tap to escape · Release between taps':early?'Grab now · Break free':'Watch for the counter';
 return {cue,caught,reverse,escape,tap,guard};
}
