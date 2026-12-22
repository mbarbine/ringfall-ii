// src/action-state.js
// A pose instance has one authority start, even when its move name repeats.
const contextKeys=["guard","hit","strikeKey","chain","kicks","rear","switches","inside",
  "airFrom","flight","jumpRun","spring","rack","turnStart","matPlay","takeoff",
  "spillLanding","stepIn","objectMove","pressSide","dragSide","guardContact",
  "reaction","returning","gripLink","actionStart","haul","vx","vz",
  "releaseMove","missedLift","wire","aerialCatch","perchReach","cornerLanding","landed","jumpMotion","kineticBrake","landingMotion","attackEntry","climb","dropHeight"];

export function initializeActions(m) {
  if(m.version<39)return;
  for(const f of m.players)Object.assign(f,{rules:m.version,clock:m.tick,
    actionInstance:0,actionStartedAt:m.tick,actionPressId:null,actionTransitions:[],
    inputReceipts:[],inputReceiptSeq:0,pressSerial:0});
}

function poseContext(f) {
  const out={tick:f.actionStartedAt,instance:f.actionInstance,pressId:f.actionPressId,
    actionInstance:f.actionInstance,actionStartedAt:f.actionStartedAt,actionPressId:f.actionPressId,
    mode:f.mode,action:f.action,target:f.target,duration:f.duration};
  for(const key of contextKeys)if(f[key]!==undefined)out[key]=structuredClone(f[key]);
  return out;
}

export function completeTransition(f) {
  if(f.rules<39 || !f.actionTransitions?.length)return;
  const last=f.actionTransitions.at(-1);
  if(last.instance===f.actionInstance && last.tick===f.clock)
    f.actionTransitions=[...f.actionTransitions.slice(0,-1),{...poseContext(f),tick:last.tick}];
}

// Steering a settled tie changes its dated context without restarting the
// acquisition pose or pretending that the grip began again on this tick.
export function amendActionInstance(f) {
  if(f.rules<39)return;
  if(f.actionTransitions?.at(-1)?.tick===f.clock)return completeTransition(f);
  f.actionTransitions=[...(f.actionTransitions??[]).slice(-7),{...poseContext(f),tick:f.clock}];
}

export function startActionInstance(f) {
  if(!(f.rules>=39))return;
  f.actionInstance=(f.actionInstance??0)+1;
  f.actionStartedAt=f.clock;
  f.actionPressId=f.activePressId??null;
  f.actionTransitions=[...(f.actionTransitions??[]).slice(-7),poseContext(f)];
}

export function beginActions(m) {
  if(m.version<39)return;
  for(const f of m.players) {
    f.rules=m.version;f.clock=m.tick;
    f.actionRefusal=null;
  }
}

export function finishActions(m) {
  if(m.version<39)return;
  for(const f of m.players) {
    if(f.mode==="attack" && f.actionStart==null)f.actionStart=m.tick-f.age;
    completeTransition(f);
  }
}

export function resetActionHistory(m,previous,next) {
  if(m.version<39)return next;
  Object.assign(next,{rules:m.version,clock:m.tick,actionInstance:previous.actionInstance,
    actionStartedAt:previous.actionStartedAt,actionPressId:null,
    actionTransitions:previous.actionTransitions,inputReceipts:previous.inputReceipts,
    inputReceiptSeq:previous.inputReceiptSeq,pressSerial:previous.pressSerial,
    lastInputPressId:previous.lastInputPressId,pendingPresses:[]});
  startActionInstance(next);
  return next;
}
