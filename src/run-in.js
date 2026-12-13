// src/run-in.js
// A one-off visitor in unranked local singles. Derive the booking from
// the seed without consuming the fighters' random stream.
import {contactZone} from "./impact.js";
import {moveAt,venues} from "./league.js";

export function booking(seed) {
  let h=Math.imul((seed^0x694713)>>>0,0x9e3779b1)>>>0;
  h=(h^(h>>>16))>>>0;
  return h%6===0 ? 1320+((h>>>9)%901) : 0;
}

const finish=(guest,m,actor,outcome,emit)=>{
  const ring=venues[m.options.venue];
  const dx=ring.x-Math.abs(guest.x), dz=ring.z-Math.abs(guest.z);
  const toX=dx<dz?(guest.x<0?-1:1)*(ring.x+1.32):guest.x;
  const toZ=dz<=dx?(guest.z<0?-1:1)*(ring.z+1.32):guest.z;
  const event=emit(m,outcome,actor,null,{
    "fan-aid":"Second wind", "fan-out":"Fan over the ropes", "fan-ko":"Fan down",
    "fan-exit":"Back to the stands"
  }[outcome]);
  if(outcome==="fan-out") event.edge=[toX,toZ];
  Object.assign(guest,{outcome,end:m.tick,toX,toZ,actor:actor.slot});
};

export function runIn(m,emit) {
  if(m.options.mode!=="singles" || m.options.format!=="standard" ||
     !venues[m.options.venue].ring || m.result || m.intermission) return;
  const start=booking(m.options.seed);
  if (!start || m.tick<start) return;
  const v=venues[m.options.venue];
  if (!m.visitor) {
    if (m.tick>start+420 || m.pin || m.lock || m.players.some(p=>p.outside) ||
        !m.events.some(e=>["throw","signature","corner-hit","reversal","combo","dive-hit"].includes(e.type) &&
          m.tick-e.t<=245)) return;
    const [a,b]=m.players;
    const helper=a.hp<=b.hp?a:b;
    // The spectator comes from an open section of the back rail.
    const x=Math.max(-3.65,Math.min(3.65,(a.x+b.x)*.5+((m.options.seed&1)?1:-1)*1.86));
    m.visitor={slot:helper.slot,start:m.tick,x,z:-v.z-2.7,angle:0};
    emit(m,"fan-in",helper,null,"A fan jumps the rail");
    return;
  }
  if (m.visitor.outcome) return;
  const g=m.visitor={...m.visitor};
  const ally=m.players[g.slot],rival=m.players[1-g.slot],age=m.tick-g.start;
  if (age<=59) {
    g.z=-v.z-2.7+3.82*age/59;
    return;
  }
  if (age>232 || m.pin || m.lock || ally.outside || rival.outside) {
    finish(g,m,ally,"fan-exit",emit);
    return;
  }
  const range=Math.hypot(g.x-rival.x,g.z-rival.z);
  const facing=((g.x-rival.x)*Math.sin(rival.angle)+(g.z-rival.z)*Math.cos(rival.angle))/Math.max(.01,range);
  const swing=rival.mode==="attack" && moveAt(rival.action,m.version);
  const frame=swing && rival.age/60-swing.anticipationDuration;
  // Only the active arc can catch a fan. The same swing cannot score twice.
  if(swing && !rival.hit && ["quick","heavy"].includes(swing.category) &&
     frame>=0 && frame<.082 && facing>.52 && range<Math.min(1.05,swing.maximumRange)) {
    g.zone=contactZone(rival.action);
    g.move=rival.action;
    g.approach=g.angle;
    g.angle=Math.atan2(rival.x-g.x,rival.z-g.z);
    // Favor the clear side of the other wrestler when the guest lands.
    g.clearSide=Math.sign((ally.x-g.x)*Math.cos(g.angle)-(ally.z-g.z)*Math.sin(g.angle)) || 1;
    rival.hit=true;
    finish(g,m,rival,"fan-ko",emit);
    return;
  }
  if (rival.mode==="ready" && rival.guard && facing>.21 && range<.85) {
    finish(g,m,rival,"fan-out",emit);
    return;
  }
  // Some supporters try to distract the leader before circling to the
  // trailing wrestler. They take the same risk crossing a live strike.
  const intercept=m.options.seed%3!==0 && age<154;
  const dx=(intercept?rival.x+.68*Math.sin(rival.angle):ally.x)-g.x;
  const dz=(intercept?rival.z+.68*Math.cos(rival.angle):ally.z)-g.z;
  const d=Math.hypot(dx,dz);
  if (!intercept && d<.98 && !["held","grip","thrown","throw","carried","carrier"].includes(ally.mode)) {
    // Help cannot heal damage, pin, change control or end a round.
    ally.hype=Math.min(100,ally.hype+12);
    finish(g,m,ally,"fan-aid",emit);
    return;
  }
  if (d>(intercept?.12:.78)) {
    const avoid=Math.min(1,Math.max(0,((intercept?.68:.99)-range)*2.9));
    const turn=(m.options.seed&1?1:-1)*avoid*1.16;
    const next=Math.atan2(dx,dz)+turn;
    const angle=next-g.angle;
    g.angle+=Math.max(-.19,Math.min(.19,Math.atan2(Math.sin(angle),Math.cos(angle))));
    g.x=Math.max(.24-v.x,Math.min(v.x-.24,g.x+.069*Math.sin(g.angle)));
    g.z=Math.max(.24-v.z,Math.min(v.z-.24,g.z+.069*Math.cos(g.angle)));
  }
}
