// src/arena-signage.js
// Arena displays read completed calls and public match state. They never book
// an outcome, advance a count, or draw from the match's random stream.
import {fighters,venues} from "./league.js";
import {targets} from "./wild-card.js";
import {spectator} from "./audience.js";
import {cueOutcome} from "./phase-maturity.js";

export const signageEventLimit=96;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const modulo=(n,d)=>((n%d)+d)%d;
const hometown={dome:"FRONT ROYAL",turkey_dome:"TURKEY DOME",yard:"THE BACKYARD",
  backstage:"BEHIND THE CURTAIN",underground:"FRWF UNDERGROUND"};
const localLines={
  dome:["FRONT ROYAL. FULL VOLUME.","THE VALLEY SHOWED UP","YOUR LOCAL FIGHT NIGHT"],
  turkey_dome:["WELCOME TO THE TURKEY DOME","GOOD SEATS. BIG EXPECTATIONS.","THE RAFTERS ARE LISTENING"],
  yard:["FRWF IN THE BACKYARD","NEIGHBORS HAVE QUESTIONS","SMALL YARD. LONG NIGHT."],
  backstage:["THE SHOW GOES ON BACK HERE","MIND THE EQUIPMENT","BEHIND THE CURTAIN. STILL FRWF."],
  underground:["WELCOME TO THE UNDERGROUND","CLOSE QUARTERS. LOUD ROOM.","THE VALLEY HAS A BASEMENT"],
};
const moments={
  "near-fall":["SHOULDER UP AT TWO","STILL TWO",88,174],
  "rope-save":["SAVED AT THE ROPES","ROPE SAVE",85,156],
  "pin-save":["THE COUNT IS BROKEN","PIN SAVE",85,144],
  reversal:["THE TABLES TURN","REVERSAL",76,132],
  escape:["OUT OF TROUBLE","ESCAPE",72,120],
  rally:["STILL IN THIS","RALLY",73,138],
  submission:["TAP OUT","SUBMISSION",90,150],
  break:["THROUGH THE TABLE","TABLE BREAK",78,144],
  "gear-break":["HARDWARE GIVES OUT","GEAR BREAK",68,126],
  "gear-stop":["THE HARDWARE IS STOPPED","GEAR STOP",66,102],
  "gear-clang":["METAL MEETS METAL","CLANG",60,102],
  "team-finish":["TEAMWORK CONNECTS","TEAM FINISH",76,132],
  "dive-hit":["FLIGHT CONNECTS","AIR TIME",72,120],
  "corner-hit":["FROM THE CORNER","CORNER HIT",70,120],
  "chain-slam":["THE CHAIN CONNECTS","CHAIN SLAM",70,120],
  signature:["SIGNATURE CONNECTS","SIGNATURE",72,126],
  throw:["DOWN TO THE CANVAS","BIG THROW",61,108],
  combo:["PUTTING IT TOGETHER","COMBINATION",57,108],
  elimination:["OUT OF THE MATCH","ELIMINATION",83,156],
  "fan-in":["COMPANY AT RINGSIDE","UNEXPECTED GUEST",63,120],
  "fan-out":["BACK TO THE SEATS","GUEST DEPARTS",65,120],
  "fan-aid":["HELP FROM RINGSIDE","RINGSIDE HELP",63,120],
  "fan-ko":["RINGSIDE INTERRUPTION ENDS","BACK TO THE MATCH",65,120],
};
const impactKinds=new Set(["signature","throw","dive-hit","corner-hit","chain-slam","team-finish","punch","kick"]);

