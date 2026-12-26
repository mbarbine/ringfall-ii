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
   peer.send(JSON.stringify({type:'input',seq,tick:room.match.tick,
    ...(clean.pressId!=null?{pressId:clean.pressId}:{}),status:'rejected',reason:'capture-full'}));
  }
  room.inputs[slot]={...clean,act:null};
 };
}
