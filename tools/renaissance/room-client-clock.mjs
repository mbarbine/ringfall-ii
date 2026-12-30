// Numeric local observation only. CDP timestamps precede Playwright's
// frame event callbacks. Neither clock measures when a remote player saw it.
import {gapMs} from './room-cadence.mjs';
const ticks=new Set(['start','frame']);
const budget=65536,limit=512;
const wall=()=>performance.timeOrigin+performance.now();
const ms=x=>Math.round(x*10)/10;
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const check=(ok,reason)=>{if(!ok)throw Error('Room client timing: '+reason);};

export function frameTick(packet){
  if(!packet||typeof packet!=='object')return null;
  const tick=packet.type==='sample'?packet.frame?.t:ticks.has(packet.type)?packet.match?.tick:null;
  return natural(tick)?tick:null;
}

// Strict one-to-one ordered join including same-tick amendments. At stop
// the CDP and Playwright event queues can differ by the last delivery only.
export function compareIntervals(chrome,driver,animation,host){
  check([chrome,driver].every(a=>Array.isArray(a)&&a.length>=2&&a.length<=budget&&
    a.every((v,j)=>v&&natural(v.tick)&&Number.isFinite(v.at)&&v.at>=0&&
      (!j||v.at>=a[j-1].at&&v.tick>=a[j-1].tick))),'invalid frame series');
  check(Math.abs(chrome.length-driver.length)<=1,'missing observations');
  check([animation,host].every(r=>r&&Array.isArray(r.rows)&&r.rows.length<=limit&&r.omitted===0&&
    natural(r.count)&&r.count>1&&r.rows.every(v=>v&&Number.isFinite(v.at)&&
      Number.isFinite(v.duration)&&v.duration>0)),'incomplete scheduling observation');
  const largest=(series,start,end)=>ms(series.rows.reduce((peak,v)=>
    v.at>start&&v.at-v.duration<end?Math.max(peak,v.duration):peak,0));
  const count=Math.min(chrome.length,driver.length);
  const gaps=[];
  let chromePeak=0,driverPeak=0;
  for(let i=0;i<count;i++){
    check(chrome[i].tick===driver[i].tick,'different delivery order');
    if(!i)continue;
    const a=driver[i-1],b=driver[i],c=chrome[i].at-chrome[i-1].at,d=b.at-a.at;
    chromePeak=Math.max(chromePeak,c);
    driverPeak=Math.max(driverPeak,d);
    if(c<gapMs&&d<gapMs)continue;
    check(gaps.length<128,'too many gaps');
    gaps.push({from:a.tick,to:b.tick,wall:Math.round(b.at),browserMs:ms(c),callbackMs:ms(d),
      browserLate:c>=gapMs,callbackLate:d>=gapMs,
      animationMs:largest(animation,a.at,b.at),observerMs:largest(host,a.at,b.at)});
  }
  return {kind:'local-browser-cadence',schema:1,count,
    browserTail:chrome.length-count,callbackTail:driver.length-count,thresholdMs:gapMs,
    browserPeakMs:ms(chromePeak),callbackPeakMs:ms(driverPeak),gaps,
    animationSamples:animation.count,hostSamples:host.count};
}

// Self-contained so it can run as a Playwright init script. Never install
// a WebSocket wrapper, inspect game state, or change the game's draw loop.
function watchRaf(){
  const rows=[];
  let count=0,omitted=0,last=0,id;
  function observe(){
    const at=performance.timeOrigin+performance.now(),duration=at-last;
    if(last&&duration>=100){
      if(rows.length<512)rows.push({at,duration});else omitted++;
    }
    count++;last=at;id=requestAnimationFrame(observe);
  }
  id=requestAnimationFrame(observe);
  Object.defineProperty(window,'frwfEndLocalClock',{value:()=>{
    cancelAnimationFrame(id);
    return {count,omitted,rows};
  }});
}

export async function watchRoomClient(page,room){
  const session=await page.context().newCDPSession(page);
  const chrome=[],driver=[],host={rows:[],count:0,omitted:0};
  let requestId=null,connections=0,broken=false,last=wall(),stopped=false;
  const observeHost=()=>{
    const at=wall(),duration=at-last;
    if(duration>=100){
      if(host.rows.length<limit)host.rows.push({at,duration});else host.omitted++;
    }
    host.count++;last=at;
  };
  const timer=setInterval(observeHost,25);
  const append=(target,tick,at)=>{
    if(target.length>=budget)broken=true;
    else target.push({tick,at});
  };
  const stop=async()=>{
    if(stopped)return;
    stopped=true;
    clearInterval(timer);
    session.removeAllListeners('Network.webSocketCreated');
    session.removeAllListeners('Network.webSocketFrameReceived');
    delete room.localClock;
    await session.detach();
  };
  try{
    session.on('Network.webSocketCreated',event=>{
      const url=new URL(event.url);
      if(url.hostname!=='127.0.0.1'||!url.pathname.startsWith('/api/rooms/'))return;
      connections++;
      requestId=event.requestId;
    });
    session.on('Network.webSocketFrameReceived',event=>{
      if(requestId===null||event.requestId!==requestId||event.response.opcode!==1)return;
      // Do not retain the protocol event, text, URL, request ID or any
      // identity. Only the relative browser interval and tick are needed.
      try{
        const tick=frameTick(JSON.parse(event.response.payloadData));
        if(tick!==null)append(chrome,tick,1000*event.timestamp);
      }catch{broken=true;}
    });
    room.localClock=(tick,at)=>append(driver,tick,at);
    await page.addInitScript(watchRaf);
    await session.send('Network.enable');
    return {stop,async finish(){
      try{
        const animation=await page.evaluate(()=>window.frwfEndLocalClock());
        observeHost();
        check(connections===1&&!broken,'incomplete browser stream');
        return compareIntervals(chrome,driver,animation,host);
      }finally{await stop();}
    }};
  }catch(e){
    await stop();throw e;
  }
}
