// src/local-reservation-receipt.js
// Local-only lifecycle: do not fabricate an authority decision for a held edge.
export function noteLocalReservation(history,command,status,reason){
 if(!Number.isSafeInteger(command?.pressId))return;
 const entry=history?.find(row=>row.pressId===command.pressId);
 if(!entry||entry.authority)return;
 if(status==='queued'&&entry.status==='dispatched')entry.status='queued';
 else if(status==='dispatched'&&entry.status==='queued')entry.status='dispatched';
 else if((status==='canceled'||status==='expired')&&entry.status==='queued')entry.status=status;
 else if(status==='rejected'&&entry.status==='dispatched')entry.status=status;
 else return;
 if(reason)entry.reason=reason;else delete entry.reason;
}