export function signageText(value,limit=60){
  if(typeof value!=="string")return "";
  const text=value.replace(/[\u0000-\u001f\u007f-\u009f]/g," ").replace(/\s+/g," ").trim();
  const chars=Array.from(text);
  return chars.length>limit?chars.slice(0,Math.max(0,limit-1)).join("")+"…":text;
}
const name=(m,slot)=>{
  const f=m.players?.[slot];
  return f?signageText(f.design?.name??fighters[f.id]?.name??"WRESTLER",40):"FRWF";
};
const observed=(m,e)=>Number.isFinite(e?.t)&&e.t<=m.tick;
const scoreLine=m=>Array.isArray(m.score)?m.score.map(n=>Number.isFinite(n)?Math.max(0,Math.trunc(n)):0).join(" – "):"";
const cardScore=m=>{
  const target=m.race&&targets[m.options?.contract];
  return target?signageText(target.name+"  "+m.race.scores.join(" – "),60):"";
};
function output(m,data){
  return {event:null,slot:null,team:null,t:null,count:null,priority:0,...data,
    title:signageText(data.title,48),short:signageText(data.short??data.title,24),
    sub:signageText(data.sub??"FRWF / RINGFALL II",72),
    venue:hometown[m.options?.venue]??"FRONT ROYAL",score:cardScore(m)};
}

function countCue(m,count,standing){
  const start=m.tick-Math.max(0,count.age??0),events=m.events??[];
  let call=null;
  for(let i=events.length-1;i>=Math.max(0,events.length-signageEventLimit);i--){
    const e=events[i];
    if(!observed(m,e)||e.t<start||e.slot!==count.attacker||e.target!==count.defender)continue;
    // A practice retry can share its tick with the outgoing third count.
    // The new cover/press marker ends that earlier cycle in event order.
    if(["cover","press","standing-count"].includes(e.type))break;
    if(e.type!=="count")continue;
    const n=typeof e.label==="string"&&/^\d{1,2}$/.test(e.label)?Number(e.label):NaN;
    if(!Number.isInteger(n)||n<1||n>(standing?10:3))continue;
    if(!call||e.t>call.t)call={event:e,t:e.t,n};
  }
  const entry=!standing&&count.path&&count.entry<count.path.duration;
  return output(m,{kind:standing?"standing-count":"count",priority:96,
    title:call?"COUNT "+call.n:standing?"STANDING TEN-COUNT":entry?"GOING FOR THE COVER":"SHOULDERS DOWN",
    short:call?["","ONE","TWO","THREE","FOUR","FIVE","SIX","SEVEN","EIGHT","NINE","TEN"][call.n]:standing?"TEN-COUNT":entry?"COVER ATTEMPT":"COVER",
    sub:name(m,count.defender)+(standing?" · BEAT THE COUNT":" · THE REFEREE IS WATCHING"),
    slot:count.defender,event:call?.event??null,t:call?.t??start,count:call?.n??0});
}

function eventCue(m,event,eventIndex){
  const age=m.tick-event.t,outcome=cueOutcome(event)??(event.contact?cueOutcome(event.contact):null);
  const attacker=event.attacker??event.slot,defender=event.defender??event.target;
  if(outcome){
    // Ordinary jabs do not constantly replace the feature board. A failed
    // spectacle still receives its truthful, quieter call.
    if(!impactKinds.has(event.type)||!["signature","throw","dive-hit","corner-hit","chain-slam","team-finish"].includes(event.type))return null;
    if(age>=96)return null;
    return output(m,{kind:outcome,priority:outcome==="block"?63:59,
      title:outcome==="block"?"THE ATTACK IS BLOCKED":"NO CONTACT",short:outcome==="block"?"BLOCKED":"MISSED",
      sub:name(m,outcome==="block"?defender:attacker),slot:outcome==="block"?defender:attacker,event,t:event.t});
  }
  if(event.type==="dive-miss"||event.type==="miss"){
    if(age>=96)return null;
    return output(m,{kind:"miss",priority:59,title:"NO CONTACT",short:"MISSED",sub:name(m,attacker),slot:attacker,event,t:event.t});
  }
  if(event.type==="round"){
    if(age>=156)return null;
    return output(m,{kind:"round",priority:91,title:"FALL TO "+name(m,event.slot),short:"FALL AWARDED",
      sub:scoreLine(m)+" · BACK TO CENTER",slot:event.slot,event,t:event.t});
  }
  if(event.riposte&&event.outcome==="hit"){
    if(age>=120)return null;
    return output(m,{kind:"counter",priority:75,title:"THE ANSWER CONNECTS",short:"COUNTER",sub:name(m,attacker),slot:attacker,event,t:event.t});
  }
  const detail=moments[event.type];
  if(!detail||age>=detail[3])return null;
  // Contact fields distinguish native hits from speculative/incomplete
  // packets. Pure call events (near-fall, rope-save, reversal) need no hit.
  if(["signature","throw","dive-hit","corner-hit"].includes(event.type)&&
    event.outcome!=="hit"&&event.damage==null&&event.deck==null)return null;
  let [title,short,priority]=detail;
  if(event.type==="break"){
    const table=event.prop==="table"||event.prop==null&&/^through the table$/i.test(event.label??"");
    if(!table){title=event.label||"SCENERY GIVES WAY";short="SCENERY BREAK";}
  }
  if(event.type==="near-fall"){
    const events=m.events??[];
    let two=false;
    for(let i=eventIndex-1;i>=Math.max(0,eventIndex-signageEventLimit);i--){
      const prior=events[i];
      if(!observed(m,prior)||prior.t>event.t||prior.t<event.t-180||
        prior.slot!==event.target||prior.target!==event.slot)continue;
      if(["cover","press"].includes(prior.type))break;
      if(prior.type==="count"&&prior.label==="2"){two=true;break;}
    }
    if(!two){title="SHOULDER UP";short="NEAR FALL";}
  }
  const subject=event.type==="elimination"?defender:attacker;
  const sub=impactKinds.has(event.type)&&event.label?name(m,attacker)+" · "+signageText(event.label,40):name(m,subject);
  return output(m,{kind:event.type,title,short,sub,priority,slot:subject,event,t:event.t});
}

