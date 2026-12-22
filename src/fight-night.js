// src/fight-night.js
import * as T from "three";
import {fighters} from "./league.js";
import {kickLane} from "./footwork.js";
import {kickCameraCue} from "./kick-performance.js";
import {arenaSignage} from "./arena-signage.js";
import {fitSignageLine} from "./signage-type.js";

// All four panels face inward and share the same live broadcast texture.
// Steel rails, housings, lamp lenses and screen panels batch independently.
export function hangRig(arena,v,id) {
  const rear=-v.z-5.62,wing=v.x+5.31;
  const outdoor=id==="yard";
  const steel=new T.MeshStandardMaterial({color:outdoor?0x76624a:0x404754,roughness:.37,metalness:.61});
  const black=new T.MeshStandardMaterial({color:0x171921,roughness:.52,metalness:.36});
  const lens=new T.MeshBasicMaterial({color:0xffd8ae,toneMapped:false});
  const c=document.createElement("canvas");
  c.width=1024;c.height=256;
  const map=new T.CanvasTexture(c),g=c.getContext("2d");
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const panels=new T.MeshBasicMaterial({map,toneMapped:false});
  for(const sign of [-1,1]) {
    // Tapered, braced light towers outside the audience aisles.
    const x=sign*6.21;
    for(const delta of [-.26,.26])arena.bar([x+delta,-.65,rear],[x+delta,5.38,rear],.047,steel);
    for(let i=0;i<9;i++) {
      const dx=i%2?.26:-.26,y=-.45+i*.64;
      arena.bar([x+dx,y,rear],[x-dx,y+.64,rear],.029,steel);
    }
    for(let i=0;i<4;i++) {
      const y=2.39+i*.77;
      arena.box(x,y,rear+.08,.448,.44,.33,black);
      arena.bar([x,y,rear+.25],[x,y-.035,rear+.35],.174,lens);
    }
    if(!outdoor) {
      const z=-v.z-1.08;
      arena.box(wing*sign,3.54,z,.16,1.83,7.15,black);
      const board=arena.mesh(new T.PlaneGeometry(6.96,1.68),panels,
        (wing-.091)*sign,3.54,z);
      board.rotation.y=-sign*Math.PI/2;
      for(const y of [2.56,4.52])arena.bar([wing*sign,y,z-3.6],[wing*sign,y,z+3.6],.08,steel);
      for(let i=-4;i<=4;i++) {
        const slot=z+i*.777;
        arena.box((wing-.14)*sign,2.34,slot,.23,.28,.47,black);
        arena.bar([(wing-.26)*sign,2.34,slot],[(wing-.32)*sign,2.33,slot],.104,lens);
      }
    }
    const width=3.66;
    // Clear the rear spectators' heads and the main screen's lower corners.
    const screenX=sign*5.9,screenY=3.05;
    arena.bar([x,screenY+.43,rear],[screenX,screenY+.43,rear+.24],.041,steel);
    arena.bar([x,screenY-.43,rear],[screenX,screenY-.43,rear+.24],.041,steel);
    arena.box(screenX,screenY,rear+.24,width+.12,1.035,.14,black);
    arena.mesh(new T.PlaneGeometry(width,.91),panels,screenX,screenY,rear+.33);
  }
  for(const y of [5.12,5.5])arena.bar([-6.6,y,rear],[6.6,y,rear],.057,steel);
  for(let i=0;i<24;i++) {
    const x=-6.6+.55*i,y=i%2?5.12:5.5;
    arena.bar([x,y,rear],[x+.55,10.62-y,rear],.028,steel);
  }
  const color=new T.Color(),warm=new T.Color(0xffe9ca);
  let previous;
  arena.ribbonPaints=0;
  arena.ribbonCue=null;
  return (m,reduced)=>{
    const cue=arenaSignage(m),lead=m.players[cue.slot];
    const heat=cue.t!=null&&cue.priority>0&&!reduced?Math.sin(Math.PI*Math.min(1,Math.max(0,m.tick-cue.t)/50)):0;
    const primary=lead?.design?.color??fighters[lead?.id]?.palette?.primary??v.color;
    lens.color.copy(warm).lerp(color.set(primary),.15+.58*heat);
    const title=cue.title,sub=cue.sub+(cue.score&&cue.kind!=="score"?" · "+cue.score:"");
    const category=cue.kind==="result"?"FRWF / FINAL":cue.count!=null?"FRWF / OFFICIAL COUNT":"FRWF / "+cue.venue;
    const key=[title,sub,category,primary].join("|");
    arena.ribbonCue={kind:cue.kind,title,short:cue.short,sub,slot:cue.slot,team:cue.team,count:cue.count,t:cue.t,event:cue.event?.n??null,priority:cue.priority};
    if(key===previous)return;
    previous=key;
    arena.ribbonPaints++;
    const ink="#"+color.getHexString();
    g.fillStyle="#0b1019";g.fillRect(0,0,1024,256);
    const gradient=g.createLinearGradient(0,0,1024,0);
    gradient.addColorStop(0,ink);gradient.addColorStop(.54,"#171820");gradient.addColorStop(1,ink);
    g.fillStyle=gradient;g.fillRect(0,0,1024,256);
    for(const side of [-1,1])for(let j=0;j<5;j++) {
      const x=512+side*(395+j*38);
      g.strokeStyle=j===2?"#ffd79b":"#151620";g.lineWidth=j===2?5:19;
      g.beginPath();g.moveTo(x,0);g.lineTo(x-side*82,128);g.lineTo(x,256);g.stroke();
    }
    g.fillStyle="#ffd19e";
    fitSignageLine(g,category,512,56,706,{size:31,minSize:24,weight:"800",align:"center"});
    g.fillStyle=cue.count!=null?"#ffe6a5":cue.kind==="miss"||cue.kind==="block"?"#bbd7e7":"#fff4db";
    const headline=fitSignageLine(g,title,512,159,718,{size:93,minSize:45,weight:"italic 1000",align:"center"});
    g.fillStyle="#fff3ce";
    const subtitle=fitSignageLine(g,sub,512,215,704,{size:29,minSize:21,weight:"700",align:"center"});
    arena.ribbonLines={headline,subtitle};
    g.fillStyle="#09081066";
    for(let y=0;y<256;y+=4)g.fillRect(0,y,1024,1);
    map.needsUpdate=true;
  };
}

