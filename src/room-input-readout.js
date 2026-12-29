// src/room-input-readout.js
// Match local captures only against the admitted seat's bounded authority view.
import {currentRules} from './league.js';

export const roomReceiptLimit=16;
const statuses=new Set(['queued','started','rejected','canceled','expired']);

export function roomReceiptView(frame,seat){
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
    inputReceipts.push(receipt);
  }
  return {inputReceipts};
}
