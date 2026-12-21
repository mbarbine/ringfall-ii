// src/context-target.js
// Preview the next command's native target without changing live intent memory.
import {nearest} from './simulation.js';
import {selectTarget} from './intent-model.js';

export function previewContextTarget(m,f,input={}){
 if(m.version<39||m.options.intentPolicy==='classic')return nearest(m,f);
 const fighter={...f};
 // Replace the original too, so the native rival filter cannot select self.
 const players=m.players.map(p=>p.slot===f.slot?fighter:p);
 return selectTarget({...m,players},fighter,input);
}
