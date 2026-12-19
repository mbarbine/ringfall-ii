// src/combat-expression.js
// Shared presentation vocabulary. No simulation inputs or authority changes.
import {groundEventFeedback} from "./ground-move-catalog.js";
const profiles={
  "jab": {
    "snap": 1.3,
    "body": 0.65,
    "roll": 0.45,
    "delay": 2,
    "duration": 15,
    "crack": 1.12,
    "low": 0.82,
    "tail": 0.82
  },
  "hook": {
    "snap": 1.12,
    "body": 0.9,
    "roll": 1.3,
    "delay": 3,
    "duration": 22,
    "crack": 0.99,
    "low": 1.08,
    "tail": 1.1
  },
  "upper": {
    "snap": 1.2,
    "body": 1.05,
    "roll": 0.65,
    "delay": 3,
    "duration": 23,
    "crack": 1.07,
    "low": 1.09,
    "tail": 1.12
  },
  "palm": {
    "snap": 1.25,
    "body": 0.65,
    "roll": 1.1,
    "delay": 2,
    "duration": 16,
    "crack": 1.24,
    "low": 0.74,
    "tail": 0.83
  },
  "brow": {
    "snap": 0.9,
    "body": 1.22,
    "roll": 0.7,
    "delay": 2,
    "duration": 21,
    "crack": 0.82,
    "low": 1.17,
    "tail": 1.12
  },
  "kick": {
    "snap": 0.94,
    "body": 1.3,
    "roll": 0.85,
    "delay": 4,
    "duration": 25,
    "crack": 0.91,
    "low": 1.13,
    "tail": 1.15
  },
  "sweep": {
    "snap": 0.58,
    "body": 1.15,
    "roll": 1.25,
    "delay": 4,
    "duration": 24,
    "crack": 0.86,
    "low": 1.08,
    "tail": 1.08
  },
  "drive": {
    "snap": 0.85,
    "body": 1.36,
    "roll": 0.75,
    "delay": 4,
    "duration": 26,
    "crack": 0.87,
    "low": 1.19,
    "tail": 1.18
  },
  "default": {
    "snap": 1,
    "body": 1,
    "roll": 1,
    "delay": 3,
    "duration": 20,
    "crack": 1,
    "low": 1,
    "tail": 1
  }
};
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export function impactPhrase(hit={}){
 const move=typeof hit.move==="string"?hit.move:"";
 if(hit.direct==="brow"||/headbutt/.test(move))return "brow";
 if(hit.direct==="palm"||/slap|smack|palm/.test(move))return "palm";
 if(hit.accent==="trip"||hit.flight==="trip"||/sweep|reap|shin_|calf/.test(move))return "sweep";
 if(["push","crash","lift"].includes(hit.flight)||["push","crash","lift"].includes(hit.accent)||/spear|lariat|running_|diving_/.test(move))return "drive";
 if(/uppercut|shovel/.test(move))return "upper";
 if(/hook|cross/.test(move)||hit.accent==="turn")return "hook";
 if(/jab|high_punch/.test(move)||hit.accent==="snap")return "jab";
 if(hit.type==="kick"||/kick|knee/.test(move)||hit.zone==="leg")return "kick";
 return "default";
}
export function impactProfile(hit){
 const profile=profiles[impactPhrase(hit)],ground=groundEventFeedback(hit);
 return ground?{...profile,crack:ground.crack,low:ground.low,tail:ground.tail}:profile;
}
export function contactAccent(hit,age){
 const zero={head:0,body:0,roll:0,brace:0,camera:0};
 if(!hit||!Number.isFinite(age)||age<0||hit.outcome&&hit.outcome!=="hit")return zero;
 const p=impactProfile(hit);
 const end=Math.min(p.duration,Number.isFinite(hit.duration)?hit.duration+(hit.settle??12):p.duration);
 if(age>=end||end<=0)return zero;
 const strength=clamp(Number.isFinite(hit.impulse)?hit.impulse:.7,0,1.6);
 const envelope=(at,rise,finish)=>{const t=clamp(at/Math.max(.1,rise));const u=clamp((finish-at)/Math.max(.1,finish-rise));return t*t*(3-2*t)*u*u*(3-2*u);};
 const snap=envelope(age,2.5,end*.72),body=envelope(age-p.delay,4,Math.max(4.1,end-p.delay));
 const late=envelope(age-5,4,Math.max(4.1,end-5));
 const side=hit.side===-1?-1:1,zone=hit.zone;
 return {head:strength*p.snap*snap*(zone==="head"?1:.32),body:strength*p.body*body*(zone==="body"?1:zone==="leg"?.66:.48),roll:side*strength*p.roll*(.64*body-.23*late),brace:strength*late,camera:strength*(.62*p.snap*snap+.38*p.body*body)};
}
