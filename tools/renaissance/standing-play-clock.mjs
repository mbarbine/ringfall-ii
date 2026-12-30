// Independent engines may differ in a least-significant trigonometric bit.
// Keep their full serialized digests separately. Compare the actual control
// decisions and result clock exactly, with no rounding of selected values.
export function decisionClock(m){
  return [m.version,m.tick,m.phase,m.rng,m.serial,m.score,m.result?.winner??null,
    m.players.map(f=>[f.slot,f.id,f.hp,f.mode,f.age,f.action,f.actionStartedAt,
      f.actionInstance,f.actionPressId,f.target,!!f.guard,!!f.hit,f.combo?.code,f.combo?.until,
      f.inputReceipts?.map(r=>[r.seq,r.tick,r.pressedAt,r.status,r.pressId,r.reason,
        r.move,r.act,r.actionInstance,r.target])]),
    m.events.filter(e=>e.t===m.tick).map(e=>[e.n,e.t,e.type,e.slot,e.target,e.attacker,e.defender,
      e.move,e.outcome,e.loss,e.zone,e.actionInstance,e.actionPressId,e.comboCode])];
}
