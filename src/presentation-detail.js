// src/presentation-detail.js
// Stable combat-centred directional shadow volume.
export function shadowCoverage(players,venue,quality,mobile,performance=false,active=true){
 const resolution=performance||mobile?1024:2048,full=venue.ring?10:11;
 const live=players.filter(p=>!p.eliminated&&Number.isFinite(p.x)&&Number.isFinite(p.z));
 let x=0,z=0;for(const p of live){x+=p.x;z+=p.z;}
 x/=Math.max(1,live.length);z/=Math.max(1,live.length);
 const focused=active&&quality==="cinema"&&!mobile&&!performance&&live.length===2;
 const radius=focused?Math.max(...live.map(p=>Math.hypot(p.x-x,p.z-z))):0;
 const half=focused?Math.max(7,Math.min(14,Math.ceil((radius+5.4)/2)*2)):full;
 const texel=half*2/resolution,follow=focused?1:.38;
 return {resolution,half,x:Math.round(x*follow/texel)*texel,z:Math.round(z*follow/texel)*texel,texel};
}
