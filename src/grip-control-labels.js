// src/grip-control-labels.js
import {engaged} from './grip-policy.js';
// Describe the existing physical controls without guessing the local adapter.
export function gripControlLabels(m,f,keys,touch=false,grabThrows=false){
 const held=m.players?.[f.target];
 if(m.version<39||f.mode!=='grip'||held?.mode!=='held'||held.target!==f.slot||held.outside!==f.outside||f.eliminated||held.eliminated)return null;
 const binding=(act,fallback,pad)=>[Object.keys(keys).find(k=>keys[k]===act)?.replace(/^(Key|Digit)/,'')??fallback,pad].filter(Boolean).join(' / ');
 const grab=binding('grapple',null,'X');
 const explicit=binding('throw',null,'RB+View');
 const slam=binding('slam',keys.KeyN&&keys.KeyN!=='slam'?null:'N','RB+↓');
 const lift=binding('prop',null,'R3');
 const release=touch?(grabThrows?'Grab to throw · More → Throw or tap Slam':'Grab releases · More → Throw or tap Slam'):
  `Throw ${explicit} · Slam ${slam} · ${grabThrows?'Grab to throw':'Grab releases'} ${grab}`;
 const canLift=engaged(m,f,held)||f.stamina>=12;
 return {release,lift:canLift?(touch?'More → Gear (Lift)':`Lift ${lift}`):''};
}
