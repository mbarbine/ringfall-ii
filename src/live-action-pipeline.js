// src/live-action-pipeline.js
import {ropeControl} from "./grip-policy.js";
// Current-only action lifecycle and paired receipt ownership. No version routing.
export function dispatchLiveAction(m,f,p,input,human,api) {
  const {performAction,startActionInstance,amendActionInstance,completeTransition,inputReceipt}=api;
  if(!input.act)return performAction(m,f,p,input,human);
  const checking=ropeControl(m) && f.mode==="rush" && !f.rush?.check;
  const before={target:f.target,mode:f.mode,action:f.action,age:f.age,buffer:f.buffer,inside:f.inside,
    release:f.turnStart?.release,commit:f.commit,rack:f.rack,haul:f.haul,event:m.serial};
  f.activePressId=input.pressId??null;
  try {
  performAction(m,f,p,input,human);
  const queued=f.commit && f.commit!==before.commit || f.buffer && f.buffer!==before.buffer || f.inside?.next && f.inside!==before.inside ||
    f.turnStart?.release && f.turnStart.release!==before.release || f.rack?.press && f.rack!==before.rack && f.rack.press.pressId===input.pressId;
  const checked=checking && !!f.rush?.check;
  const whipped=ropeControl(m)&&before.mode==="grip"&&m.players[before.target]?.mode==="whipped";
  const accepted=checked || f.mode!==before.mode || f.action!==before.action || f.age<before.age ||
    f.inside!==before.inside || m.serial!==before.event;
  const status=queued?"queued":accepted?"started":"rejected";
  if(accepted && f.mode==="attack" && (["punch","kick","kung","smack","fly"].includes(input.act) || input.act==="headbutt"))
    f.recentStrikes=[...(f.recentStrikes??[]).slice(-3),f.action];
    if(f.inside?.t===m.tick && f.actionStartedAt!==m.tick)startActionInstance(f);
    if(f.haul && f.haul!==before.haul)amendActionInstance(f);
    completeTransition(f);
    if(human)inputReceipt(f,m.tick,input,status,queued?(f.commit?"grip":f.rack?.press?"carry":"recovery"):checked?"rush-check":accepted?undefined:
      f.actionRefusal?.reason??(f.mode!=="ready"?"busy":"unavailable"),{
        ...(f.actionRefusal??{}),...(accepted?{move:whipped?"whip":f.action??f.inside?.id,target:whipped?before.target:f.target,
          actionInstance:f.actionInstance}:{}),
      });
  } finally {f.activePressId=null;}
}

export function resolveLiveMat(m,inputs,freeMount,api) {
  const {advanceMat,matAPI,inputReceipt}=api;
  const before=m.players.map(f=>({mode:f.mode,mat:f.matPlay,serial:m.serial}));
  for(const f of m.players) {
    if(f.mode==="ready")f.activePressId=inputs[f.slot].pressId??null;
  }
  let paired;
  try {paired=advanceMat(m,inputs,matAPI,freeMount);}
  finally {for(const f of m.players)f.activePressId=null;}
  for(const f of m.players) {
    if(!(paired&(1<<f.slot)))continue;
    const old=before[f.slot],cmd=inputs[f.slot],g=f.matPlay;
    const impact=m.events.findLast(e=>e.n>old.serial && e.attacker===f.slot &&
      e.mat && /^mat_(left|right|body_hook)$/.test(e.move));
    if(!cmd.act)continue;
    // The ground scheduler owns its original press through a landing or
    // mounted burst. Do not overwrite its queued/terminal receipt as busy.
    if(cmd.pressId!=null && f.inputReceipts?.some(r=>
      r.pressId===cmd.pressId && r.tick===m.tick))continue;
    const strike=cmd.act==="punch" || cmd.act==="kick";
    const escaped=old.mode==="grounded" && m.events.findLast(e=>e.n>old.serial &&
      e.slot===f.slot && (e.type==="escape" || e.type==="reversal" && e.move==="bridge_escape"));
    if(old.mode==="ready" && f.mode==="mat") {
      inputReceipt(f,m.tick,cmd,"started",undefined,{move:f.action,actionInstance:f.actionInstance});
    }else if(old.mode==="mat" && strike && impact && g?.queuedAt===f.age) {
      inputReceipt(f,m.tick,cmd,"started",undefined,{move:impact.move,actionInstance:f.actionInstance});
    }else if(old.mode==="mat" && strike && g?.queuedAt===f.age && g.queued!=null) {
      if(!cmd.cpu)f.matPlay={...g,press:{...cmd}};
      inputReceipt(f,m.tick,cmd,"queued","mount",{move:cmd.act==="kick"?"mat_body_hook":"mounted-strike"});
    }else if(old.mode==="grounded" && (g?.evade && g.evade!==old.mat?.evade || escaped)) {
      inputReceipt(f,m.tick,cmd,"started","escape",{move:escaped?.move==="bridge_escape"?escaped.move:"mat-escape",actionInstance:f.actionInstance});
    }else inputReceipt(f,m.tick,cmd,"rejected",old.mode==="mat" && g?.queued?"queue-full":"busy");
  }
  return paired;
}
