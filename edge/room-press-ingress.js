// edge/room-press-ingress.js
// Transport sequence orders packets; physical press identity owns the queue.
import {intentCaptureLimit,enqueuePress,inputReceipt} from '../src/command-queue.js';

// One receiver per admitted peer. A rematch owns a new press namespace;
// focus loss and lease expiry do not. Keep continuous input on fresh packets
// even when their action edge has already been observed.
export function createRoomPressIngress(){
 let match=null,lastPress=-1;
 return function receive(room,slot,peer,seq,clean){
  if(match!==room.match){match=room.match;lastPress=-1;}
  const id=clean.pressId;
  if(clean.act && Number.isSafeInteger(id) && id>=0){
   if(id<=lastPress)clean={...clean,act:null};
   else lastPress=id;
  }
  room.receivedAt[slot]=room.clock();
  if(clean.neutral===true){
   if(clean.act)inputReceipt(room.match.players[slot],room.match.tick,clean,'canceled','focus-lost');
   room.clearControls(slot,'focus-lost');
   return;
  }
  if(clean.act && !enqueuePress(room.presses[slot],clean,seq,intentCaptureLimit)){
   inputReceipt(room.match.players[slot],room.match.tick,clean,'rejected','capture-full');
   // Socket delivery is best-effort; the canonical rejection already exists.
   // A departing peer must not abort the continuous-control update below.
   try{peer.send(JSON.stringify({type:'input',seq,tick:room.match.tick,
    ...(clean.pressId!=null?{pressId:clean.pressId}:{}),status:'rejected',reason:'capture-full'}));}catch{}
  }
  room.inputs[slot]={...clean,act:null};
 };
}

// A v4 socket owns its packet sequence across matches. Only the physical
// press namespace is match-local; a rematch is not a replacement socket.
// Preserve the historical match-local sequence reset for archived rules.
export function createRoomPacketOrder(initialMatch){
 let previous=initialMatch,last=-1;
 return function accepts(match,waiting,seq){
  if(previous!==match){
   previous=match;
   if(match && match.version<39)last=-1;
  }
  if(!match||waiting||!Number.isSafeInteger(seq)||seq<=last)return false;
  last=seq;
  return true;
 };
}
