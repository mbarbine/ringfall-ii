// src/aerial-response.js
// Two receipts describe one dive. The strike owns damage, the landing owns
// the surface. Pair by tick and participants before adding a reaction.
const profiles={
 aerial:{roll:.29,fold:.14,force:1.13,rate:.64,heat:3},
 aerial_kick:{roll:.17,fold:.22,force:.96,rate:.76,heat:1},
 aerial_elbow:{roll:.32,fold:.19,force:1.19,rate:.57,heat:4},
 frog_splash:{roll:.08,fold:.27,force:1.29,rate:.51,heat:6}
};
export function diveProfile(e){
 if(e?.type!=='dive-hit'||e.contact?.kind!=='aerial'||e.contact.outcome!=='hit'||!Object.hasOwn(profiles,e.move))return null;
 return profiles[e.move];
}
export function diveResponse(m,f){
 if(m.version<39||f.mode!=='down'||f.wake||!f.damageMap)return null;
 const t=f.damageMap.t,age=m.tick-t;
 if(age<0||age>55||f.actionStartedAt!==t)return null;
 const event=m.events.findLast(e=>e.t===t&&e.target===f.slot&&diveProfile(e));
 if(!event)return null;
 const hit=m.events.findLast(e=>e.t===t&&e.move===event.move&&e.attacker===event.slot&&e.defender===f.slot&&e.outcome==='hit'&&e.loss>0);
 if(!hit)return null;
 const profile=profiles[event.move];
 const sore=Math.max(...(f.damageMap.body??[0]))>.58;
 const side=f.sell?.side??1;
 return {id:event.move,age,side,force:profile.force*(sore?1.09:1),
  roll:profile.roll,fold:profile.fold*(sore?1.12:1),axis:hit.axis};
}
