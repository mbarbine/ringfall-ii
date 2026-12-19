// src/archive/revisions.js
// Historical rule numbers are data. New runtime capabilities do not belong
// in this boundary. The original shared-band implementation is frozen at 38.
export const snapshotRules=Object.freeze([30,31,32,33,34,35,36,37,38]);
const snapshots=new Set(snapshotRules);
export function snapshotRevision(rules){
 return snapshots.has(rules)?rules:null;
}
export function historicalAuthorityRevision(rules){
 if(!Number.isInteger(rules)||rules<1||rules>38)return null;
 return rules<30?38:rules;
}
export function historicalCallRevision(rules){
 return snapshots.has(rules)&&rules>=31?rules:null;
}
export function historicalGuidanceRevision(rules){
 return snapshots.has(rules)?rules:null;
}
export function historicalTrainingRevision(rules){
 return Number.isInteger(rules)&&rules>=30&&rules<=32?rules:null;
}
