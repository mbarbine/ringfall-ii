// src/simple-combat-input.js
// Local capture translation; record the resulting existing command before stepping.
import {rushBook} from "./breakneck.js";
import {liftPending} from "./grip-policy.js";
import {directRoute,perchedDive} from "./direct-routes.js";
import {motionSituation,perchedAttackInput} from "./contextual-motion-input.js";
import {selectAssistedRush} from "./predictive-combat.js";
import {aimedKickBand,pickAimedKick} from "./directed-kick.js";
export function simpleCombatInput(m,f,p,input,v,earlyRoute,coverLegal=(_m,_f,p)=>p.mode==="down",groundLegal=()=>false,acceleration=null){
 // This adapter only changes explicit local edges before the existing recorder.
 if(m.version<39||m.options.mode!=="singles"||m.pin||m.lock||m.standCount||m.intermission||!f||!p||input.neutral||input.guard||!input.act)return input;
 const situation=motionSituation(m,f,p,input,v);
 const {gap,motion,toward,same}=situation;
 if(!situation.valid)return input;
 if(!situation.owned && !situation.prop && !situation.counter &&
    aimedKickBand(m,f,p,input))return {...input,aimKick:true};
 if(f.mode==="grip"&&p.mode==="held"&&p.target===f.slot&&f.target===p.slot&&same&&input.act==="grapple"&&!input.run&&!liftPending(m,f))
   return {...input,act:"throw"};
 if(f.mode==="throw"&&p.mode==="thrown"&&f.target===p.slot&&p.target===f.slot&&same&&
    f.duration-f.age>=0&&f.duration-f.age<=15&&motion<.48){
   // Explicit Run + Jump books the existing senton after this release.
   // The authoritative landing queue still rechecks the same target.
   if(input.run&&input.act==="jump"&&motion<.3&&f.stamina>=18)
     return {...input,act:"fly",run:false,x:0,z:0};
   const follow=!input.run&&({kick:"kung",punch:"smack"}[input.act]);
   if(follow)return {...input,act:follow};
 }
 // Distinguish the optional aerial ground follow-up from ordinary Jump
 // (which may cover) and from a directional running leap.
 if(p.mode==="down"&&same&&input.act==="jump"&&input.run&&motion<.3){
   const candidate={...input,act:"fly",run:false,x:0,z:0};
   if(f.mode==="ready"&&groundLegal(m,f,p,candidate))return candidate;
   // Reserve an explicit post-knockdown edge through the existing ground
   // queue. The engine still owns landing, target, range, and cost checks.
   const ownsRecovery=f.mode==="attack"&&f.target===p.slot&&f.hit&&
     f.duration-f.age-1>=0&&f.duration-f.age-1<=22;
   if((f.mode==="ready"&&p.age<24)||ownsRecovery){
     const landed={...p,age:Math.max(24,p.age)};
     if(groundLegal(m,{...f,mode:"ready"},landed,candidate))return candidate;
   }
 }
 // A running jump already owns its flight line. A centered stick may
 // request a rush when facing the rival, even after releasing Run.
 if(situation.airborneRush&&
    ["ready","stun","attack","taunt"].includes(p.mode)&&
    ["punch","kick"].includes(input.act)&&gap>=.70&&gap<=2.6){
   const candidate=selectAssistedRush(m,f,p,input,v,earlyRoute,gap,.70,acceleration);
   if(candidate)return candidate;
 }
 if(f.mode==="perched"&&input.act==="corner"&&!input.run)return {...input,act:"action",x:0,z:0};
 if(f.mode==="perched"){
   // Leave native controls intact for the match clock and replay recorder.
   if(m.options.directRoutes==="ring-v2" && directRoute(m,f,p,input))return input;
   if(!situation.diveAssist||(input.act==="slam"&&p.flight&&f.guardContact?.parry))return input;
   return perchedAttackInput(f,p,input,v,gap);
 }
 if(f.mode!=="ready")return input;
 if(situation.nearCorner&&!situation.prop&&!situation.owned&&["action","corner"].includes(input.act)&&!input.run&&
    (input.act==="corner" || (motion<.3&&!coverLegal(m,f,p)&&!(f.hype>=75&&same&&gap<2.2)))){
   return {...input,act:"action",x:-Math.sign(f.x),z:-Math.sign(f.z)};
 }
 const attackable=["ready","stun","attack","taunt"].includes(p.mode)&&same&&!p.eliminated;
 if(!attackable||situation.prop||situation.owned||situation.counter)return input;
 // Use the actual approach rather than treating a stale sprint flag as momentum.
 if(situation.runningRush&&gap>=.85&&gap<=2.6&&
    ["punch","kick"].includes(input.act)){
   const candidate=selectAssistedRush(m,f,p,input,v,earlyRoute,gap,.85,acceleration);
   if(candidate)return candidate;
 }
 // A forward movement chord on a kick can suppress the existing real step-in.
 // In a narrow local assist window, treat it as an ordinary kick rather than
 // requiring the player to release the stick in the same simulation tick.
 if(input.act==="kick"&&!input.run&&!(f.coast>0||f.rebound>0||f.runTicks>18)&&
    gap>=.85&&gap<=1.65&&motion>=.48&&toward>.86)
   return {...input,x:0,z:0};
 return input;
}

