// Tickets remain scoped to the tab that joined the match.
import {currentRules} from "./league.js";
export function joinRoom({code,host,onMessage,onLost}){
  let current,ticket,closed=false,deadline=0,timer,active=false,sequence=0;
  function retry(){
    if(closed)return;
    if(!deadline)deadline=Date.now()+11000;
    if(!active||!ticket||Date.now()>=deadline){closed=true;onLost(false);return;}
    onLost(true);
    if(closed)return;
    timer=setTimeout(()=>{
      timer=undefined;
      // Browser suspension may delay a retry beyond the existing resume budget.
      if(closed)return;
      if(Date.now()>=deadline){closed=true;onLost(false);return;}
      connect(true);
    },750);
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
      if(closed||current!==socket)return;
      const message=JSON.parse(e.data);
      if(message.type==="seat")ticket=message.ticket;
      if(message.type==="start"){deadline=0;active=true;}
      if(message.frame?.result||message.match?.result)active=false;
      onMessage(message);
    };
    socket.onclose=e=>{
      if(closed||current!==socket)return;
      if(e.code===1000){closed=true;onLost(false);}
      else retry();
    };
  }
  connect(false);
  return {
    get readyState(){return current?.readyState;},
    send(data){if(current?.readyState===1)current.send(data);},
    sendInput(command){
      if(closed||current?.readyState!==1)return false;
      current.send(JSON.stringify({...command,seq:++sequence}));
      return true;
    },
    close(pageExit=false){
      if(closed)return;
      if(ticket&&(pageExit||current?.readyState!==1)){
        try{navigator.sendBeacon("/api/rooms/"+code+"/leave",ticket);}catch{}
      }
      closed=true;clearTimeout(timer);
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