// Select one legible moment. A small follow-up cannot erase a near-fall,
// while a new official count or a result always takes over immediately.
export function arenaSignage(m){
  const result=m.result;
  if(result&&Number.isFinite(result.tick)&&result.tick<=m.tick){
    const won=result.winner!=null&&!!m.players[result.winner];
    const practice=m.options?.mode==="training";
    const team=won&&m.options?.mode==="tag"&&Number.isInteger(result.team)&&result.team>=0&&result.team<2?result.team:null;
    const title=practice?result.method:won?(team!=null?"TEAM "+(team+1):name(m,result.winner))+" WINS":"MATCH DRAWN";
    const method=signageText(result.method,48)+(m.score?.some(n=>n>0)?" · "+scoreLine(m):"");
    const teamNames=team!=null?m.players.map((p,i)=>i%2===team?signageText(name(m,i),23):null).filter(Boolean).join(" + "):"";
    return output(m,{kind:"result",priority:100,title,short:practice?"PRACTICE":won?"WINNER":"DRAW",
      sub:practice?"FRWF TRAINING":teamNames?teamNames+" · "+method:method,
      slot:won?result.winner:null,team,t:result.tick});
  }
  if(m.intermission&&Number.isFinite(m.intermission.t)&&m.intermission.t<=m.tick)
    return output(m,{kind:"round",priority:98,title:"FALL TO "+name(m,m.intermission.slot),short:"FALL AWARDED",
      sub:scoreLine(m)+" · "+m.intermission.method,slot:m.intermission.slot,t:m.intermission.t});
  if(m.pin)return countCue(m,m.pin,false);
  if(m.standCount)return countCue(m,m.standCount,true);
  let best=null;
  const events=m.events??[];
  for(let i=events.length-1;i>=Math.max(0,events.length-signageEventLimit);i--){
    const event=events[i];
    if(!observed(m,event)||m.tick-event.t>=180)continue;
    const cue=eventCue(m,event,i);
    if(cue&&(!best||cue.priority>best.priority||cue.priority===best.priority&&cue.t>best.t))best=cue;
  }
  if(best)return best;
  const venue=venues[m.options?.venue]??venues.dome,seed=(m.options?.seed??0)>>>0;
  const beat=Math.floor(Math.max(0,m.tick)/960),lines=localLines[m.options?.venue]??localLines.dome;
  if(m.race&&targets[m.options?.contract]){
    const target=targets[m.options.contract];
    return output(m,{kind:"score",title:cardScore(m),short:target.name,sub:target.task});
  }
  if(m.options?.mode==="training")return output(m,{kind:"practice",title:"TIME TO WORK",short:"PRACTICE",sub:venue.name+" · FRWF TRAINING"});
  if(m.showground)return output(m,{kind:"venue",title:venue.name,short:"FRWF",sub:lines[(seed>>>5)%lines.length]});
  const alive=m.players.filter(p=>!p.eliminated);
  const ready=alive.length>1&&alive.every(p=>p.mode==="ready");
  if(ready&&beat%3===2)
    return output(m,{kind:"reset",title:"PICK YOUR MOMENT",short:"EYES ON THE RING",sub:lines[(beat+seed)%lines.length]});
  return output(m,{kind:"venue",title:beat%2?lines[(beat+(seed>>>3))%lines.length]:venue.name,
    short:"FRWF / RINGFALL II",sub:beat%2?venue.name:lines[(beat+seed)%lines.length]});
}

