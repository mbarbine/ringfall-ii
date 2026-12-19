// Optional unranked practice. Only observed match events and an actual
// reciprocal rear tie can advance the lesson. The partner uses ordinary input.
export const throwClinicLesson=Object.freeze({
 id:"throw-clinic",title:"Throw clinic",line:"Front throw · Switch behind · German suplex",
 hint:"Start with Grab. Your partner will reset their distance between throws.",
 opening:"pocket",script:Object.freeze({}),
});
const stages=[
 "1/5 · Get close and tap Grab.",
 "2/5 · Tap Slam or Action to release the front throw.",
 "3/5 · Let your partner stand, then tap Grab again.",
 "4/5 · While holding the tie, tap Dodge to switch behind.",
 "5/5 · Centre the stick and press Throw or Action for the German suplex.",
 "Both throws landed. Reset for another run or try them in Quick match.",
];
const hasTie=(f,p)=>f.mode==="grip"&&p.mode==="held"&&f.target===p.slot&&p.target===f.slot;
export function createThrowClinic(m){return {stage:0,serial:m.serial,waiting:false,split:false};}
export function throwClinicCue(g){
 return {complete:g.stage===5,label:g.waiting?"Watch the landing · The throw has to connect.":
   g.split?"Get on the same side of the ropes as your partner, or Reset.":stages[g.stage]};
}
export function throwClinicPartner(g,m){
 const [f,p]=m.players;
 if(g.stage>=5||m.phase!=="live"||f.mode!=="ready"||p.mode!=="ready"||f.outside!==p.outside)return {};
 const dx=f.x-p.x,dz=f.z-p.z,d=Math.hypot(dx,dz);
 return d>1.14?{x:dx/d*.63,z:dz/d*.63}:{};
}
export function observeThrowClinic(g,m){
 const [f,p]=m.players,prior=g.stage,wasWaiting=g.waiting,wasSplit=g.split;
 if(prior>=5)return false;
 const events=m.events.filter(e=>e.n>g.serial);
 g.serial=m.serial;
 const land=events.find(e=>e.slot===f.slot&&e.target===p.slot&&e.type==="throw"&&e.outcome==="hit");
 const tie=hasTie(f,p);
 if(g.stage===0&&tie&&events.some(e=>e.type==="grip"&&e.slot===f.slot&&e.target===p.slot))g.stage=1;
 else if(g.stage===1&&land)g.stage=2;
 else if(g.stage===1&&!tie&&f.mode!=="throw")g.stage=0;
 else if(g.stage===2&&tie&&events.some(e=>e.type==="grip"&&e.slot===f.slot&&e.target===p.slot))g.stage=3;
 else if(g.stage===3&&tie&&f.rear&&p.rear)g.stage=4;
 else if(g.stage===3&&!tie)g.stage=2;
 else if(g.stage===4&&land?.move==="german_suplex")g.stage=5;
 else if(g.stage===4&&!tie&&f.mode!=="throw")g.stage=2;
 g.waiting=(g.stage===1||g.stage===4)&&f.mode==="throw";
 g.split=g.stage<5&&f.outside!==p.outside;
 return g.stage!==prior||g.waiting!==wasWaiting||g.split!==wasSplit;
}
