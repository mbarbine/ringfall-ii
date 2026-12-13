// src/referee-beats.js
import {smooth} from "./motion.js";

// Prioritize an official count over selling the last exchange. An official
// watches the receiving wrestler for a moment before returning to the pair.
export function refereeBeat(m,reduced,pin) {
  if(pin || reduced || m.version<22)return;
  if(m.version>=25 && m.result?.winner!=null && m.showcase!=null) {
    const t=m.tick-m.result.tick;
    const call=smooth((t-17)/19);
    return {watch:m.players[m.result.winner],drift:0,recoil:0,signal:call,warn:0,
      check:0,lean:.15*(1-call),breath:Math.sin(m.tick*.07),scan:0};
  }
  const event=m.events.findLast(e=>e.t<=m.tick && (e.outcome==="hit" ||
    ["break","near-fall","escape","gear-hit","lift","rope-save","submission","reversal"].includes(e.type)));
  const age=event?m.tick-event.t:Infinity;
  const beat=(delay,peak,last)=>smooth((age-delay)/peak)*(1-smooth((age-delay-peak)/(last-peak)));
  const danger=["break","gear-hit","lift"].includes(event?.type);
  const wave=["near-fall","escape","rope-save","reversal","submission"].includes(event?.type);
  const down=m.players.find(p=>!p.eliminated && ["down","grounded","caught"].includes(p.mode));
  const contest=m.version>=25 && m.players.find(p=>p.mode==="trapped" || p.mode==="held");
  const pressure=contest?smooth(contest.age/14):0;
  const check=down?smooth(down.age/24)*smooth((down.duration-down.age)/21):.62*pressure;
  const recoil=beat(1,7,30)*(danger?1.15:wave?0:Math.min(1,(event?.impulse??.5)*.59));
  const warn=danger?beat(6,11,58):0;
  const signal=wave?beat(2,12,72):0;
  const drift=Math.sin(.026*m.tick+.21*m.options.seed);
  return {watch:check?(down||contest):age<42?m.players[event?.target]:null,
    drift,recoil,warn,signal,check,lean:.035*Math.sin(m.tick*.059)+.38*check-.22*recoil,
    breath:Math.sin(.069*m.tick), scan:Math.sin(.047*m.tick+.35)*.13};
}
