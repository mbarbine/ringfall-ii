// src/simple-combat-input.js
// Local capture translation; record the resulting existing command before stepping.
import {approachIntent,perchedAttackInput} from "./contextual-motion-input.js";
export function simpleCombatInput(m,f,p,input,v,earlyRoute,coverLegal=(_m,_f,p)=>p.mode==="down",groundLegal=()=>false){
 // This adapter only changes explicit local edges before the existing recorder.
 if(m.version<39||m.options.mode!=="singles"||m.pin||m.lock||m.standCount||m.intermission||!f||!p||input.neutral||input.guard||!input.act)return input;
 const x=input.x??0,z=input.z??0,dx=p.x-f.x,dz=p.z-f.z,gap=Math.hypot(dx,dz);
 const motion=Math.hypot(x,z),toward=gap&&motion?(x*dx+z*dz)/(gap*motion):0;
 const same=f.outside===p.outside;
 if(![x,z,dx,dz].every(Number.isFinite)||f.eliminated||p.eliminated)return input;
 if(f.mode==="grip"&&p.mode==="held"&&p.target===f.slot&&f.target===p.slot&&same&&input.act==="grapple"&&!input.run)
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
 const forward=approachIntent(x,z,dx,dz,f.angle??0);
 // A running jump already owns its flight line. A centered stick may
 // request a rush when facing the rival, even after releasing Run.
 if(f.mode==="jump"&&f.jumpRun&&forward&&same&&
    ["ready","stun","attack","taunt"].includes(p.mode)&&
    ["punch","kick"].includes(input.act)&&gap>=.70&&gap<=2.1){
   const candidate={...input,act:input.act==="kick"?"kung":"smack"};
   if(earlyRoute(m,f,p,candidate))return candidate;
 }
 if(f.mode==="perched"&&input.act==="corner"&&!input.run)return {...input,act:"action",x:0,z:0};
 if(f.mode==="perched"){
   if(m.objects?.some(o=>o.owner===f.slot&&o.brokenAt==null)||
      (input.act==="slam"&&p.flight&&f.guardContact?.parry))return input;
   return perchedAttackInput(f,p,input,v,gap);
 }
 if(f.mode!=="ready")return input;
 if(v?.ring&&!f.outside&&["action","corner"].includes(input.act)&&!input.run&&
    Math.abs(f.x)>v.x-.65&&Math.abs(f.z)>v.z-.65&&
    (input.act==="corner" || (motion<.3&&!coverLegal(m,f,p)&&!(f.hype>=75&&same&&gap<2.2)))){
   return {...input,act:"action",x:-Math.sign(f.x),z:-Math.sign(f.z)};
 }
 const attackable=["ready","stun","attack","taunt"].includes(p.mode)&&same&&!p.eliminated;
 if(!attackable||m.objects?.some(o=>o.owner===f.slot&&o.brokenAt==null))return input;
 // Preserve manual sprint, retreat, lateral steering, guard chords and explicit direct attacks.
 const stride=f.runTicks>=9||f.rebound>0||f.coast>0;
 // Guard-return timing owns ordinary strikes, even when the player held Run.
 const counter=f.guardContact&&m.tick-f.guardContact.t>=0&&m.tick-f.guardContact.t<=16;
 const coastAttack=!input.run&&(f.coast>0||f.rebound>0)&&f.speed>1.5;
 if((input.run||coastAttack)&&stride&&!counter&&gap>=.85&&gap<=2.1&&forward&&
    ["punch","kick"].includes(input.act)){
   const act=input.act==="kick"?"kung":"smack";
   const candidate={...input,act};
   if(earlyRoute(m,f,p,candidate))return candidate;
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
export function simpleCombatControlAdvice(m,f,p,aim,v,coverLegal,groundLegal,earlyRoute=()=>false){
 const resolve=act=>simpleCombatInput(m,f,p,{...aim,act},v,earlyRoute,coverLegal,groundLegal).act;
 if(f?.mode==="perched"){
   const labels={};
   for(const [act,alias,word] of [["headbutt","punch","Elbow dive"],["smack","punch","Elbow dive"],
     ["kung","kick","Diving kick"],["fly","jump","Dive"],["slam","grapple","Splash"],["throw","grapple","Splash"]])
     if(resolve(act)===alias)labels[act]=word;
   return Object.keys(labels).length?labels:null;
 }
 if(f?.mode==="grip" && resolve("grapple")==="throw")return {grab:"Throw"};
 if(aim?.run && resolve("jump")==="fly")return {jump:"Senton",queued:f.mode==="throw"||f.mode==="attack"||p.age<24};
 const kick=resolve("kick")==="kung",punch=resolve("punch")==="smack";
 if((f?.mode==="ready"||f?.mode==="jump")&&(kick||punch))return {
   ...(kick?{kick:f.mode==="jump"?"Flying kick":"Running kick"}:{}),
   ...(punch?{punch:f.mode==="jump"?"Flying punch":"Running punch"}:{})};
 return null;
}
