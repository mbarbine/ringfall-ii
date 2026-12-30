// src/presentation-detail.js
// Stable combat-centred directional shadow volume.
export function shadowCoverage(players,venue,quality,mobile,performance=false,active=true){
 const resolution=performance||mobile?1024:2048,full=venue.ring?10:11;
 // Only two live positions are needed for the focused shadow envelope.
 let x=0,z=0,count=0,first,second;
 for(let i=0;i<players.length;i++){
   if(!(i in players))continue;
   const p=players[i];
   if(p==null||p.eliminated||!Number.isFinite(p.x)||!Number.isFinite(p.z))continue;
   x+=p.x;z+=p.z;
   if(++count===1)first=p;
   else if(count===2)second=p;
 }
 x/=Math.max(1,count);z/=Math.max(1,count);
 const focused=active&&quality==="cinema"&&!mobile&&!performance&&count===2;
 const radius=focused?Math.max(Math.hypot(first.x-x,first.z-z),Math.hypot(second.x-x,second.z-z)):0;
 const half=focused?Math.max(7,Math.min(14,Math.ceil((radius+5.4)/2)*2)):full;
 // Cinematic keeps the full venue footprint and texel density, but tracks
 // the active pair just like Cinema instead of leaving them at the map edge.
 const cinematicFollow=active&&quality==="cinematic"&&!mobile&&!performance&&count===2;
 const texel=half*2/resolution,follow=focused||cinematicFollow?1:.38;
 return {resolution,half,x:Math.round(x*follow/texel)*texel,z:Math.round(z*follow/texel)*texel,texel};
}
