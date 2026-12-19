// src/simple-combat-input.js
// Local capture translation; record the resulting existing command before stepping.
export function simpleCombatInput(m,f,p,input,v,earlyRoute){
 if(m.version<39||m.options.mode!=="singles"||m.pin||m.lock||m.standCount||m.intermission||!f||!p||input.neutral||input.guard||!input.act)return input;
 const x=input.x??0,z=input.z??0,dx=p.x-f.x,dz=p.z-f.z,gap=Math.hypot(dx,dz);
 const motion=Math.hypot(x,z),toward=gap&&motion?(x*dx+z*dz)/(gap*motion):0;
 const same=f.outside===p.outside;
 if(f.mode==="grip"&&p.mode==="held"&&p.target===f.slot&&f.target===p.slot&&same&&input.act==="grapple"&&!input.run)
   return {...input,act:"throw"};
 if(f.mode!=="ready")return input;
 if(v?.ring&&!f.outside&&input.act==="action"&&!input.run&&motion<.3&&
    Math.abs(f.x)>v.x-.65&&Math.abs(f.z)>v.z-.65&&p.mode!=="down"&&!(f.hype>=75&&same&&gap<2.2))
   return {...input,x:-Math.sign(f.x),z:-Math.sign(f.z)};
 const attackable=["ready","stun","attack","taunt"].includes(p.mode)&&same&&!p.eliminated;
 if(!attackable||m.objects?.some(o=>o.owner===f.slot&&o.brokenAt==null))return input;
 // Preserve manual sprint, retreat, lateral steering, guard chords and explicit direct attacks.
 if(input.run&&f.runTicks>=9&&f.runTicks<=18&&gap>=.85&&gap<=2.1&&toward>.75&&
    ["punch","kick"].includes(input.act)){
   const act=input.act==="kick"?"kung":"smack";
   const candidate={...input,act};
   if(earlyRoute(m,f,p,candidate))return candidate;
 }
 // A forward movement chord on a kick can suppress the existing real step-in.
 // In a narrow local assist window, treat it as an ordinary kick rather than
 // requiring the player to release the stick in the same simulation tick.
 if(input.act==="kick"&&!input.run&&!(f.coast>0||f.rebound>0||f.runTicks>18)&&
    gap>=.85&&gap<=1.5&&motion>=.48&&toward>.94)
   return {...input,x:0,z:0};
 return input;
}
