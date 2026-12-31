// src/local-reservation-receipt.js
// Local-only lifecycle: do not fabricate an authority decision for a held edge.
export function noteLocalReservation(history,command,status,reason){
 if(!Number.isSafeInteger(command?.pressId))return;
 const entry=history?.find(row=>row.pressId===command.pressId);
 if(!entry||entry.authority)return;
 // A translated landing reservation belongs to the admitted action, not
 // an earlier rope callback. Keep ID-only legacy lifecycle notifications.
 if(command.act!==undefined&&command.act!==(entry.sentAct??entry.act))return;
 if(status==='queued'&&entry.status==='dispatched')entry.status='queued';
 else if(status==='dispatched'&&entry.status==='queued')entry.status='dispatched';
 else if((status==='canceled'||status==='expired')&&entry.status==='queued')entry.status=status;
 else if(status==='rejected'&&entry.status==='dispatched')entry.status=status;
 else return;
 if(reason)entry.reason=reason;else delete entry.reason;
}

// The action selected after local reservation release still belongs to the
// same physical press. Never attribute a translated command to a newer edge.
export function noteLocalTranslation(history,raw,command){
 if(!Number.isSafeInteger(raw?.pressId)||raw.pressId!==command?.pressId||
    typeof raw.act!=='string'||!raw.act||typeof command.act!=='string'||!command.act||raw.act===command.act)return;
 const entry=history?.find(row=>row.pressId===raw.pressId&&row.status==='dispatched');
 // One admitted local translation per physical edge. Reject mismatched or
 // repeated callbacks without changing the original capture or its decision.
 if(entry&&!entry.authority&&entry.act===raw.act&&entry.sentAct===undefined)entry.sentAct=command.act;
}
