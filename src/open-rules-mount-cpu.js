// This policy is selected only inside an opted-in, CPU-owned seated mount.
// It neither predicts player inputs nor steers the ordinary standing CPU.
export function openRulesMountCPU(f) {
  const g=f.matPlay;
  if(f.mode!=="mat" || g?.id!=="mount" || !g.landed || g.evade)return;
  if(g.freeStrike)return {};
  const next=f.age+1;
  const count=g.freeCount??0;
  const since=next-(g.impact??next);
  if(g.freeHold)return next-g.freeHold.at>=36?{act:"dodge"}:{};
  if(f.stamina<7 || count>=3 && since>=16)return {act:"dodge"};
  if(count>=3 || since<18 || next<(g.freeReady??0))return {};
  return {act:count%2===0?"punch":"kick"};
}
