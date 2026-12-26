// Tickets remain scoped to the tab that joined the match.
import {currentRules} from "./league.js";
export function joinRoom({code,host,onMessage,onLost}){
  let current,ticket,closed=false,deadline=0,timer,active=false,sequence=0;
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
    if(resume)url.searchParams.set("resume",ticket);
    else if(host)url.searchParams.set("host",host);
    // A match-start callback must never rewind packets already on this socket.
    sequence=0;
    const socket=new WebSocket(url);
    current=socket;
    socket.onmessage=e=>{
      if(closed||current!==socket||resumeExpired())return;
      const message=JSON.parse(e.data);
      if(message.type==="seat")ticket=message.ticket;
      if(message.type==="start"){deadline=0;cancelTimer();active=true;}
      if(message.frame?.result||message.match?.result)active=false;
      onMessage(message);
    };
    socket.onclose=e=>{
      if(closed||current!==socket)return;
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
    send(data){if(!closed&&!resumeExpired()&&current?.readyState===1)current.send(data);},
    sendInput(command){
      if(closed||resumeExpired()||current?.readyState!==1)return false;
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
