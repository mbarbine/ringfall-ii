// Test-only scheduling of incoming compact room frames on loopback. State
// messages other than samples go straight to the existing client. Never
// delay a command, retain a payload in evidence or change a Worker clock.
export function installDeliveryProbe(){
  if(location.hostname!=='127.0.0.1'&&location.hostname!=='localhost')return;
  const Native=window.WebSocket;
  const counters={received:0,dropped:0,scheduled:0,duplicates:0,delivered:0,late:0,
    advanced:0,clean:0,rewinds:0,mismatch:0,pending:0,peakPending:0,overflow:0,
    minDelayMs:null,maxDelayMs:null,latest:null,through:null};
  let enabled=false,draining=false;
  const tick=()=>window.frwfGameplayEvidence('poll').graphics.tick;
  function observe(callback,frameTick,queuedAt,clean){
    const before=tick();
    if(!clean){
      const dt=performance.now()-queuedAt;
      counters.minDelayMs=Math.min(dt,counters.minDelayMs??dt);
      counters.maxDelayMs=Math.max(dt,counters.maxDelayMs??dt);
      counters.delivered++;
      if(frameTick<before)counters.late++;
    }else counters.clean++;
    callback();
    const after=tick();
    if(!Number.isSafeInteger(before)||!Number.isSafeInteger(after)||after!==Math.max(before,frameTick))
      counters.mismatch++;
    if(after<before)counters.rewinds++;
    if(after>before&&!clean)counters.advanced++;
    counters.through=after;
  }
  const delay=[250,375,255,275,285,265,250];
  window.WebSocket=class extends Native{
    set onmessage(listener){
      if(typeof listener!=='function'||!new URL(this.url).pathname.startsWith('/api/rooms/')){
        super.onmessage=listener;
        return;
      }
      super.onmessage=event=>{
        const deliver=()=>listener.call(this,event);
        if(!enabled&&!draining)return deliver();
        const msg=JSON.parse(event.data);
        if(msg.type!=='sample'||msg.frame.result)return deliver();
        const t=msg.frame.t;
        if(draining)return observe(deliver,t,0,true);
        const n=++counters.received;
        counters.latest=t;
        if(n%11===0){counters.dropped++;return;}
        const at=performance.now();
        function schedule(ms){
          if(counters.pending>=32){counters.overflow++;return;}
          counters.scheduled++;
          counters.pending++;
          counters.peakPending=Math.max(counters.peakPending,counters.pending);
          setTimeout(()=>{
            counters.pending--;
            observe(deliver,t,at,false);
          },ms);
        }
        const ms=delay[n%delay.length];
        schedule(ms);
        if(n%9===0){counters.duplicates++;schedule(ms+15);}
      };
    }
    get onmessage(){return super.onmessage;}
  };
  window.roomDelivery={
    begin(){
      if(enabled||draining||!Number.isSafeInteger(tick()))throw Error('Missing local room start');
      enabled=true;
    },
    end(){enabled=false;draining=true;},
    read:()=>({...counters})
  };
}
