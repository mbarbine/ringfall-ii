import {maxRoomPlayers,roomBySize} from "./room-formats.js";
// Tickets remain scoped to the tab that joined the match.
import {currentRules} from "./league.js";
import {validRoomPose} from "./broadcast.js";
import {expandRoomRows} from "./room-rows.js";
// Socket ownership, simulation tick and press identity have independent
// lifetimes. Filter the current stream before a stale frame can replace the
// interpolation base, end the match, or reopen a disconnected seat.
function roomStream() {
  let seat,capacity,version,tick,seed,ended=false;
  return resume=>{
    let seated=false,started=false,retired=false;
    function accepts(message){
      if(retired || !message || typeof message.type!=="string")return false;
      if(message.type==="seat"){
        const {slot,ticket}=message;
        const size=message.capacity??capacity;
        if(seated || started || !Number.isInteger(slot) || slot<0 || slot>=maxRoomPlayers ||
           (seat!==undefined && seat!==slot) || typeof ticket!=="string" || !ticket ||
           (size!==undefined && (!roomBySize(size) || slot>=size || capacity!==undefined && size!==capacity)))return false;
        seat=slot;capacity=size;seated=true;return true;
      }
      if(message.type==="lobby")return seated&&!started&&!resume;
      if(message.type==="connection")return started&&!ended&&Number.isSafeInteger(message.waiting)&&
        message.waiting>=0&&message.waiting<(capacity??maxRoomPlayers);
      const full=message.type==="start" || message.type==="frame";
      if(!full && message.type!=="sample")return true;
      const start=message.type==="start",value=full?message.match:message.frame;
      if(!value || typeof value!=="object")return false;
      if(start){
        if(!seated)return false;
        if(version!==undefined && value.version!==version)return false;
        if(value.version!==undefined && (!Number.isInteger(value.version) || value.version<1 || value.version>currentRules))return false;
        if(capacity!==undefined && value.version===undefined)return false;
      }else if(!started || ended)return false;
      // Older protocols have no viewer projection. Keep their decoder and
      // match-local clocks intact; the new checks require the v4 fields.
      if((start?value.version:version)===currentRules){
        const t=full?value.tick:value.t;
        const players=full?value.players:value.p;
        const events=full?value.events:value.e;
        if(!seated || value.viewer!==seat || !Number.isSafeInteger(t) || t<0 ||
           !Array.isArray(players) || (capacity!==undefined && players.length!==capacity) ||
           !roomBySize(players.length) || seat>=players.length ||
           !players.every((f,i)=>validRoomPose(f,full,i,t)))return false;
        if(!Array.isArray(events)||events.length>24||!events.every((e,i)=>Number.isSafeInteger(e?.t)&&e.t>=0&&e.t<=t&&
           Number.isSafeInteger(e.n)&&e.n>0&&(!i||events[i-1].n<e.n)&&typeof e.type==="string"))return false;
        const result=value.result;
        if(result!=null&&(result.tick!==t||typeof result.method!=="string"||
           result.winner!==null&&(!Number.isInteger(result.winner)||result.winner<0||result.winner>=players.length)))return false;
        if(full&&(value.version!==currentRules||!Number.isSafeInteger(value.options?.seed)||
           value.phase!==(result?"result":"live")))return false;
        const newCard=start && (!resume || started);
        if(newCard){
          if(started&&!ended || message.resumed || t!==0 || value.phase!=="live")return false;
          seed=value.options?.seed;
        }else {
          if(start&&!message.resumed)return false;
          if(t<tick || full && value.options?.seed!==seed)return false;
          // Full snapshots can refresh ownership at the paused tick. An
          // equal-tick delta is only meaningful for an immediate forfeit.
          if(!full && t===tick && !value.result)return false;
        }
        tick=t;
      }
      if(start){version=value.version;started=true;}
      ended=!!value.result;
      return true;
    }
    return {accepts,retire(){if(retired)return false;retired=true;return true;}};
  };
}
export function joinRoom({code,host,onMessage,onLost}){
  let current,ticket,closed=false,deadline=0,timer,active=false,sequence=0;
  const openStream=roomStream();
  function cancelTimer(){
    clearTimeout(timer);timer=undefined;
  }
  // Invalidate canceled callbacks even if one is already queued by the browser.
  function schedule(callback,delay){
    cancelTimer();
    const task=setTimeout(()=>{
      if(timer!==task)return;
      timer=undefined;callback();
    },delay);
    timer=task;
  }
  function finishLoss(closeSocket=false){
    if(closed)return;
    closed=true;cancelTimer();
    if(closeSocket){try{current?.close(1000,"Resume expired");}catch{}}
    onLost(false);
  }
  function resumeExpired(){
    if(!deadline||Date.now()<deadline)return false;
    finishLoss(true);return true;
  }
  function retry(){
    if(closed)return;
    if(!deadline)deadline=Date.now()+11000;
    if(!active||!ticket||Date.now()>=deadline){finishLoss();return;}
    onLost(true);
    if(closed)return;
    schedule(()=>{
      // Browser suspension may delay a retry beyond the existing resume budget.
      if(closed||resumeExpired())return;
      connect(true);
    },Math.min(750,Math.max(0,deadline-Date.now())));
  }
  function connect(resume){
    const url=new URL("/api/rooms/"+code,location.href);
    url.protocol=location.protocol==="https:"?"wss:":"ws:";
    url.searchParams.set("v","4");
    url.searchParams.set("rules",String(currentRules));
    // Ask for two overlapping intervals. Older servers ignore the option.
    url.searchParams.set("history","3");
    url.searchParams.set("rows","1");
    url.searchParams.set("maxPlayers",String(maxRoomPlayers));
    if(resume)url.searchParams.set("resume",ticket);
    else if(host)url.searchParams.set("host",host);
    // A match-start callback must never rewind packets already on this socket.
    sequence=0;
    const socket=new WebSocket(url);
    const stream=openStream(resume);
    current=socket;
    socket.onmessage=e=>{
      if(closed||current!==socket||resumeExpired())return;
      let message;
      try{message=JSON.parse(e.data);}catch{return;}
      if(message?.type==="sample")message.frame=expandRoomRows(message.frame);
      if(!stream.accepts(message))return;
      if(message.type==="seat")ticket=message.ticket;
      if(message.type==="start"){deadline=0;cancelTimer();active=true;}
      if(message.type==="sample"?message.frame.result:
          (message.type==="start" || message.type==="frame") && message.match.result)active=false;
      onMessage(message);
    };
    socket.onclose=e=>{
      if(closed||current!==socket||!stream.retire())return;
      cancelTimer();
      if(e.code===1000)finishLoss();
      else retry();
    };
    // A socket may connect without ever receiving its authoritative start.
    // Opening it or rotating its ticket does not extend the recovery budget.
    if(resume)schedule(()=>{
      if(!closed&&current===socket&&deadline)finishLoss(true);
    },Math.max(0,deadline-Date.now()));
  }
  connect(false);
  return {
    get readyState(){return current?.readyState;},
    send(data){if(!closed&&!resumeExpired()&&!deadline&&current?.readyState===1)current.send(data);},
    sendInput(command){
      if(closed||resumeExpired()||deadline||current?.readyState!==1)return false;
      current.send(JSON.stringify({...command,seq:++sequence}));
      return true;
    },
    close(pageExit=false){
      if(closed)return;
      if(ticket&&(pageExit||current?.readyState!==1)){
        try{navigator.sendBeacon("/api/rooms/"+code+"/leave",ticket);}catch{}
      }
      closed=true;cancelTimer();
      if(current?.readyState===1)current.send(JSON.stringify({type:"leave"}));
      current?.close(1000,"Leaving");
    }
  };
}
export async function ladder(action,id){
  const key="ringfall2.ranked";
  const token=localStorage.getItem(key)||crypto.randomUUID();
  localStorage.setItem(key,token);
  const response=await fetch("/api/ladder",{method:"POST",headers:{"Content-Type":"application/json",
    "x-ringfall-rules":String(currentRules)},body:JSON.stringify({action,token,id})});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||"Matchmaking unavailable");
  return data;
}