const voiceNames=["supporter","tactician","local","dry","enthusiast"];
export function signIdentity(seed,index,count){
  const i=modulo(Math.trunc(index)||0,5),fan=spectator((seed??0)>>>0,1024+i,Math.max(1,count));
  return {voice:voiceNames[i],favorite:fan.favorite,delay:Math.round(6+fan.delay*24),phase:fan.phase,variant:((seed??0)>>>5)+i};
}
const idleWords={
  supporter:["LET'S GO!","KEEP GOING","YOUR MOMENT"],
  tactician:["WATCH THE FEET","HANDS UP","TAKE YOUR TIME"],
  enthusiast:["ONE MORE!","MAKE IT COUNT","WE'RE STILL HERE"],
};
const localSigns=[["FRONT ROYAL","SHOWED UP"],["THE VALLEY","IS WATCHING"],["ROUTE 340","WORTH THE DRIVE"]];
const drySigns=[["I DROVE","FOR THIS"],["THIS IS","MY QUIET NIGHT"],["FRONT ROW","EXPERT"],["NO NOTES","YET"]];
const chants={
  "near-fall":["STILL HERE!","STILL TWO?"],"rope-save":["STILL IN!","SO CLOSE"],
  "pin-save":["GOOD SAVE!","NOT YET"],reversal:["THERE IT IS!","SAW THAT"],
  escape:["OUT OF THERE!","NOT OVER"],rally:["STILL HERE!","WHAT A MATCH"],
  counter:["THERE'S THE ANSWER","BACK AND FORTH"],miss:["NEXT ONE!","THAT WAS CLOSE"],
  block:["HANDS UP!","WORK FOR IT"],break:["THE TABLE?!","THAT WAS LOUD"],
  "gear-break":["WELL THEN.","THAT WAS LOUD"],"gear-stop":["GOOD STOP!","SAW THAT"],
  "gear-clang":["CLANG!","CLANG!"],elimination:["STILL WATCHING","ONE DOWN"],
  "fan-in":["WHO IS THAT?","WHO IS THAT?"],"fan-out":["BACK TO YOUR SEAT","BACK TO YOUR SEAT"],
  "fan-aid":["WE SAW THAT","WE SAW THAT"],"fan-ko":["WELL THEN.","WELL THEN."],
  round:["ONE FALL!","NOT OVER"],submission:["THAT'S IT!","GOOD EFFORT"],
};
const hitChants={
  supporter:["YES!","KEEP GOING"],tactician:["NICELY DONE","RESET. BREATHE."],
  local:["VALLEY APPROVED","GOOD FIGHT NIGHT"],dry:["WELL THEN.","I SAW THAT."],
  enthusiast:["ONE MORE!","WHAT A MATCH"],
};
const resultChants={
  supporter:["OUR NIGHT!","GOOD MATCH"],tactician:["WELL EARNED","RESPECT"],
  local:["THE VALLEY ROARS","GOOD FIGHT NIGHT"],dry:["NO NOTES.","FAIR ENOUGH."],
  enthusiast:["ONE FOR US!","RUN IT BACK"],
};
function spokenReaction(cue,voice,ourSide){
  const side=ourSide?0:1,index=voiceNames.indexOf(voice);
  if(cue.kind==="near-fall"){
    if(ourSide)return ["STILL HERE!","SHOULDER UP!","VALLEY STILL HERE","NOT FINISHED.","KEEP FIGHTING!"][index];
    return (cue.short==="STILL TWO"?["STILL TWO?","ONLY TWO","THAT CLOSE","STILL TWO?","SO CLOSE!"]:
      ["SO CLOSE","SHOULDER UP","THAT CLOSE","NOT YET.","SO CLOSE!"])[index];
  }
  if(cue.kind==="elimination")return (ourSide?
    ["STILL WATCHING","GOOD EFFORT","VALLEY RESPECT","STAYED FOR THIS","NEXT TIME!"]:
    ["ONE DOWN","FIELD NARROWS","KEEP IT GOING","WELL THEN.","WHAT A MATCH"])[index];
  if(cue.kind==="reversal"||cue.kind==="counter"){
    if(voice==="tactician")return ourSide?"NICE ANSWER":"WATCH THE TURN";
    if(voice==="dry")return ourSide?"THAT CHANGED.":"I SAW THAT.";
    if(voice==="local")return ourSide?"VALLEY APPROVED":"KEEP WATCHING";
    if(voice==="enthusiast")return ourSide?"BACK IN IT!":"WHAT A TURN";
  }
  if(cue.kind==="break"&&cue.short!=="TABLE BREAK")return ourSide?"THAT GAVE WAY":"THAT WAS LOUD";
  return chants[cue.kind]?.[side]??hitChants[voice][side];
}

