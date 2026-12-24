// src/seed-book.js
import {currentRules,fighters,venues,unlocked} from "./league.js";
import {design} from "./creations.js";
import {targets} from "./wild-card.js";
import {normalizeAdrenalineTuning} from "./adrenaline.js";
import {revealDeskSection} from "./desk-navigation.js";

const key="seed-book-v1",recentLimit=8,pinLimit=6;
const formats=["standard","sprint","brawl","best-of-three","ironman","ironman-5"];
const openings=["rail","back","space","pocket","rush"];
const named=(set,id)=>typeof id==="string" && Object.hasOwn(set,id);

// Treat an imported link and a local entry identically. Reconstruct only
// match inputs, never scores, room roles, career state or a command stream.
export function booking(input,flags={}){
  if(!input || input.mode!=="singles" || input.rules!==currentRules ||
     !Array.isArray(input.ids) || input.ids.length!==2 ||
     !Number.isInteger(input.seed) || input.seed<0 || input.seed>0xffffffff ||
     !named(venues,input.venue) || !formats.includes(input.format) ||
     !["normal","rookie","hard"].includes(input.difficulty) ||
     !Array.isArray(input.designs) || input.designs.length!==2)return null;
  const {seed,venue,format,difficulty}=input;
  const ids=[...input.ids],designs=[];
  for(const [i,id] of ids.entries()){
    if(!named(fighters,id) || !unlocked(fighters[id],flags))return null;
    const raw=input.designs[i],d=design(raw);
    if(raw!==null && (!d || d.base!==id || !unlocked(fighters[d.motion],flags)))return null;
    designs.push(d);
  }
  const result={mode:"singles",rules:currentRules,seed,venue,format,difficulty,ids,designs};
  if(input.adrenaline!==undefined){
    const tuning=normalizeAdrenalineTuning(input.adrenaline);
    if(!tuning)return null;
    result.adrenaline=tuning;
  }
  if(input.closeStart===true)result.closeStart=true;
  if(input.intent==="classic")result.intent="classic";
  if(input.opening!==undefined){
    if(!result.closeStart || !openings.includes(input.opening))return null;
    result.opening=input.opening;
  }
  if(input.contract!==undefined){
    if(!result.closeStart || result.intent || !named(targets,input.contract))return null;
    result.contract=input.contract;
  }
  if([0,1,2,3].includes(input.discipline))result.discipline=input.discipline;
  if(["angle","press","circle"].includes(input.reply))result.reply=input.reply;
  if(["pressure","variety","counter"].includes(input.strategy))result.strategy=input.strategy;
  if(input.scouting){
    result.scouting={};
    for(const k of ["guard","grip","strike"]){
      const v=input.scouting[k];
      if(!Number.isFinite(v) || v<0 || v>.65)return null;
      result.scouting[k]=v;
    }
  }
  return result;
}

// The fragment never accompanies the HTTP request. Only the booking itself
// travels with the link. Unicode names must survive a round trip.
export function bookingHash(card){
  return "#booking="+encodeURIComponent(JSON.stringify(card));
}
export function readBooking(hash,flags={}){
  if(typeof hash!=="string" || hash.length>4096 || !hash.startsWith("#booking="))return null;
  try{return booking(JSON.parse(decodeURIComponent(hash.slice(9))),flags);}
  catch{return null;}
}
export function remember(cards,card,limit=recentLimit){
  const id=bookingHash(card);
  return [card,...cards.filter(c=>bookingHash(c)!==id)].slice(0,limit);
}

