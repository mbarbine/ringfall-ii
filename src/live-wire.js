// src/live-wire.js
// Ordinary neutral three-hit strings. The last input still chooses the
// limb. Existing named recipes, directional attacks and counters go first.
export const closers=[
  [
    ["furnace_uppercut","Furnace","uppercut",10,15,8,13,-.176,-.295,.28,-.162,.26,"lift","rise"],
    ["lantern_axe_kick","Red Lantern","axe_kick",13,16,10,14,.139,.334,.30,-.09,-.26,"fold","chop"]
  ],[
    ["carnival_high_hook","Carnival","left_hook",10,15,9,13,.312,.186,-.37,-.086,.39,"turn","wind"],
    ["turbine_crescent_kick","Turbine","crescent_kick",14,17,10,14,-.315,.23,-.45,.066,.34,"turn","wheel"]
  ],[
    ["clasp_punch","Catch and Cross","low_punch",8,13,7,11,.11,-.229,.277,-.157,.32,"fold","shovel"],
    ["river_sweep_kick","Riverbed","sweep_kick",11,15,9,12,.315,.19,.47,-.16,.38,"trip","cut"]
  ],[
    ["eclipse_high_punch","Blackout","high_punch",11,14,9,14,-.32,.215,.42,.046,.421,"snap","hammer"],
    ["piston_side_kick","Last Exit","side_kick",12,16,10,14,.19,-.136,-.38,-.046,-.26,"push","drive"]
  ]
];
export function closingStrike(m,f,p,input,prefix,booked,style) {
  if(m.version<35 || booked || m.options.mode==="training" || prefix.length!==2 ||
    input.guard || input.run || Math.hypot(input.x,input.z)>=.48 || f.outside!==p.outside ||
    Math.hypot(f.x-p.x,f.z-p.z)>1.53 || !["ready","attack","stun","taunt"].includes(p.mode))return;
  const offset=prefix==="PK"?1:prefix==="KP"?2:prefix==="KK"?3:0;
  const role=style??(((m.options.seed>>>5)+f.hits+offset+f.slot)%4);
  const row=closers[role][input.act==="punch"?0:1];
  if(f.stamina>=row[5])return row[0];
}

// An opening is a real position in the venue. Save the drawn layout
// with the match, so a replay does not depend on the current menu state.
export function placeOpening(m,v,layout) {
  if(m.version>=38 && layout==="rush" && m.options.closeStart) {
    m.options.opening=layout;
    for(const f of m.players){f.x=f.slot?1.85:-1.85;f.hype=75;}
    return;
  }
  if(m.version<35 || !m.options.closeStart || !["rail","space","pocket","back"].includes(layout))return;
  const [a,b]=m.players;
  const sign=(m.options.seed&1)?1:-1;
  m.options.opening=layout;
  if(layout==="back" && v.ring) {
    a.x=-v.x+.49;b.x=a.x+1.07;
    a.z=b.z=0;
  } else if(layout==="rail" && v.ring) {
    b.x=v.x-.49;a.x=b.x-1.07;
    a.z=b.z=sign*Math.min(1.55,v.z-.95);
  } else if(layout==="space") {
    a.x=-.94;b.x=.94;
    a.z=.23*sign;b.z=-a.z;
  } else {
    a.x=-.53;b.x=.53;
    a.z=.091*sign;b.z=-a.z;
  }
  a.angle=Math.atan2(b.x-a.x,b.z-a.z);
  b.angle=Math.atan2(a.x-b.x,a.z-b.z);
}

// One approach vector at commitment. No target correction after a dodge.
export function reachIn(m,f,p,input,d) {
  if(m.version<35 || m.options.mode==="training" || 
     !["punch","kick"].includes(input.act) || input.guard || input.run || f.mode!=="ready" ||
     f.outside!==p.outside || d<1.49 || d>2.18 || !["ready","attack","stun","taunt"].includes(p.mode))return;
  const drive=(p.x-f.x)*input.x+(p.z-f.z)*input.z;
  if(Math.abs(input.z)>.48 || drive<-.14 || f.combo?.until>=m.tick)return;
  return input.act==="kick"?"switch_air_kick":"meteor_high_punch";
}

export function surge(m,f,p,hit) {
  const code=f.combo?.code;
  if(m.version<35 || m.options.mode==="training" || f.flight || !f.strikeKey ||
     !code || code.length!==3 || !["kick","punch"].includes(hit.type))return;
  const mix=code.includes("K") && code.includes("P"),leg=hit.zone==="leg";
  hit.flurry=code;
  const h=p.reaction;
  h.flurry=code;
  h.impulse=hit.impulse=Math.min(1.52,Math.max(1.06,h.impulse+.22));
  h.settle+=7;
  h.travel=Math.max(h.travel,leg?.30:mix?.61:.45);
  f.hype=Math.min(100,f.hype+(mix?7:4));
}

// Only a clean hit directed into a nearby rope can load it. Measure to
// the actual face of the ring, not to the nearest corner. The target
// is allowed to brace or commit one return while the rope is compressed.
export function loadRope(m,f,p,v,hit,move) {
  if(m.version<35 || m.options.mode==="training" || !v.ring || p.outside || f.outside ||
     m.players.length!==2 || m.tick<(p.cableUntil??0) || p.hp<=0 ||
     !(hit.flurry || hit.flight || hit.impulse>=.59 || move.damage>=7 || move.id==="headbutt"))return;
  const dx=Math.sin(f.angle),dz=Math.cos(f.angle);
  const axis=Math.abs(dx)>Math.abs(dz)?"x":"z";
  const sign=Math.sign(axis==="x"?dx:dz);
  const depth=v[axis]-sign*p[axis];
  if(depth>.95 || depth<.1)return;
  const load={t:m.tick,axis,sign,travel:Math.max(0,depth-.225),attacker:f.slot};
  p.reaction.travel=0;
  p.reaction.wire=true;
  p.reaction.duration=24;
  p.reaction.impulse=hit.impulse=Math.max(1.04,hit.impulse);
  p.cableUntil=m.tick+91;
  hit.wire=true;
  hit.label+=" · Into the ropes";
  return load;
}
const curve=t=>{const u=Math.min(1,Math.max(0,t));return u*u*(3-2*u);};
export function springReturn(m,f,p,cmd,emit,ledger={}) {
  const w=f.wire,age=m.tick-w.t;
  if(f.mode!=="stun" || !p || p.slot!==w.attacker || p.outside || f.outside || age>23) {
    if(m.version>=39 && f.wirePress)ledger.receipt?.(f,m.tick,f.wirePress,"canceled",age>23?"expired":"target-changed");
    delete f.wirePress;
    delete f.wire;
    ledger.amend?.(f);
    return;
  }
  const displacement=t=>w.travel*curve(t/8)-.46*curve((t-9)/13);
  f[w.axis]+=w.sign*(displacement(age)-displacement(age-1));
  if(age===8)emit(m,"rope",f,p,"On the ropes");
  const reply=cmd.guard || cmd.act==="dodge"?"guard":["punch","kick"].includes(cmd.act)?cmd.act:null;
  if(reply && (reply!==w.reply || cmd.act)) {
    if(m.version>=39) {
      if(f.wirePress)ledger.receipt?.(f,m.tick,f.wirePress,"canceled",reply==="guard"?"defense":"replaced");
      f.wirePress=cmd.act?{...cmd}:null;
      if(f.wirePress)ledger.receipt?.(f,m.tick,f.wirePress,"queued","rope");
    }
    w.reply=reply;ledger.amend?.(f);
  }
  if(age<11 || !w.reply)return;
  return w.reply;
}