// A low shoulder-height camera that stays on the chosen side of the ring.
// Actor bounds and obstruction checks remain in charge of final clearance.
export function followExchange(m,live,eye,focus,phone) {
  if(live.length!==2 || !live.every(f=>["ready","taunt","attack","dodge","stun","jump"].includes(f.mode)))return 0;
  const [a,b]=live;
  if(a.outside!==b.outside)return 0;
  const d=Math.hypot(a.x-b.x,a.z-b.z);
  const proximity=Math.max(0,Math.min(1,(3.18-d)/1.78));
  const floor=a.outside?-.67:0;
  const last=m.events.findLast(e=>e.t<=m.tick && m.tick-e.t<32 && e.outcome==="hit");
  const beat=last?Math.sin(Math.PI*(m.tick-last.t)/32):0;
  const big=last?.flurry || last?.wire || last?.counter;
  const low=last?.zone==="leg";
  const air=a.flight || b.flight || a.mode==="jump" || b.mode==="jump";
  const swing=proximity*Math.sin(m.tick*.014+(m.options.seed%7))*.146;
  const dx=eye.x-focus.x,dz=eye.z-focus.z;
  eye.x=focus.x+dx*Math.cos(swing)+dz*Math.sin(swing);
  eye.z=focus.z+dz*Math.cos(swing)-dx*Math.sin(swing);
  eye.y+=(floor+1.29+(air?.6:0)+(low?-.34:.12)*beat-eye.y)*proximity*.91;
  focus.y+=floor+proximity*(.072+(low?-.24:.09)*beat);
  eye.lerp(focus,proximity*(phone?.036:.118)+(big?.11:.043)*beat);
  if(last) {
    const target=m.players[last.defender??last.target];
    if(target) {
      focus.x+=(target.x-focus.x)*beat*.19;
      focus.z+=(target.z-focus.z)*beat*.19;
    }
  }
  // Only the latest resolved exchange may accent the existing camera.
  // A subsequent punch or miss must not revive an older kick beat.
  if(m.version>=39){
    const resolved=m.events.findLast(e=>e.t<=m.tick && m.tick-e.t<28 && typeof e.outcome==="string" && !e.pairRecovery);
    if(resolved && typeof resolved.move==="string" &&
       (resolved.type==="kick" || /kick|roundhouse|heel_drop|crescent|sweep|dropkick|jumping_knee|flying_knee/.test(resolved.move))){
      const cue=kickCameraCue(resolved,m.tick,kickLane(resolved.move),phone);
      if(cue){eye.y+=cue.eyeY;focus.y+=cue.focusY;eye.lerp(focus,cue.dolly);}
    }
  }
  return big && !low && !air ? beat*.62:0;
}