export function installSeedBook(storage,play){
  const flags=()=>storage.get("unlocks",{})??{};
  const saved=storage.get(key,{});
  const restore=(list,limit)=>Array.isArray(list)?list.slice(0,limit)
    .map(c=>booking(c,flags())).filter(Boolean):[];
  let recent=restore(saved?.recent,recentLimit),pins=restore(saved?.pins,pinLimit);
  const panel=document.createElement("details");
  panel.id="seed-book";
  panel.innerHTML=`
    <summary>Saved matchups <span></span></summary>
    <section aria-label="Saved matchups">
      <p>Play the same opening, or roll a new seed to change the crowd, outfits and opponent decisions. Your inputs decide the finish.</p>
      <select aria-label="Matchup and seed"></select>
      <div class="seed-actions">
        <button type="button" data-book="play">Play again</button>
        <button type="button" data-book="roll">New seed</button>
        <button type="button" data-book="pin">Pin</button>
        <button type="button" data-book="copy">Copy link</button>
      </div>
      <p class="seed-status" role="status"></p>
      <input readonly aria-label="Matchup link" hidden>
    </section>`;
  document.getElementById("daily").after(panel);
  const select=panel.querySelector("select"),summary=panel.querySelector("summary span");
  const status=panel.querySelector(".seed-status"),fallback=panel.querySelector("input");
  const btn=name=>panel.querySelector('[data-book="'+name+'"]');
  let shared=null,entries=[];
  const current=()=>entries[select.selectedIndex];
  const pinned=c=>pins.some(p=>bookingHash(p)===bookingHash(c));
  function update(){
    const c=current();
    fallback.hidden=true;
    for(const button of panel.querySelectorAll("button"))button.disabled=!c;
    select.disabled=!c;
    btn("pin").textContent=c && pinned(c)?"Unpin":"Pin";
    status.textContent=c?[venues[c.venue].name,c.format,c.difficulty,c.opening,
      targets[c.contract]?.name,"Seed "+c.seed].filter(Boolean).join(" · "):
      "Play a singles match to save its opening here.";
  }
  function refresh(prefer){
    const rows=new Map();
    function append(card,label){
      const id=bookingHash(card);
      if(rows.has(id))return;
      const pair=card.ids.map((id,i)=>card.designs[i]?.name??fighters[id].name).join(" vs ");
      const option=new Option(label+" · "+pair+" · "+venues[card.venue].name+" · "+card.seed,id);
      select.add(option);
      rows.set(id,card);
    }
    select.replaceChildren();
    if(shared)append(shared,"Shared");
    for(const card of pins)append(card,"★");
    for(const card of recent)append(card,"Recent");
    entries=[...rows.values()];
    if(prefer && rows.has(bookingHash(prefer)))select.value=bookingHash(prefer);
    summary.textContent=shared?"Shared card ready":recent.length+" recent · "+pins.length+" pinned";
    update();
  }
  function save(card){
    storage.set(key,{recent,pins});
    refresh(card);
  }
  function sharedLink(){
    shared=readBooking(location.hash,flags());
    refresh(shared);
    if(location.hash.startsWith("#booking=")){
      if(!shared)status.textContent="This link is invalid, uses a locked wrestler or needs a different rules version.";
      revealDeskSection(document,"seed-book",{scroll:true});
    }
  }
  select.onchange=update;
  btn("play").onclick=()=>play(booking(current(),flags()));
  btn("roll").onclick=()=>{
    const c=booking(current(),flags());
    const n=crypto.getRandomValues(new Uint32Array(1))[0];
    play({...c,seed:n===c.seed?(n+1)>>>0:n});
  };
  btn("pin").onclick=()=>{
    const c=current();
    if(pinned(c)){
      pins=pins.filter(p=>bookingHash(p)!==bookingHash(c));
      recent=remember(recent,c);
    }else if(pins.length<pinLimit)pins=remember(pins,c,pinLimit);
    else {status.textContent="Unpin a card to make room for another.";return;}
    save(c);
  };
  btn("copy").onclick=async()=>{
    const link=location.origin+location.pathname+bookingHash(current());
    try{
      await navigator.clipboard.writeText(link);
      status.textContent="Link copied with wrestler names, designs and starting seed.";
    }catch{
      fallback.value=link;fallback.hidden=false;fallback.select();
      status.textContent="Copy the selected matchup link.";
    }
  };
  window.addEventListener("hashchange",sharedLink);
  sharedLink();
  return options=>{
    const card=booking(options,flags());
    if(!card)return;
    recent=remember(recent,card);
    save(card);
  };
}
