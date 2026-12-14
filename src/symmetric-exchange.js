// src/symmetric-exchange.js
// Contacts share one eligibility frame; a landed blow cannot erase its peer.
const batches=new WeakMap();
const offense=["mode","action","target","age","duration","angle","x","z","outside",
  "strikeKey","chain","kicks","flight","airFrom","spring","feint","combo","fromCarry","returning",
  "actionInstance","actionStartedAt","actionPressId","stats","id","slot"];
export function beginExchange(m) {
  if(m.version>=31)batches.set(m,{contacts:[],terminals:[],resolving:false,
    views:m.players.map(f=>({...f}))});
}
export const decisionTarget=(m,p)=>batches.get(m)?.views[p.slot]??p;
export function deferContact(m,f,p) {
  const batch=batches.get(m);
  if(!batch || batch.resolving || f.airFrom)return false;
  if(!batch.contacts.some(e=>e.f===f && e.p===p))batch.contacts.push({f,p});
  return true;
}
export function deferTerminal(m,f,p) {
  const batch=batches.get(m);
  if(!batch?.resolving)return false;
  if(!batch.terminals.some(e=>e.p===p))batch.terminals.push({f,p});
  return true;
}
export function settleExchange(m,eligibility,contact,terminal,draw) {
  const batch=batches.get(m);
  if(!batch)return;
  batch.resolving=true;
  const ready=batch.contacts.flatMap(({f,p})=>{
    const frame=eligibility(m,f,p);
    if(!frame)return [];
    const snapshot=Object.fromEntries(offense.map(k=>[k,f[k]]));
    const source=new Proxy(f,{
      get:(target,key)=>Object.hasOwn(snapshot,key)?snapshot[key]:target[key],
      set:(target,key,value)=>{target[key]=value;if(Object.hasOwn(snapshot,key))snapshot[key]=value;return true;}
    });
    return [{f,source,p,frame,mode:f.mode,action:f.action,instance:f.actionInstance,
      capture:frame.a.category==="finisher" && !frame.guarding && !frame.dodge}];
  });
  // A strike already at contact can deny a gather. Commit paired captures
  // afterward so an interrupted owner cannot strand a receiver in mid-lift.
  for(const {source,p,frame,capture} of ready)if(!capture)contact(m,source,p,frame);
  const captures=ready.filter(row=>row.capture);
  const live=row=>row.f.mode===row.mode && row.f.action===row.action &&
    row.f.actionInstance===row.instance;
  for(const row of captures) {
    if(!live(row))continue;
    row.frame.captureClash=captures.some(other=>other!==row && other.f===row.p &&
      other.p===row.f && live(other));
    contact(m,row.source,row.p,row.frame);
  }
  batches.delete(m);
  const fatal=batch.terminals.filter(e=>e.p.hp<=0);
  if(fatal.length>1 && draw(m,fatal))return;
  for(const {f,p} of fatal)terminal(m,f,p);
}
export function clearExchange(m){batches.delete(m);}