// The HUD predicts the same local translation used for the next physical edge.
// It does not consume an input, arm a queue, or promise an eventual contact.
export function simpleCombatControlAdvice(m,f,p,aim,v,coverLegal,groundLegal,earlyRoute=()=>false,acceleration=null){
 const command=act=>simpleCombatInput(m,f,p,{...aim,act},v,earlyRoute,coverLegal,groundLegal,acceleration);
 const resolve=act=>command(act).act;
 if(f?.mode==="ready" && aimedKickBand(m,f,p,{...aim,act:"kick"})){
   const edge=simpleCombatInput(m,f,p,{...aim,act:"kick"},v,earlyRoute,coverLegal,groundLegal,acceleration);
   if(edge.aimKick){
     const directedKick=pickAimedKick(m,f,p,aimedKickBand(m,f,p,edge));
     if(directedKick)return {kick:directedKick.band==="upper"?"High kick":"Low kick",directedKick};
   }
 }
 if(f?.mode==="perched"){
   const labels={};
   if(m.options.directRoutes==="ring-v2" && p){
     for(const act of ["punch","kick","jump","grapple","headbutt","smack","kung","fly","slam","throw"]){
       const edge={...aim,act};
       const key=directRoute(m,f,p,edge)?.act??resolve(act);
       if(["punch","kick","jump","grapple"].includes(key))
         labels[act==="grapple"?"grab":act]=perchedDive(m.version,f,p,{...edge,act:key}).label;
     }
     return labels;
   }
   for(const [act,alias,word] of [["headbutt","punch","Elbow dive"],["smack","punch","Elbow dive"],
     ["kung","kick","Diving kick"],["fly","jump","Dive"],["slam","grapple","Splash"],["throw","grapple","Splash"]])
     if(resolve(act)===alias)labels[act]=word;
   return Object.keys(labels).length?labels:null;
 }
 if(f?.mode==="grip" && resolve("grapple")==="throw")return {grab:"Throw"};
 if(aim?.run && resolve("jump")==="fly")return {jump:"Senton",queued:f.mode==="throw"||f.mode==="attack"||p.age<24};
 // Prediction may choose a different lane than the raw stick after a
 // repeat. Preview exactly the translated edge that will be recorded.
 const k=command("kick"),j=command("punch");
 const kick=k.act==="kung",punch=j.act==="smack";
 const name=edge=>rushBook[earlyRoute(m,f,p,edge)]?.[0];
 if((f?.mode==="ready"||f?.mode==="jump")&&(kick||punch))return {
   ...(kick?{kick:name(k)??(f.mode==="jump"?"Flying kick":"Running kick")}:{}),
   ...(punch?{punch:name(j)??(f.mode==="jump"?"Flying punch":"Running punch")}:{})};
 return null;
}
