import {Input} from "../../src/input.js";
import {createCombatTrace} from "../../src/combat-trace.js";
import {createVisualActionAudit} from "../../src/visual-action-audit.js";
import {step} from "../../src/simulation.js";

// Directly enqueue explicit commands through the real capture and sampler.
// Only this fixture supplies ticks for observation time and neutral polling.
// Browser cases cover native event delivery and the actual monotonic clock.
export function tracedPlayer(m,slot,limit,advanceMatch=step){
  const trace=createCombatTrace(limit),audit=createVisualActionAudit();
  const time=()=>m.tick*1000/60;
  const neutral=()=>({act:null,x:0,z:0,guard:false,run:false});
  const input=Object.assign(Object.create(Input.prototype),{
    edges:[],rules:()=>m.version,pollGamepad:neutral,
    onTrace:(entry,source)=>trace.capture(entry,source,slot,m.tick,time(),m.players[slot].mode)
  });
  function observe(){
    const f=m.players[slot];
    input.observeAuthority(f);audit.receipts(f);trace.authority(m,slot,time());
  }
  observe();
  function advance(command={},other={}){
    if(command.act)input.push(command.act,time(),{...neutral(),...command},"fixture");
    const own=command.act?input.sample(m.players[slot],m.version):command;
    advanceMatch(m,{[slot]:own,[1-slot]:other});
    observe();
    return own.pressId;
  }
  function submit(actors){
    const sample=audit.frame(m.players[slot],actors[slot],time());
    trace.frame(m,actors,sample,time());
  }
  return {trace,audit,input,advance,submit,observe};
}
