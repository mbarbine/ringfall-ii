// src/motion-lab-exchange.js
// The live lesson and offline Motion Lab share legal commands and an opening,
// while the existing simulation remains the only source of combat outcomes.
import {gripPolicy} from './grip-policy.js';

export function motionLabOptions({ids=['chad','dale'],designs,approach=true}={}){
  if(typeof approach!=='boolean'||!Array.isArray(ids)||ids.length!==2||
     ids.some(id=>typeof id!=='string'||!id))throw Error('Invalid Motion Lab opening');
  const options={rules:39,mode:'singles',seed:17,venue:'dome',spacing:'footwork-v3',
    directRoutes:'ring-v2',gripPolicy,closeStart:!approach,ids:[...ids]};
  if(designs!==undefined){
    if(!Array.isArray(designs)||designs.length!==2)throw Error('Invalid Motion Lab designs');
    options.designs=structuredClone(designs);
  }
  return options;
}

export function motionLabAttackInput(age){
  if(age===0)return {act:'grapple',pressId:1};
  if(age===2)return {act:'slam',pressId:2};
  return null;
}

export const motionLabCounterInput=()=>({act:'grapple',guard:true,pressId:1});
