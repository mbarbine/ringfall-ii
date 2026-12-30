// src/clutch-controls.js
import {beatOpen} from './chain.js';
import {breakoutCue} from './struggle.js';

// The next authoritative tick consumes the press. A timed training escape
// and a live struggle share a button but have different acceptance windows.
export function clutchLayout(m,f,battle=breakoutCue(m,f)){
  const hold=m.lock;
  if(!hold||m.version<39||f.eliminated)return;
  const owner=hold.owner===f.slot,defender=hold.defender===f.slot;
  const short=hold.move==='clutch',title=short?'Claw choke':'Riverbend clutch';
  const next=Math.floor(hold.age)+1,beat=Math.floor(next/42);
  const frame=(buttons,note,ready=false,spent=false)=>({
    buttons,clutch:{title,note,ready,spent,next},
  });
  if(m.phase!=='live'||m.result||m.intermission||!owner&&!defender)
    return frame({},'');
  if(defender && battle?.kind==='lock'){
    if(battle.out)return frame({},'No strength left');
    const age=m.tick+1-battle.last;
    const ready=age>=3;
    const bonus=ready&&beatOpen(next)&&m.tick+1-(battle.bonus??-99)>18;
    const note=!ready?'Release between taps':bonus?'Tap now for a bonus':'Tap repeatedly to escape';
    return frame({grapple:'Break hold'},note,ready);
  }
  if(short&&next>78)return frame({},'Releasing the hold');
  const taken=(owner?hold.attack:hold.escape)===beat;
  const ready=!taken&&beatOpen(next);
  const note=taken?(owner?'Pressure applied':'Escape timed'):
    ready?'Tap now':'Wait for the green zone';
  return frame(owner?{action:'Tighten hold'}:{grapple:'Break hold'},note,ready,taken);
}

// A paced defender can bank two elapsed input slots at six ticks. The
// ordinary three-tick input remains legal. Never disable a legal press to
// draw the longer pacing cue. Owners and timed-only drills keep their beat.
export function clutchReadout(clutch,battle,tick,paced){
  const progress=battle&&!battle.out?' · '+battle.points+' / '+battle.need:'';
  if(paced&&battle?.kind==='lock'&&!battle.out&&battle.title&&clutch.note){
    const ready=clutch.ready&&tick+1-battle.last>=6;
    return {title:battle.title+progress,note:(ready?'Tap now':'Release between taps')+' · '+clutch.title};
  }
  return {title:clutch.title+progress,note:clutch.note};
}
