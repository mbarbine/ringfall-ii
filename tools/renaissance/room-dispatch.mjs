// Optional local timing in the diagnostic Worker. The end of sendFrame
// means the synchronous send attempts returned, not receipt by either peer.
import {gapMs} from './room-cadence.mjs';

export const dispatchTag='FRWF_LOCAL_SEND_V1 ';
const size=12,limit=2048;
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const requireThat=(ok,hint)=>{if(!ok)throw Error('Room dispatch: '+hint);};

// At most one log per 12 frames under ordinary conditions. Flush a late
// interval early. Never flush by installing a timer or touching game state.
export function observeDispatch(room,write,now=Date.now){
  const send=room.sendFrame;
  let last=null,sequence=0,rows=[];
  room.sendFrame=function(...args){
    const result=send.apply(this,args);
    try{
      const tick=this.sentTick,wall=now();
      rows.push(tick,wall);
      if(rows.length===2*size||last!==null&&wall-last>=gapMs){
        const batch=[++sequence,...rows];
        rows=[];
        if(sequence<=limit)write(batch);
      }
      last=wall;
    }catch{}
    return result;
  };
}

export function readDispatch(line){
  if(typeof line!=='string'||line.length>512)return null;
  const j=line.indexOf(dispatchTag);
  if(j<0)return null;
  const value=line.slice(j+dispatchTag.length).trim();
  if(!/^\[[1-9]\d*(?:,(?:0|[1-9]\d*),[1-9]\d*){1,12}\]$/.test(value))return null;
  const row=JSON.parse(value);
  if(!row.every(uint)||row[0]>limit||row.some((v,i)=>i%2&&v>1e7))return null;
  return row;
}

// Join only the dedicated uninterrupted four-tick Brawl. A rematch,
// resumption, lost middle batch, wall reversal or dropped client frame
// must not be bridged by nearest time. An unflushed tail stays explicit.
export function compareDispatch(run,batches){
  requireThat(Array.isArray(batches)&&batches.length>0&&batches.length<=limit,'missing or unbounded capture');
  const time=new Map(),late=[];
  let peak=0,prior=0;
  for(const [j,batch] of batches.entries()){
    requireThat(Array.isArray(batch)&&batch[0]===j+1&&batch.length>=3&&batch.length<=2*size+1&&
      batch.length%2===1&&batch.every(uint),'unexpected batch');
    for(let i=1;i<batch.length;i+=2){
      const tick=batch[i],wall=batch[i+1];
      requireThat(tick===4*(time.size+1)&&wall>=prior&&wall>0,'discontinuous room');
      const dt=prior?wall-prior:0;
      peak=Math.max(peak,dt);
      if(dt>=gapMs)late.push({from:tick-4,to:tick,workerMs:dt});
      time.set(tick,wall);
      prior=wall;
    }
  }
  requireThat(run?.clients?.length===2&&late.length<=128,'invalid clients or gap overflow');
  const lastTick=time.size*4;
  const clients=run.clients.map((client,seat)=>{
    const {transport:wire,browserCadence:c,samples}=client;
    requireThat(c?.kind==='local-browser-cadence'&&c.schema===1&&c.thresholdMs===gapMs&&
      uint(c.count)&&c.count>=2&&[0,1].includes(c.callbackTail)&&[0,1].includes(c.browserTail)&&
      uint(wire?.total)&&wire.total>=c.count+c.callbackTail&&wire.total<=c.count+c.callbackTail+2&&
      wire.lastTick===(wire.total-1)*4&&
      wire.omitted===0&&wire.reversals===0&&Array.isArray(c.gaps)&&c.gaps.length<=128,
      'incomplete client series');
    const endTick=(c.count-1)*4;
    requireThat(Math.abs(lastTick-endTick)<=4*(size+4),'incomplete tail');
    const begin=samples?.[0]?.wall,end=samples?.at(-1)?.wall;
    const inside=samples?.filter(s=>time.has(s.wireTick));
    requireThat(uint(begin)&&uint(end)&&begin<end&&inside?.length>=2&&
      inside.at(-1).wireTick>inside[0].wireTick&&
      inside.every(s=>uint(s.wall)&&time.get(s.wireTick)<=s.wall+200&&
        time.get(s.wireTick)>=s.wall-5000),'unrelated observation window');
    let prev=0;
    const gaps=c.gaps.map(g=>{
      requireThat(uint(g.from)&&g.from%4===0&&g.from>=prev&&g.to===g.from+4&&g.to<=endTick&&
        uint(g.wall)&&[g.browserMs,g.callbackMs].every(x=>Number.isFinite(x)&&x>=0)&&
        Math.max(g.browserMs,g.callbackMs)>=gapMs,'invalid browser interval');
      prev=g.to;
      const active=g.wall-g.callbackMs>=begin&&g.wall<=end;
      const joined=time.has(g.to)&&time.has(g.from);
      const workerMs=joined?time.get(g.to)-time.get(g.from):null;
      // Differences of intervals need no shared monotonic time origin.
      const browserMinusWorkerMs=joined?Math.round(10*(g.browserMs-workerMs))/10:null;
      return {from:g.from,to:g.to,active,workerMs,browserMs:g.browserMs,callbackMs:g.callbackMs,
        browserMinusWorkerMs,animationMs:g.animationMs,observerMs:g.observerMs};
    });
    return {seat,endTick,tailTicks:endTick-lastTick,transportTail:wire.total-c.count-c.callbackTail,gaps};
  });
  return {frames:time.size,lastTick,peakMs:peak,late,clients,
    scope:'After synchronous Worker send attempts through Chromium frame receipt. No per-peer send success or presentation time.'};
}
