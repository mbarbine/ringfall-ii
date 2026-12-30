// A volatile, single-bout cut. No media, writes, network or changes to saved
// tapes. Rewind only by replaying real admitted commands on a detached match.
import {replayState} from "./replay-tape.js";
import {step} from "./simulation.js";

const interval=30,history=8*60;
const impact=new Set(["throw","signature","corner-hit","dive-hit","hit","block","near-fall","chain-slam","spill"]);
const pairEvent=e=>Number.isInteger(e.slot)&&Number.isInteger(e.target)&&e.slot!==e.target&&
 (impact.has(e.type)||!!e.outcome||e.slamPower>0);
function sameAuthority(a,b){
 return replayState(a)===replayState(b)&&JSON.stringify(a.events)===JSON.stringify(b.events);
}
function advance(match,commands,tick){
 const command=commands.get(tick);
 if(!command||match.tick!==tick||match.result)throw Error("Missing instant replay input at tick "+tick);
 step(match,{0:structuredClone(command)});
 if(match.tick!==tick+1)throw Error("Replay failed to advance at tick "+tick);
}

export class ArenaReview{
 constructor(){this.checkpoints=[];this.commands=new Map();}
 capture(match,command){
  if(match.tick%interval===0){
   this.checkpoints.push(structuredClone(match));
   if(this.checkpoints.length>history/interval+1)this.checkpoints.shift();
  }
  this.commands.set(match.tick,structuredClone(command));
  this.commands.delete(match.tick-history-interval);
 }
 open(live){
  const through=live.tick;
  if(!this.checkpoints.length||through<=this.checkpoints[0].tick)throw Error("Play a few frames before opening the film desk.");
  const first=Math.max(this.checkpoints[0].tick,through-history);
  const checkpoints=this.checkpoints.slice();
  const commands=new Map(this.commands);
  const marks=[];
  const copy=structuredClone(checkpoints[0]);
  let checkpoint=1;
  for(let tick=copy.tick;tick<through;tick++){
   advance(copy,commands,tick);
   if(copy.tick===checkpoints[checkpoint]?.tick&&!sameAuthority(copy,checkpoints[checkpoint++]))
    throw Error("Instant replay differs at tick "+copy.tick);
   if(copy.tick>=first)for(const e of copy.events){
    if(e.t===copy.tick&&pairEvent(e))marks.push(structuredClone(e));
   }
  }
  if(!sameAuthority(copy,live))throw Error("Instant replay differs from the live bout.");
  // Use the nearest verified checkpoint. A seek replays at most 30 ticks
  // and a forward step reuses the private cursor. No frame owns live state.
  let cursor=null,start=first,end=through;
  const restore=tick=>{
   const seed=checkpoints.findLast(m=>m.tick<=tick);
   if(!cursor||cursor.tick>tick||cursor.tick<seed.tick)cursor=structuredClone(seed);
   while(cursor.tick<tick)advance(cursor,commands,cursor.tick);
   return structuredClone(cursor);
  };
  const validate=tick=>{
   if(!Number.isInteger(tick)||tick<start||tick>end)throw RangeError("Outside this cut");
  };
  return {
   first,through,marks,
   get start(){return start;},get end(){return end;},
   trim(a,b){
    if(!Number.isInteger(a)||!Number.isInteger(b)||a<first||b>through||a>=b)throw RangeError("Invalid replay trim");
    start=a;end=b;
   },
   seek(tick){validate(tick);return restore(tick);},
   // A discontinuous seek needs the pose before contact so the existing
   // impact sampler can recover the original origin of an active burst.
   warmup(tick){
    validate(tick);
    const frames=[];
    for(let i=Math.max(first,tick-72);i<tick;i++)frames.push(restore(i));
    return frames;
   }
  };
 }
}
