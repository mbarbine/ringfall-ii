// src/footwork.js
// Coordinates below are metres in the initial facing plane. The contact
// solver still owns extension and the direction to a moving opponent.
const limit=t=>Math.min(1,Math.max(0,t));
export function kickLane(id) {
  if (/sweep|reap/.test(id)) return "reap";
  if (/shin_|calf|low_kick/.test(id)) return "cut";
  if (/axe|heel_drop/.test(id)) return "drop";
  if (/crescent|wheel_kick/.test(id)) return "wheel";
  if (/roundhouse|arc_kick|switch/.test(id)) return "round";
  if (/side_kick|thrust|back_kick/.test(id)) return "drive";
  return "snap";
}

// Draw a bow across the linear target path. Both endpoints vanish so
// the reach benchmark still measures the actual shin, hand or head.
export function traceKick(v,id,side,t) {
  const bow=Math.sin(Math.PI*limit(t)), late=bow*limit((t-.41)/.45);
  if(id==="pendulum_high_kick") {
    v.x+=side*(.38*bow-.56*late);
    v.y-=.36*bow-.47*late;
    v.z-=.17*bow;
    return;
  }
  if(id==="return_sweep_kick") {
    v.x+=side*(.45*bow-.64*late);
    v.y-=.205*bow;
    v.z+=.12*late;
    return;
  }
  if(id==="switch_low_kick") {
    v.x-=side*(.24*bow+.18*late);
    v.y+=.26*bow;
    v.z-=.13*late;
    return;
  }
  switch(kickLane(id)) {
    case "reap":
      if(id==="inside_reap_kick") {
        v.x-=side*(.28*bow+.16*late); v.y-=.118*bow; v.z+=.13*late;
      } else {
        v.x+=side*(.34*bow+.14*late); v.y-=.23*bow; v.z-=.115*bow;
      }
      break;
    case "cut":
      v.x+=side*(id==="inside_shin_kick"?-.27:.25)*bow; v.y+=.08*bow; break;
    case "drop":
      if(id==="heel_drop_kick") {
        v.x-=side*(.21*bow-.24*late); v.y+=.37*bow+.57*late; v.z+=.12*bow;
      } else {
        v.x+=side*(.28*bow-.19*late); v.y+=.46*bow+.36*late; v.z-=.14*bow;
      }
      break;
    case "wheel":
      v.x+=(id==="wheel_kick"?side:-side)*(.36*bow+.23*late);
      v.y+=.18*bow; break;
    case "round":
      v.x+=side*.34*bow; v.y+=.12*late; break;
    case "drive":
      v.x+=side*.13*bow; v.z-=.22*bow; v.y+=.17*bow; break;
    default:
      v.z-=.145*bow;
  }
}
export function pivotKick(pivot,id,side,t,wind) {
  const phase=t/wind;
  const load=Math.sin(Math.PI*limit(phase));
  const drive=Math.sin(Math.PI*.5*limit(phase))**2 * (1-limit((t-wind-.04)/.26));
  const lane=kickLane(id);
  if(id==="pendulum_high_kick") {
    pivot.position.x+=side*.088*load;
    pivot.rotation.z+=side*(.28*load-.13*drive);
    pivot.rotation.y+=side*(.32*load-.28*drive);
  } else if(id==="return_sweep_kick") {
    pivot.position.y-=.101*load+.07*drive;
    pivot.rotation.y+=side*(.36*load-.52*drive);
    pivot.rotation.z+=side*(.22*load-.15*drive);
    pivot.position.z+=.086*drive;
  } else if(id==="switch_low_kick") {
    pivot.position.y-=.066*drive;
    pivot.position.z+=.11*drive;
    pivot.rotation.y-=side*(.32*load-.42*drive);
    pivot.rotation.z+=side*.13*drive;
  } else if (lane==="drop") {
    pivot.rotation.x-=.157*load;
    if(id==="heel_drop_kick") pivot.rotation.y-=side*.19*load;
    pivot.position.z+=.155*load;
    pivot.position.y+=.098*load;
  } else if (lane==="reap" || lane==="cut") {
    const deep=lane==="reap";
    pivot.rotation.y+=side*((id.startsWith("inside_")?-.24:deep?.39:.21)*load-(deep?.46:.22)*drive);
    pivot.position.y-=(deep?.128:.056)*drive;
    pivot.rotation.z-=side*(deep?.205:.09)*drive;
    pivot.rotation.x-=.16*drive;
    pivot.position.z+=.12*drive;
  } else if (lane==="wheel" || lane==="round") {
    pivot.rotation.y+=side*(id==="wheel_kick"?.37:lane==="wheel"?-.37:.24)*load;
    pivot.rotation.z-=side*.13*load;
  }
}

export function legLoad(f,tick) {
  if (!f.legHit) return 0;
  const age=tick-f.legHit.t;
  return age<0?0:f.legHit.load*limit(1-age/225);
}
export function recordLeg(f,tick,action,force) {
  const side=action==="inside_shin_kick" || action==="inside_reap_kick" ? 1 : -1;
  const last=f.legHit?.side===side?legLoad(f,tick):0;
  f.legHit={t:tick,side,load:limit(last+.34+.25*force)};
  return side;
}
