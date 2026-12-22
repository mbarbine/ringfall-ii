// src/local-combat-context.js
import {climbOffer,canPull} from "./climb.js";
import {canTurnChair,equipped} from "./held-combat.js";
import {heldPiece} from "./environment.js";
// Share local capture and HUD eligibility with Open Rules Exhibition; never
// translate recorded commands, room inputs, or scripted gym lessons.
import {simpleCombatInput,simpleCombatControlAdvice} from './simple-combat-input.js';
import {createOpponentMotionTracker} from './predictive-combat.js';
const motion=createOpponentMotionTracker();

export function localCombatEnabled(m,{network=false,replay=false,gym=null}={}){
 return !!m && m.version>=39 && m.options?.mode==='singles' && !m.result &&
   !network && !replay && (!gym || !!gym.openRulesCard);
}
export function localCombatCommand(m,f,p,edge,v,earlyRoute,coverLegal,groundLegal,context){
 if(!localCombatEnabled(m,context)||equipped(m)&&heldPiece(m,f.slot))return edge;
 if(f?.climb || canTurnChair(m,f) || edge.act==="corner" && climbOffer(m,f) || edge.act==="grapple" && canPull(m,f,p))return edge;
 motion.observe(m,p);
 return simpleCombatInput(m,f,p,edge,v,earlyRoute,coverLegal,groundLegal,motion.read(m,p));
}
export function localCombatAdvice(m,f,p,aim,v,coverLegal,groundLegal,context,earlyRoute){
 return localCombatEnabled(m,context)&&!(equipped(m)&&heldPiece(m,f.slot))?simpleCombatControlAdvice(m,f,p,aim,v,coverLegal,groundLegal,earlyRoute,motion.read(m,p)):null;
}
