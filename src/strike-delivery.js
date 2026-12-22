// src/strike-delivery.js
import {smooth} from './motion.js';

const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));

// The step is already in the room coordinates. Pace the transfer over
// that footprint, without advancing the root or reaching after a miss.
export function strideDrive(f,wind,kick){
  const stride=f.stepIn?.travel;
  if(!(stride>0 && wind>0 && f.age>0 && f.age<wind) || f.stepIn.drive || f.flight || f.airFrom || f.launch)return null;
  const speed=f.attackEntry?.kind==='run'?clamp(f.attackEntry.forward,-1,1):0;
  const travel=smooth(stride/(kick?.52:.36));
  const t=f.age/wind;
  const load=Math.sin(Math.PI*smooth(t/.69));
  const push=Math.sin(Math.PI*smooth((t-.31)/.69));
  const carry=Math.sin(Math.PI*smooth(t));
  const distance=travel*(kick?.72:1);
  return {
    forward:distance*(.061*push-.024*load+.06*speed*carry),
    sink:distance*(.031*load+.018*push),
    shoulder:distance*(.075*push-.035*load),
  };
}

// Match the delivery to the committed step and relative stature. A
// deterministic alternation resolves equally good close-range choices.
// Never resample live separation after the defender has started recoiling.
export function browDelivery(f,wind,height){
  if(f.action!=='headbutt' || f.mode!=='attack' || f.flight || f.airFrom || f.launch ||
      f.stepIn?.drive || !(wind>0 && f.duration>wind) || !Number.isFinite(height))return null;
  const drive=f.stepIn?.travel??0;
  const forward=f.attackEntry?.kind==='run'?f.attackEntry.forward:0;
  const across=f.attackEntry?.lateral??0;
  const beat=(f.actionInstance??0)+(f.chain??0)+(f.slot??0);
  const side=Math.abs(across)>.2?Math.sign(across):beat%2?-1:1;
  const kind=drive>.29 || forward>.46 ? 'driving' : height>.105 ? 'rising' :
    height<-.105 ? 'descending' : drive>.105 || Math.abs(across)>.2 ? 'slipping' :
    Math.floor(beat/2)%2 ? 'compact' : 'slipping';
  const load=Math.sin(Math.PI*smooth(f.age/wind));
  const reset=Math.sin(Math.PI*smooth((f.age-wind)/Math.max(1,f.duration-1-wind)));
  const weight=load+reset;
  const slip=kind==='slipping',rise=kind==='rising',down=kind==='descending',rush=kind==='driving';
  return {
    kind,side,weight,
    drop:(rise?.092:rush?.057:slip?.037:down?-.024:.016)*load,
    roll:side*((slip?.19:rush?.082:.04)*load-(slip?.16:.073)*reset),
    turn:side*((slip?.28:rush?.17:.09)*load-(rush?.25:.14)*reset),
    tilt:(rise?.08:down?-.17:rush?.07:-.075)*load+(down?.08:-.054)*reset,
    cover:rise?.6:down?.35:rush?-.32:slip?.23:.82,
  };
}
