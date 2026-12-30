// This same module is bundled against each checkout's own live authority.
// Only the original pair of commands crosses the boundary between matches.
import {createMatch,step,HZ,currentRules} from "../../src/simulation.js";
import {motionLabOptions,motionLabAttackInput} from "../../src/motion-lab-exchange.js";
import {throwStage} from "../../src/performance.js";
import {supportWeight} from "../../src/grip-fit.js";
import {replayState} from "../../src/replay-tape.js";

export const move="dockyard_powerslam";
export const phases=["opening","approach","first-contact","load","release","landing","prone","recovery"];
export const angles=["Hard cam","Ringside"];
const check=(ok,reason)=>{if(!ok)throw Error(reason);};

export function observedPhases(rows){
  const seen=type=>rows.filter(row=>row.events.some(e=>e.type===type));
  const once=type=>{
    const found=seen(type);
    check(found.length===1,"Missing or ambiguous "+type+" event.");
    const row=found[0],events=row.events.filter(e=>e.type===type),event=events[0];
    check(events.length===1&&event.t===row.match.tick&&event.slot===0&&event.target===1,"Unexpected "+type+" participants.");
    return {row,event};
  };
  const grip=once("grip"),lift=once("lift"),hit=once("throw");
  const contact=grip.row.match.tick,pickup=lift.row.match.tick,landing=hit.row.match.tick;
  const linked=(m,a,b)=>m.players[0].mode===a&&m.players[1].mode===b&&
    m.players[0].target===1&&m.players[1].target===0;
  check(rows.length<=421&&rows.every(({match:m},i)=>m.tick===i&&m.version===39&&m.options.seed===17&&
    m.options.venue==="dome"&&m.options.mode==="singles"&&m.players.length===2&&
    m.players[0].id==="chad"&&m.players[1].id==="dale"&&!m.result),"Changed opening or discontinuous authority.");
  check(!seen("reversal").length&&contact>1&&contact<pickup&&pickup<landing&&linked(grip.row.match,"grip","held"),
    "Missing reciprocal first grip.");
  const arc=rows.slice(pickup,landing);
  check(arc.every(({match:m})=>linked(m,"throw","thrown")&&m.players.every(p=>p.action===move)),
    "Interrupted or changed lift.");
  // Mark the loaded shoulder and the end of the authored hand support.
  // Neither marker asserts that deformed glove and skin surfaces meet.
  const loaded=arc.find(({match:m})=>throwStage(m.players[0])>=.51);
  const released=arc.find(({match:m})=>{
    const stage=throwStage(m.players[0]);
    return stage>=.81&&supportWeight(stage)===0;
  });
  check(loaded&&released&&supportWeight(throwStage(loaded.match.players[0]))>.99,"Missing load or release.");
  const down=hit.row.match.players[1];
  check(hit.event.move===move&&hit.event.outcome==="hit"&&down.mode==="down"&&down.landed&&
    down.hp<rows[landing-1].match.players[1].hp&&rows[landing+12]?.match.players[1].mode==="down",
    "Missing observed knockdown.");
  const ready=rows.find(({match:m})=>m.tick>landing&&m.players.every(p=>p.mode==="ready"));
  check(ready,"Missing recovery.");
  const ticks=[0,contact-1,contact,loaded.match.tick,released.match.tick,landing,landing+12,ready.match.tick];
  check(ticks.every((tick,i)=>i===0||tick>ticks[i-1]),"Invalid phase order.");
  return phases.map((phase,i)=>({phase,tick:ticks[i]}));
}

export function authorityRow(m){
  return JSON.stringify([replayState(m),m.events]);
}

export function comparisonAction(tape){
  check(HZ===60&&currentRules===39,"Requalify the 60 Hz rules 39 fixture.");
  const options=motionLabOptions({ids:["chad","dale"],approach:true});
  const game=createMatch(options),commands=[],rows=[];
  let entry=null,landed=false;
  if(tape)check(Array.isArray(tape)&&tape.length>0&&tape.length<=420,"Invalid command count.");
  function record(serial){
    const events=game.events.filter(e=>e.n>serial);
    rows.push({match:structuredClone(game),events:structuredClone(events),state:authorityRow(game)});
    if(events.some(e=>e.type==="throw"))landed=true;
  }
  record(0);
  while(!landed||!game.players.every(p=>p.mode==="ready")){
    const {tick,serial}=game;
    check(tick<420,"Action did not recover within seven seconds.");
    if(entry===null&&game.players[1].x-game.players[0].x<=1.1)entry=tick;
    const expected=entry===null?[{x:1},{x:-1}]:[motionLabAttackInput(tick-entry)??{},{}];
    const pair=tape?tape[tick]:expected;
    check(JSON.stringify(pair)===JSON.stringify(expected),"Command tape or entry timing changed.");
    commands.push(pair);
    step(game,structuredClone(pair));
    check(game.tick===tick+1,"Stopped authority clock.");
    record(serial);
  }
  check(!tape||commands.length===tape.length,"Recovery timing changed.");
  return {options,commands,rows,plan:observedPhases(rows)};
}
