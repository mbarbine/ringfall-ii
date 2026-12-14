// src/film-room.js
import {surgeInput} from "./surge.js";
import {blockParty} from "./royal-card.js";
import {createMatch,step,cleanInput} from "./simulation.js";
import {Highlight} from "./broadcast.js";
import {studio} from "./ultra.js";

export const scenes=["dale","mondo","drag","punch","wear","kick","surge","king","queen"];
// Generate short demonstrations with the game engine. No player record,
// unlock, match result, network room or career save is touched.
export function makeReel(scene,seed=scene==="mondo"?738:739){
  const wear=scene==="wear",drag=scene==="drag",punch=scene==="punch";
  const run=scene==="surge",kick=scene==="kick",slot=scene==="queen"?1:0;
  const royal=run || scene==="king" || slot===1;
  const ids=kick?["chad","dale"]:wear?["dale","chad"]:drag?["chad","dale"]:punch?["chad","mondo"]:[scene,"chad"];
  const options=royal?blockParty({seed}):{ids,seed,closeStart:true,venue:"dome",format:"brawl"};
  const game=createMatch({...options,opening:run?"rush":"pocket"});
  const [a,b]=game.players,film=new Highlight(),frames=[];
  if(drag){
    Object.assign(a,{x:.28,z:-1.25,angle:0,stamina:100});
    Object.assign(b,{x:-.9,z:0,angle:-Math.PI/2,mode:"down",duration:300,age:26,landed:true,matSafeUntil:0});
  }else if(!punch && !wear && !kick && !run)game.players[slot].hype=100;
  const count=wear?117:drag?81:punch?59:180;
  for(let t=0;t<=count;t++){
    film.record(game);
    frames.push(film.history.at(-1));
    if(wear && t<count){
      const d=Math.max(.001,Math.hypot(b.x-a.x,b.z-a.z));
      const act=t<75 && a.mode==="ready" && d<1.28?"punch":undefined;
      step(game,[{x:(b.x-a.x)/d,z:(b.z-a.z)/d,act},{}]);
    }else if(t<count){
      const command=run?surgeInput(game,cleanInput(t===5?{run:true,act:"action"}:
        t===9?{act:"jump"}:t===13?{act:"kick"}:{}),true):
        drag?(t===0?{act:"drag"}:{}):t===12?{act:kick?"kick":punch?"punch":"action"}:{};
      step(game,slot?[{},command]:[command,{}]);
    }
  }
  const event=wear?game.events.findLast(e=>e.mark):drag?{slot:0,target:1,t:21,type:"grip",label:"Hair drag"}:
    game.events.find(e=>e.type===(kick||run?"kick":punch?"punch":"signature"));
  if(!event)throw Error("Film room sequence did not reach contact.");
  film.best={event,frames:frames.filter(f=>f.tick>=event.t-90 && f.tick<=event.t+(drag||wear?61:35))};
  return {film,game};
}

const angles=["Auto","Side","Reverse","High","Tight"];
export function transport(get,seek,change){
  const $=id=>document.getElementById("film-"+id);
  function scrub(tick){
    const s=get(); if(!s)return;
    s.playing=false;s.hold=0;s.tick=Math.max(s.start,Math.min(s.end,Math.round(tick)));
    seek();paint(s);
  }
  $("play").onclick=()=>{const s=get();if(!s)return;
    if(s.tick>=s.end){s.tick=s.start;seek();}
    s.playing=!s.playing;s.manual=true;paint(s);
  };
  $("back").onclick=()=>scrub(get().tick-1);
  $("next").onclick=()=>scrub(get().tick+1);
  $("scrub").oninput=e=>scrub(e.target.valueAsNumber);
  $("rate").onchange=e=>{get().rate=Number(e.target.value);get().manual=true;};
  $("loop").onclick=()=>{const s=get();s.loop=!s.loop;s.manual=true;paint(s);};
  $("angle").onclick=()=>{const s=get();s.angle=(s.angle+1)%angles.length;seek();paint(s);};
  $("scene").onchange=e=>change(e.target.value);
  document.getElementById("replay-strip").addEventListener("keydown",e=>{
    if(e.key!=="Escape" && e.code!=="F2")e.stopPropagation();
  });
  function paint(s){
    $("play").textContent=s.playing?"Pause":"Play";
    $("loop").setAttribute("aria-pressed",String(s.loop));
    $("angle").textContent=angles[s.angle];
    $("scrub").value=String(Math.round(s.tick));
    $("frame").value="F "+Math.round(s.tick);
  }
  return {
    start(clip,scene){
      const start=clip.frames[0].tick,end=clip.frames.at(-1).tick;
      const s={tick:start,start,end,hold:0,angle:0,rate:0,playing:true,loop:!!scene,manual:false,scene};
      $("scrub").min=start;$("scrub").max=end;
      $("scene").hidden=!scene;
      if(scene)$("scene").value=scene;
      $("rate").value="0";paint(s);return s;
    },
    frame(s,clip,dt,reduced){
      const distance=Math.abs(s.tick-clip.event.t);
      if(s.playing){
        const speed=s.rate||studio.replay*(distance<10 && !reduced?.32:.81);
        s.tick=Math.min(s.end,s.tick+dt*60*speed);
        if(s.tick>=s.end && (s.hold+=dt)>.6){
          if(s.loop){s.tick=s.start;s.hold=0;seek();}
          else if(s.manual)s.playing=false;
          else return false;
        }
      }else s.manual=true;
      paint(s);return true;
    }
  };
}
