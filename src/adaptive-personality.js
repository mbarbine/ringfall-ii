// src/adaptive-personality.js
// Experimental, observed-outcome-only utility. No state mutation or outcome RNG.
const profiles={
  "pressure": {
    "kick": -0.06,
    "grab": 0.05,
    "head": 0.04,
    "body": 0.14,
    "leg": 0.02,
    "novelty": 0.8,
    "adapt": 0.8
  },
  "technician": {
    "kick": -0.04,
    "grab": 0.16,
    "head": -0.06,
    "body": 0.06,
    "leg": 0.12,
    "novelty": 1.05,
    "adapt": 1.1
  },
  "counter": {
    "kick": 0.03,
    "grab": -0.04,
    "head": 0.13,
    "body": 0.04,
    "leg": 0.04,
    "novelty": 0.9,
    "adapt": 1.2
  },
  "aerial": {
    "kick": 0.13,
    "grab": -0.1,
    "head": 0.11,
    "body": 0.02,
    "leg": 0.09,
    "novelty": 1.1,
    "adapt": 0.85
  },
  "powerhouse": {
    "kick": -0.09,
    "grab": 0.12,
    "head": 0.01,
    "body": 0.17,
    "leg": -0.03,
    "novelty": 0.72,
    "adapt": 0.72
  },
  "trickster": {
    "kick": 0.08,
    "grab": -0.02,
    "head": 0.04,
    "body": 0.03,
    "leg": 0.13,
    "novelty": 1.25,
    "adapt": 0.95
  },
  "opportunist": {
    "kick": 0.02,
    "grab": 0.02,
    "head": 0.07,
    "body": 0.08,
    "leg": 0.07,
    "novelty": 1,
    "adapt": 1.3
  },
  "balanced": {
    "kick": 0,
    "grab": 0,
    "head": 0.05,
    "body": 0.05,
    "leg": 0.05,
    "novelty": 1,
    "adapt": 1
  }
};
const assignments={
  "chad": "pressure",
  "chad_young": "pressure",
  "holly_claw": "powerhouse",
  "dale": "powerhouse",
  "dale_young": "powerhouse",
  "thomas": "powerhouse",
  "atlas": "powerhouse",
  "wrecking_ball": "powerhouse",
  "sonny": "counter",
  "sonny_young": "counter",
  "steve": "opportunist",
  "vex": "aerial",
  "john": "pressure",
  "justin": "trickster",
  "mondo": "trickster",
  "nova": "technician",
  "gil": "technician",
  "josh": "counter",
  "chelsea": "aerial",
  "brick": "balanced",
  "britt": "opportunist",
  "beer_bandit_bill": "trickster",
  "beer_bandit_ted": "balanced"
};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function personality(id){const key=Object.hasOwn(assignments,id)?assignments[id]:"balanced";return {key,...profiles[key]};}
export function adaptiveProfile({id,slot,tick,stamina,events,read,zoneOf}){
 const p=personality(id),exact=new Map(),families=new Map(),throws=new Map();
 let lastBeat=null,contacts=0,blocked=0,attempts=0;
 const window=720;
 for(let i=events.length-1;i>=Math.max(0,events.length-192);i--){
  const e=events[i],age=tick-e.t;
  if(!Number.isFinite(age)||age<0)continue;
  if(age>window)break;
  if(lastBeat===null&&(e.outcome==="hit"||e.outcome==="block"||e.type==="grip"||e.type==="parry"))lastBeat=e.t;
  if((e.attacker??e.slot)!==slot||typeof e.move!=="string"||!["hit","block","miss"].includes(e.outcome))continue;
  if(attempts>=12)continue;
  attempts++;
  const w=Math.exp(-age/300);
  if(e.outcome==="block"){blocked+=w;continue;}
  if(e.outcome!=="hit")continue;
  contacts++;
  const zone=zoneOf(e.move),key=e.type+":"+zone;
  exact.set(e.move,(exact.get(e.move)??0)+w);
  families.set(key,(families.get(key)??0)+w);
  if(e.type==="throw"||e.type==="signature")throws.set(e.move,(throws.get(e.move)??0)+w);
 }
 const fresh=read&&Number.isFinite(read.t)&&tick-read.t>=0&&tick-read.t<=8&&read.observations>=4;
 const prob=key=>fresh&&Number.isFinite(read[key])?clamp(read[key],0,1):.25;
 const shell=prob("shell"),rush=prob("rush"),retreat=prob("retreat");
 const confidence=fresh?clamp((read.observations-3)/12,0,1):0;
 const defense=clamp(blocked*.18+Math.max(0,shell-.4)*confidence,0,.65);
 const reserve=clamp(stamina/45,0,1);
 return {personality:p.key,contacts,attempts,
  kickBias:clamp(p.kick+defense*.15*p.adapt,-.2,.2)*reserve,
  grabBias:clamp(p.grab+defense*.18*p.adapt,-.16,.24)*reserve,
  closeGap:tick-(lastBeat??0)>165&&stamina>30,
  score:(act,zone,move)=>{
   const preference=Object.hasOwn(p,zone)?p[zone]:0;
   const target=zone==="leg"?defense*.33:zone==="body"?defense*.18:-defense*.22;
   const pursuit=act==="kick"?(retreat-rush)*confidence*.08:0;
   const repeat=Math.min(1.15,(exact.get(move)??0)*.28+(families.get(act+":"+zone)??0)*.17)*p.novelty;
   return clamp((preference+target*p.adapt+pursuit-repeat)*reserve,-1.4,.48);
  },
  releaseScore:move=>-Math.min(1,(throws.get(move)??0)*.34)*p.novelty*reserve
 };
}
