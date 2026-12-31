// Compare opt-in recovery with the original room on one deterministic match.
// Count serialized UTF-8 bodies, never transport overhead or production bills.
import {strict as assert} from "node:assert";
import {pathToFileURL} from "node:url";
import {RingRoom} from "../../edge/worker.js";
import {bot,createMatch,step,currentRules} from "../../src/simulation.js";
import {publicFrame,readFrame} from "../../src/broadcast.js";

const wire=value=>JSON.parse(JSON.stringify(value));
function observer(match,history,sparse=false){
  const room=new RingRoom({},{});
  room.match=match;
  const seats=match.players.map((_,i)=>{
    const seat={samples:0,bytes:0,peak:0,events:0,poses:0,latest:null};
    room.clients.set(i,{send(body){
      const bytes=Buffer.byteLength(body);
      seat.samples++;seat.bytes+=bytes;
      seat.peak=Math.max(seat.peak,bytes);
      seat.latest=JSON.parse(body).frame;
      seat.events+=seat.latest.e.length;
      seat.poses+=seat.latest.p.length;
    }});
    room.compact.add(i);
    if(history)room.recovery.add(i);
    if(sparse)room.sparse.add(i);
    return seat;
  });
  return {room,seats};
}
function totals({seats},ticks){
  const sum=name=>seats.reduce((total,s)=>total+s[name],0);
  return {samples:sum("samples"),bytes:sum("bytes"),peak:Math.max(...seats.map(s=>s.peak)),
    sentEvents:sum("events"),fighterRows:sum("poses"),bytesPerSeatSecond:Math.round(sum("bytes")*60/ticks/seats.length)};
}
export function roomWindow({count=2,drive="cpu",ticks=1800,seed=424}={}){
  assert.ok(["quiet","cpu","presses"].includes(drive));
  assert.ok([2,4].includes(count)&&Number.isSafeInteger(ticks)&&ticks>0&&ticks<=36000&&ticks%4===0);
  const match=createMatch({rules:currentRules,mode:count===4?"tag":"online",seed,closeStart:true,
    ids:["chad","dale","chelsea","wrecking_ball"].slice(0,count)});
  const direct=observer(match,false),windowed=observer(match,true),packed=observer(match,true,true);
  const views=match.players.map((_,viewer)=>[wire(publicFrame(match,viewer))]);
  const idle=match.players.map(()=>({}));
  const serial=match.players.map(()=>0);
  let comparisons=0;
  while(match.tick<ticks&&match.phase==="live"){
    // Exercise ordinary input receipt IDs separately from CPU-only control.
    const commands=drive==="presses"?match.players.map((fighter,i)=>{
      const input=bot(match,fighter);
      return input.act?{...input,pressId:++serial[i]}:input;
    }):drive==="quiet"?idle:{};
    step(match,commands);
    if(match.tick%4&&match.phase==="live")continue;
    direct.room.sendFrame();windowed.room.sendFrame();packed.room.sendFrame();
    views.forEach((bases,i)=>{
      const want=readFrame(bases.at(-1),direct.seats[i].latest);
      for(const base of bases){
        const seen=readFrame(base,windowed.seats[i].latest);
        assert.deepEqual(seen,want,`seat ${i} base ${base.tick} through ${match.tick}`);
        assert.deepEqual(readFrame(base,packed.seats[i].latest),want,`compressed seat ${i} base ${base.tick} through ${match.tick}`);
        comparisons++;
      }
      bases.push(want);
      if(bases.length>3)bases.shift();
    });
  }
  const one=totals(direct,match.tick),three=totals(windowed,match.tick);
  const sparse=totals(packed,match.tick);
  assert.equal(one.samples,three.samples);
  assert.equal(one.samples,sparse.samples);
  return {count,drive,seed,actualTicks:match.tick,serial:match.serial,presses:serial,comparisons,one,three,
    sparse,extraBytes:sparse.bytes-one.bytes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  for(const count of [2,4])for(const drive of ["quiet","cpu","presses"])
    console.log(JSON.stringify(roomWindow({count,drive})));
