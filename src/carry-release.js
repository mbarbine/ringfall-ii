// src/carry-release.js
import {selectLanding} from './carry.js';
import {positionalInput} from './continuations.js';

export function carryRelease(input){
 return input.act==='throw'?{...input,act:'action',requestedAct:'throw'}:input;
}

// Interpret a buffered button as it would be read on the shoulders.
// Preview and execution share the mapping, including the guarded bank.
export function bufferedLanding(f,command){
 if(!command)return;
 const raw={...command,act:command.requestedAct??command.act};
 const named=positionalInput({...f,mode:'carrier'},null,raw);
 const press=carryRelease(named?{...named,requestedAct:raw.act}:raw);
 const lane=selectLanding(f,press);
 if(lane)return {...lane,press};
}
