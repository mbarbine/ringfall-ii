// tests/browser/fresh-strike.mjs
// Bind a physical press to a new, unambiguous rendered strike receipt.
export function strikeBaseline(audit){
 const rows=audit?.rows??[];
 return {seq:Math.max(0,...rows.map(r=>r.seq).filter(Number.isSafeInteger)),
  pressIds:rows.map(r=>r.pressId),instances:rows.filter(r=>r.status==='started').map(r=>r.actionInstance)};
}
export function freshStrike(audit,baseline,act){
 if(audit?.invalid!==0||!Array.isArray(audit.rows))return null;
 const rows=audit.rows.filter(r=>Number.isSafeInteger(r.seq)&&r.seq>baseline.seq&&r.act===act);
 if(rows.length!==1)return null;
 const r=rows[0];
 if(r.status!=='started'||r.pressId==null||baseline.pressIds.includes(r.pressId)||
  !Number.isSafeInteger(r.actionInstance)||r.actionInstance<0||baseline.instances.includes(r.actionInstance)||
  audit.rows.some(other=>other!==r&&other.status==='started'&&other.actionInstance===r.actionInstance)||
  !Number.isSafeInteger(r.frames)||r.frames<2||!Number.isFinite(r.motion)||r.motion<=.02)return null;
 return r;
}
