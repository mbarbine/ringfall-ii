// tools/combat-guard-reference.mjs
// Compare the live solver only after reconstructing the historical engine.
// No measured pose from the current run can write or reset a reference.
import {createHash} from 'node:crypto';
import {equal,ok} from 'node:assert/strict';
import {collections} from './combat-fit-reference.mjs';
import {diagnoseFit,jointOrder} from './combat-fit-audit.mjs';

const raisedGuard='83f0d6493f96974b17008e87bd5e8857566dd53c';
const recovery='26dc438e4ff93cbff80a3e82c6c22400ab5ef7a5';
const context='f848cfeaf0c61cd5f41ae58fad0e4fd71dcc86c66a04e684dcb7e84eccde27b2';
const playback='729b783c86c8cf7336ce79f987637b2fe83683c06dd5099f0789ddac59ec2608';
const ledger='d874e620c83036892446dc5745fc731d365c7648b9139bdc033d9b8817bd2fb3';
const joints=new Set(['leftHand','rightHand','leftForearm','rightForearm']);

// Use this fingerprint on independent replays of both the raised guard
// and its recovery. The only excluded values are the two fighters' elbow
// positions at or after contact. The full digest below still binds those.
export function guardContext(rows){
  const elbows=['leftForearm','rightForearm'].map(name=>jointOrder.indexOf(name)*3);
  const hash=createHash('sha256');
  for(const row of rows){
    const data=Buffer.from(row.data,'base64');
    for(const [frame,tick] of row.ticks.entries()){
      if(tick<row.contact)continue;
      for(const role of [0,45])for(const elbow of elbows){
        const offset=2*(90*frame+role+elbow);
        data.fill(0,offset,offset+6);
      }
    }
    hash.update(data);
  }
  return hash.digest('hex');
}

// This path is exclusive to the ringside collection. Both checksums come
// from a clean replay with the original collector at the recovery revision.
// The other collection continues to require its original engine hash.
export function checkGuardRecovery(baseline,current){
  const report=diagnoseFit(collections[1],baseline,current);
  for(const change of report.changes){
    for(const joint of change.joints.flat())ok(joints.has(joint),
      'Unreviewed '+joint+' change at '+change.id+' in seat '+change.seat);
  }
  equal(guardContext(current),context,'Changed coordinates outside the return from '+raisedGuard);
  equal(report.observed,playback,'Fitted ringside motion drift from '+recovery);
  equal(createHash('sha256').update(JSON.stringify(report)).digest('hex'),ledger,
    'Changed joint, role, timing or coordinate ledger for '+recovery);
  return {recovery,playback,rows:report.changedRows,samples:report.changedSamples,scalars:report.changedScalars};
}
