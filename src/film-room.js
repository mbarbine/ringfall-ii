// src/film-room.js
import {surgeInput} from "./surge.js";
import {blockParty} from "./royal-card.js";
import {createMatch,step,cleanInput} from "./simulation.js";
import {Highlight} from "./broadcast.js";
import {studio} from "./ultra.js";

export const scenes=["dale","mondo","drag","punch","wear","kick","surge","king","queen","recovery","trade"];
// Generate short demonstrations with the game engine. No player record,
// unlock, match result, network room or career save is touched.
export function makeReel(scene,seed=scene==="mondo"?738:739){
  if(scene==="recovery" || scene==="trade")return makeExchange(scene);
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

// Use the actual scheduled release and stand-up rather than interpolating
// between poses. The camera can inspect the entire transition in either direction.
function makeExchange(scene) {
  const recovery=scene==="recovery";
  const game=createMatch({ids:recovery?["dale","chad"]:["chad","dale"],
    venue:"dome",format:recovery?"brawl":"standard",mode:"singles",difficulty:"normal",
    opening:recovery?"pocket":"rail",closeStart:true,seed:recovery?739:2});
  const film=new Highlight(),frames=[];
  const last=recovery?201:54;
  for(let tick=0;tick<=last;tick++){
    film.record(game);
    frames.push(film.history.at(-1));
    if(tick===last)break;
    const receiver=game.players[1];
    if(recovery){
      const crawl=receiver.mode==="down" && receiver.age>=32;
      step(game,[tick===0?{act:"slam",pressId:1}:{},crawl
        ? receiver.age===47?{z:1,act:"action",pressId:2}:{z:1} : {}]);
    } else step(game,{0:tick===0?{act:"punch",pressId:1}:{}});
  }
  const event=game.events.find(e=>e.slot===0 && e.type===(recovery?"throw":"punch"));
  if(!event)throw Error("Missing exchange contact");
  film.best={frames,event};
  return {film,game};
}

const angles=["Auto","Side","Reverse","High","Tight"];
// A link names only a built-in sequence, its integer tick and the camera.
// Never carry room credentials, a personal booking or a URL fragment.
export function frameLink(s,href){
  if(!scenes.includes(s.scene))return null;
  const url=new URL(href);
  url.search=new URLSearchParams({film:s.scene,frame:Math.round(s.tick),angle:angles[s.angle].toLowerCase()});
  url.hash="";
  return url.href;
}
export function startShot(clip,scene,query){
  const start=clip.frames[0].tick,end=clip.frames.at(-1).tick;
  const s={tick:start,start,end,impact:clip.event?.t??start,hold:0,angle:0,rate:0,playing:true,loop:!!scene,manual:false,scene};
  if(scenes.includes(scene) && query){
    const frame=query.get("frame");
    if(/^\d{1,6}$/.test(frame)){
      s.tick=Math.max(start,Math.min(end,Number(frame)));
      s.playing=false;s.manual=true;
    }
    s.angle=Math.max(0,angles.findIndex(a=>a.toLowerCase()===query.get("angle")?.toLowerCase()));
  }
  return s;
}
export function transport(get,seek,change){
  const $=id=>document.getElementById("film-"+id);
  let copied;
  function clearLink(){
    clearTimeout(copied);
    $("link").hidden=true;
    $("copy").textContent="Copy frame link";
  }
  function scrub(tick){
    const s=get(); if(!s)return;
    clearLink();
    s.playing=false;s.manual=true;s.hold=0;s.tick=Math.max(s.start,Math.min(s.end,Math.round(tick)));
    seek();paint(s);
  }
  $("copy").onclick=async()=>{
    const s=get();
    if(!s?.scene)return;
    if(s.playing)scrub(s.tick);
    const url=frameLink(s,location.href);
    const current=()=>get()===s && !s.playing && frameLink(s,location.href)===url;
    try{
      await navigator.clipboard.writeText(url);
      if(!current())return;
      clearLink();
      $("copy").textContent="Link copied";
      copied=setTimeout(clearLink,2000);
    }catch{
      if(!current())return;
      $("link").value=url;$("link").hidden=false;$("link").select();
    }
  };
  $("play").onclick=()=>{const s=get();if(!s)return;
    if(s.playing)return scrub(s.tick);
    clearLink();
    if(s.tick>=s.end){s.tick=s.start;s.hold=0;seek();}
    s.playing=!s.playing;s.manual=true;paint(s);
  };
  $("impact").onclick=()=>scrub(get().impact);
  $("back").onclick=()=>scrub(get().tick-1);
  $("next").onclick=()=>scrub(get().tick+1);
  $("scrub").oninput=e=>scrub(e.target.valueAsNumber);
  $("rate").onchange=e=>{get().rate=Number(e.target.value);get().manual=true;};
  $("loop").onclick=()=>{const s=get();s.loop=!s.loop;s.manual=true;paint(s);};
  $("angle").onclick=()=>{const s=get();clearLink();s.angle=(s.angle+1)%angles.length;seek();paint(s);};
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
    start(clip,scene,query){
      const s=startShot(clip,scene,query);
      clearLink();
      $("copy").hidden=!scene;
      document.getElementById("impact-title").hidden=!!scene;
      $("scrub").min=s.start;$("scrub").max=s.end;
      $("scene").hidden=!scene;
      if(scene)$("scene").value=scene;
      $("rate").value="0";paint(s);return s;
    },
    frame(s,clip,dt,reduced){
      const previous=Math.round(s.tick);
      if(s.playing){
        // Ramp the replay clock into and out of a hit. A constant-rate
        // review and the reduced-motion setting retain their exact speed.
        const distance=Math.abs(s.tick-clip.event.t);
        const x=Math.max(0,Math.min(1,(distance-4)/14));
        const speed=s.rate||studio.replay*(reduced?.81:.32+.49*x*x*(3-2*x));
        // Only time after presenting the last frame counts toward its hold.
        if(s.tick<s.end)s.tick=Math.min(s.end,s.tick+dt*60*speed);
        else if((s.hold+=dt)>=.6){
          if(s.loop){s.tick=s.start;s.hold=0;seek();}
          else if(s.manual)s.playing=false;
          else return false;
        }
        if(!s.playing || previous!==Math.round(s.tick))paint(s);
      }else s.manual=true;
      return true;
    }
  };
}