export function fanSignage(m,index,cue=arenaSignage(m)){
  const identity=signIdentity(m.options?.seed,index,m.players.length),tick=Math.max(0,m.tick);
  const phase=Math.floor((tick+index*113)/1080)+identity.variant;
  let top=name(m,identity.favorite),bottom;
  if(identity.voice==="local") [top,bottom]=localSigns[modulo(phase,localSigns.length)];
  else if(identity.voice==="dry") [top,bottom]=drySigns[modulo(phase,drySigns.length)];
  else bottom=idleWords[identity.voice][modulo(phase,3)];
  const age=cue.t==null?Infinity:m.tick-cue.t-identity.delay;
  const ongoing=cue.kind==="count"||cue.kind==="standing-count"||cue.kind==="result";
  const response=Number.isFinite(age)&&age>=0&&(ongoing||age<162)&&cue.priority>0;
  let lift=0;
  if(response){
    const ourSide=cue.team!=null?identity.favorite%2===cue.team:
      cue.slot===identity.favorite||cue.slot!=null&&m.options?.mode==="tag"&&cue.slot%2===identity.favorite%2;
    top=cue.slot==null?"FRWF":name(m,cue.slot);
    if(cue.kind==="result"){
      top=m.options?.mode==="training"?"GOOD WORK":cue.slot==null?"WHAT A MATCH":cue.team!=null?"TEAM "+(cue.team+1):name(m,cue.slot);
      bottom=m.options?.mode==="training"?"KEEP AT IT":cue.slot==null?
        ["RUN IT BACK","ONE MORE?","STILL WATCHING","NO COMPLAINTS","WHAT A NIGHT"][voiceNames.indexOf(identity.voice)]:
        resultChants[identity.voice][ourSide?0:1];
    }else if(cue.kind==="count"||cue.kind==="standing-count"){
      top=cue.count?"THE COUNT":name(m,identity.favorite);
      bottom=cue.count?cue.short+"!":ourSide?"GET UP!":"COUNT IT!";
    }else bottom=spokenReaction(cue,identity.voice,ourSide);
    lift=clamp(age/18,0,1)*(ongoing?1:1-clamp((age-108)/54,0,1));
  }
  return {top:signageText(top,26),bottom:signageText(bottom,24),lift,response,
    favorite:identity.favorite,voice:identity.voice,phase:identity.phase,kind:response?cue.kind:"support"};
}
