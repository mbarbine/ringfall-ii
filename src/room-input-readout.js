// src/room-input-readout.js
// Match local captures only against the admitted seat's bounded authority view.
import {currentRules} from './league.js';

export const roomReceiptLimit=16;
const statuses=new Set(['queued','started','rejected','canceled','expired']);

function ownReceipts(frame,seat,motion){
  if(frame?.version!==currentRules || !Number.isInteger(seat) || seat<0 ||
      frame.viewer!==seat || !Number.isSafeInteger(frame.tick) || frame.tick<0 ||
      !Array.isArray(frame.players))return;
  const fighter=frame.players[seat];
  if(fighter?.slot!==seat)return;
  const rows=Array.isArray(fighter.inputReceipts)?fighter.inputReceipts:[];
  const inputReceipts=[];
  for(let i=Math.max(0,rows.length-roomReceiptLimit);i<rows.length;i++){
    const row=rows[i];
    if(!row || !Number.isSafeInteger(row.pressId) || row.pressId<0 ||
        !Number.isSafeInteger(row.tick) || row.tick<0 || row.tick>frame.tick || !statuses.has(row.status))continue;
    const receipt={pressId:row.pressId,status:row.status,tick:row.tick};
    for(const key of ['act','reason','move'])if(typeof row[key]==='string')receipt[key]=row[key];
    if(motion){
      if(!Number.isSafeInteger(row.seq)||row.seq<1)continue;
      receipt.seq=row.seq;
      if(row.status==='queued'||row.move==='sling'||row.move==='drive')delete receipt.move;
      if(Number.isSafeInteger(row.pressedAt)&&row.pressedAt>=0&&row.pressedAt<=row.tick)
        receipt.pressedAt=row.pressedAt;
      if(row.status==='started')for(const key of ['actionInstance','points','required'])
        if(Number.isSafeInteger(row[key])&&row[key]>=0)receipt[key]=row[key];
      if(row.reason==='hold-pressure'||row.reason==='hold-escape')for(const key of ['beat','age'])
        if(Number.isSafeInteger(row[key])&&row[key]>=0)receipt[key]=row[key];
    }
    inputReceipts.push(receipt);
  }
  return {inputReceipts};
}

export function roomReceiptView(frame,seat){return ownReceipts(frame,seat,false);}
// The opt-in rig audit also needs the seat's ordered pose identifiers.
// Never spread a wire receipt. In particular, keep targets, pending choices,
// input details, stamina and metadata outside the diagnostic projection.
export function roomMotionView(frame,seat){return ownReceipts(frame,seat,true);}
