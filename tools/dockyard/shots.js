// Deterministic replay framing. The same fitted bounds, director and
// highlight timebase are used at any seek order or playback speed.
import {Box3,Vector3,MathUtils} from 'three';
import {exchangeCinema} from '../../src/exchange-cinema.js';
import {highlightFrame} from '../../src/highlight-desk.js';

const up=new Vector3(0,1,0);
const smooth=MathUtils.smoothstep;
const points=players=>players.flatMap(p=>Object.values(p.bones).map(point=>new Vector3(...point)));
const center=pts=>new Box3().setFromPoints(pts).getCenter(new Vector3());
export function frameDistance(pts,target,direction,aspect,fov,padding=.22){
  const right=up.clone().cross(direction).normalize(),y=direction.clone().cross(right);
  const half=Math.tan(fov*Math.PI/360);
  // Project each landmark into the actual camera basis. Reserve the near
  // edge of a padded landmark for boots, hair, the HUD and minor changes.
  return Math.max(...pts.map(p=>{
    const v=p.clone().sub(target);
    return v.dot(direction)+padding+Math.max(
      (Math.abs(v.dot(right))+padding)/(half*aspect*.91),
      (Math.abs(v.dot(y))+padding)/(half*.88));
  }));
}

// Fixed cameras must also contain the receiver after the throw, including
// a narrow split pane. Use one envelope per episode so orbiting stays put.
export function overview(ep,direction,aspect,fov){
  const pts=ep.frames.flatMap(r=>points(r.players));
  const target=center(pts);
  const distance=frameDistance(pts,target,direction.clone().normalize(),aspect,fov,.245);
  return {target,distance};
}

function smoothTrack(rows,key,radius){
  return rows.map((_,t)=>{
    let weight=0,sum=key==='distance'?0:new Vector3();
    for(let j=Math.max(0,t-radius);j<=Math.min(rows.length-1,t+radius);j++){
      const w=radius+1-Math.abs(t-j);
      weight+=w;
      if(key==='distance')sum+=rows[j][key]*w;
      else sum.addScaledVector(rows[j][key],w);
    }
    return key==='distance'?sum/weight:sum.divideScalar(weight);
  });
}

export function cameraPath(ep,aspect,fov){
  const sign=ep.seat?-1:1;
  const rows=ep.frames.map((row,t)=>{
    const cue=exchangeCinema(row.match,row.match.players,aspect<1);
    const beat=highlightFrame(ep.clip,t,true);
    const pts=points(row.players),target=center(pts);
    const gather=smooth(t,0,ep.beat-(ep.reversal?4:22));
    const turn=smooth(t,ep.beat-(ep.reversal?5:19),ep.beat+7);
    const exit=smooth(t,ep.beat+12,ep.beat+63);
    const side=sign*(.46-.86*gather+.62*turn+.20*exit);
    const direction=new Vector3(side,.29-.18*gather+.15*exit+(cue?.eyeY??0)*.22,1).normalize();
    target.y+=.045+(cue?.focusY??0)*.34;
    const min=4.95-.99*gather-.45*turn+1.12*exit-(cue?.dolly??0)*.85;
    return {pts,target,direction,minimum:min,rate:beat?.rate??1,kind:cue?.kind??'neutral'};
  });
  const targets=smoothTrack(rows,'target',5);
  for(const [t,r] of rows.entries()){
    r.target=targets[t];
    r.distance=Math.max(r.minimum,frameDistance(r.pts,r.target,r.direction,aspect,fov,.24));
  }
  // Look ahead and out of a wide arc. No zoom pulse on a single extreme.
  const distances=smoothTrack(rows,'distance',9);
  return rows.map(({target,direction,distance,rate,kind},t)=>{
    for(let j=Math.max(0,t-14);j<Math.min(t+15,rows.length);j++)
      distance=Math.max(distance,rows[j].distance-.065*Math.abs(t-j));
    return {target,direction,distance:Math.max(distance,distances[t]),kind,rate};
  });
}

export function detailView(mode,ep,t,players,geometry,focus,handOwner){
  const holder=mode==='hands'&&[0,1].includes(handOwner)?handOwner:
    mode==='face'&&focus!=null?focus:ep.reversal&&t>=ep.beat?1-ep.seat:ep.seat;
  const p=players[holder],g=geometry?.[holder];
  if(mode==='hands'){
    const sites=g?.hands?.length?g.hands.map(h=>h.from):[p.bones.leftHand,p.bones.rightHand];
    return {target:center(sites.map(s=>new Vector3(...s))),direction:new Vector3(holder?-.46:.46,.24,1),distance:2.35};
  }
  if(mode==='boots'){
    const target=center([p.bones.leftFoot,p.bones.rightFoot].map(b=>new Vector3(...b)));
    target.y=.33;
    return {target,direction:new Vector3(holder?.5:-.5,.095,1),distance:2.3};
  }
  return {target:new Vector3(...p.bones.head),
    direction:new Vector3(Math.sin(p.angle),.08,Math.cos(p.angle)),distance:.85};
}
