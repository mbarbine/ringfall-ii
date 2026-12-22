// src/official.js
import {refereeBeat} from "./referee-beats.js";
import {refereeLane} from "./referee-space.js";
import {applyFingerCurl} from "./heritage/handPose.js";
import { Vector3, Quaternion } from "three";
import { loadActor } from "./actors.js";
import { solveChain, aimAt } from "./contact.js";
import { jointReach } from "./joint-constraints.js";
import { smooth } from "./motion.js";
import { clearOfficial } from "./framing.js";
import { venues } from "./league.js";
import { equipment } from "./environment.js";

const was=new Vector3(),mark=new Vector3(),dest=new Vector3(),lead=new Vector3(),pole=new Vector3();
const point=new Vector3(),yaw=new Quaternion(),inverse=new Quaternion();
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

// Use a separate instance of the fitted, close-shaven base. Color the kit
// in bind space so the stripes follow the sleeves as the official counts.
export function fitOfficial(rig) {
  const {body,root}=rig;
  body.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    if(mesh.material.name!=="skin-and-ring-gear") {
      mesh.visible=false;
      return;
    }
    const g=mesh.geometry;
    g.computeBoundingBox();
    const size=g.boundingBox.max.y;
    // The fitted eye geometry has no baked pupils. Keep its iris and eyelid
    // shader when adding stripes so the official can watch the exchange.
    const mat=mesh.material;
    const athleteShader=mat.onBeforeCompile;
    mat.roughness=.73;
    mat.onBeforeCompile=(shader,renderer)=>{
      athleteShader.call(mat,shader,renderer);
      // The skin shader also supplies sportswear below the stripe cuffs.
      // Keep that lining neutral without recoloring the source athlete.
      for(const name of ["frTeam","frTrim"])shader.uniforms[name].value.setRGB(.010,.013,.021);
      shader.uniforms.stature={value:size};
      shader.vertexShader="varying vec3 suit; uniform float stature;\n"+shader.vertexShader.replace(
        "#include <begin_vertex>",`#include <begin_vertex>
         suit=position/stature;`);
      shader.fragmentShader="varying vec3 suit;\n"+shader.fragmentShader.replace(
        "#include <color_fragment>",`#include <color_fragment>
        // Isolate the uniform overlay from names in the athlete material.
        {
        float w=abs(suit.x), h=suit.y;
        vec3 refInk=vec3(.010,.013,.021);
        float torso=1.-smoothstep(.126,.154,w);
        float cuff=mix(.733,.556,torso);
        if(h<cuff && w<.143) {
          float seam=smoothstep(.108,.12,w);
          diffuseColor.rgb=mix(vec3(.026,.033,.047),refInk,seam);
          if(h<.098||h>.532)diffuseColor.rgb=refInk;
          if(h>.535 && h<.551 && w<.021 && suit.z>.02)diffuseColor.rgb=vec3(.21,.24,.26);
        } else if(h>=cuff && h<.88 && (h<.853||w>.054)) {
          float stripe=smoothstep(.21,.26,abs(fract(suit.x*31.+.5)-.5));
          float collar=length(vec2(suit.x,(h-.867)*1.48));
          vec3 fabric=mix(vec3(.80,.81,.79),refInk,stripe);
          if(collar<.062 || (w>.133 && h<.747))fabric=refInk;
          if(h>.768 && h<.794 && suit.x<-.033 && suit.x>-.077 && suit.z>0.){
            fabric=h>.786?vec3(.85,.116,.04):refInk;
          }
          diffuseColor.rgb=fabric*(.95+.05*cos(510.*h));
        } else if(h<.7 && w>.14 && h>.571 && h<.613)diffuseColor.rgb=refInk;
        else diffuseColor.rgb*=vec3(.68,.54,.46);
        }
        `);
    };
    mat.customProgramCacheKey=()=>"ring-official-3";
    // Narrow the uniform and shoe last around each leg, leaving the
    // skeleton, wrists, eye sockets and all of the original weights intact.
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i)/size,z=p.getZ(i);
      const leg=1-smooth((y-.47)/.10),arm=smooth((Math.abs(x)/size-.12)/.05);
      const anchor=Math.sign(x)*leg*.108*size;
      p.setX(i,anchor+(x-anchor)*(1-(.14*(1-arm)+.08*leg)*(1-smooth((y-.77)/.1))));
      p.setZ(i,z*(1-.15*(1-smooth((y-.71)/.135))));
    }
    g.computeVertexNormals();
  });
  root.name="Ringside official";
  return {referee:root,rig,travel:0,crouch:0,presentation:{},lane:{},release:()=>rig.release()};
}

export async function createOfficial() {
  return fitOfficial(await loadActor("vex"));
}

// Read the count directly from the cover clock. The palm meets the
// ground every 60 ticks, including after a seek or a delayed packet.
function ankleGoal(c,weight,step,pace) {
  const running=step*c.side,walk=(1-weight)*pace;
  return dest.set(c.side*(.165+.063*weight),
    c.ankle.y+.085*walk*Math.max(0,running)+.079*weight,
    .265*running*walk-(c.side>0?.29:.39)*weight);
}

function gestureHand(kind,right,out) {
  const side=right?1:-1;
  switch(kind) {
    case "two":return out.set(side*(right?.34:.46),right?1.52:1.06,.25);
    case "rope":return out.set(side*.55,1.28,.34);
    case "release":return out.set(side*.53,1.10,.32);
    case "caution":return out.set(side*(right?.28:.40),right?1.28:.91,right?.49:.18);
    case "stop":return out.set(side*.32,1.42,.41);
    case "decision":return out.set(side*(right?.39:.38),right?1.68:.91,right?.18:.17);
    default:return null;
  }
}

function gestureFingers(rig,b,weight) {
  if(!b?.call || !b.gesture || weight>=1)return;
  const gain=(1-weight)*b.gesture;
  for(const finger of rig.fingers) {
    const name=finger.bone.name,right=finger.side>0;
    const two=b.call==="two" && right;
    const point=b.call==="caution" && right;
    const extended=two?/Index|Middle/.test(name):point?/Index/.test(name):true;
    const amount=extended?.06:.9;
    inverse.setFromAxisAngle(finger.curlAxis,finger.closedAngle*amount);
    inverse.premultiply(finger.rest);
    finger.bone.quaternion.slerp(inverse,gain);
  }
}

export function officialPose(ref,clock,weight,step,pace,beatPose) {
  const {rig}=ref;
  const {bones,pivot,rest,root}=rig;
  for(const [bone,q] of rest)bone.quaternion.copy(q);
  const beat=(clock%60)/60;
  const raise=smooth((beat-.09)/.55)*(1-smooth((beat-.7)/.30));
  const lift=raise*weight;
  const beatGain=beatPose?1-weight:0;
  const pitch=.12+1.05*weight-.12*lift+(beatPose?.lean??0)*beatGain;
  pivot.rotation.set(pitch,0,-.065*lift);
  point.copy(rig.hipBind).applyQuaternion(pivot.quaternion);
  pivot.position.set(-point.x,1.004-.556*weight-point.y,-.035-.076*weight-point.z);
  bones.head.rotateX(-.035-.64*weight);
  bones.chest.rotateY(-lift*.16);
  if(beatGain) {
    const b=beatPose;
    pivot.position.y-=beatGain*(.07*b.check+.081*b.recoil+.029*pace*Math.abs(step)+.011*(1+b.breath));
    pivot.position.x+=beatGain*(b.drift*.047+.038*step*pace);
    bones.head.rotateY(beatGain*(b.scan-.15*b.signal+(b.gaze??0)));
    bones.head.rotateX(beatGain*(.11*b.check+.16*b.recoil-.08*b.warn));
    bones.chest.rotateY(beatGain*(.09*b.drift+.25*b.signal+.16*step*pace));
    applyFingerCurl(rig.fingers,.31-.19*Math.max(b.signal,b.warn),inverse);
    gestureFingers(rig,b,weight);
  }
  root.updateMatrixWorld(true);
  // Fit the stance to the actual leg lengths before solving either leg.
  // Keep the authored counting pose and its palm timing intact.
  if(weight<1){
    let sink=0;
    for(const c of rig.contacts){
      const leg=c.leg;
      root.localToWorld(ankleGoal(c,weight,step,pace));
      leg.upper.getWorldPosition(point);
      const reach=jointReach(leg,leg.first+leg.second)-.003;
      const span=Math.max(0,reach*reach-(point.x-dest.x)**2-(point.z-dest.z)**2);
      sink=Math.max(sink,point.y-dest.y-Math.sqrt(span));
    }
    pivot.position.y-=Math.min(.15,sink)*(1-weight);
    if(sink>0)root.updateMatrixWorld(true);
  }
  root.getWorldQuaternion(yaw);
  for(const c of rig.contacts) {
    const {leg,arm,side}=c;
    const running=step*side;
    const walk=(1-weight)*pace;
    root.localToWorld(ankleGoal(c,weight,step,pace));
    pole.set(side*.24,-.7*weight,1).applyQuaternion(yaw);
    solveChain(leg,dest,pole);
    leg.tip.quaternion.copy(leg.lower.getWorldQuaternion(inverse).invert())
      .multiply(yaw).multiply(c.footRest);
    leg.tip.rotateX(.59*weight);
    const right=side>0;
    dest.set(side*.32,.913+.035*running*walk,.13-.245*running*walk);
    if(beatGain) {
      const {recoil,signal,warn,check,breath,drift}=beatPose;
      const wave=beatPose.call?0:signal,caution=beatPose.call?0:warn;
      dest.x+=side*beatGain*(-.025+.09*recoil+.29*wave+.036*drift*side);
      dest.y+=beatGain*(.108+.032*breath+.26*recoil+.26*caution+
        (right?.69:.19)*wave-.28*check);
      dest.z+=beatGain*(.16+.34*caution+.15*check+.075*drift*side);
      if(gestureHand(beatPose.call,right,lead))dest.lerp(lead,beatGain*beatPose.gesture);
    }
    lead.set(side*(right?.235+.19*raise:.32),.089+(right?.94*raise:0),right?.56-.31*raise:.485);
    dest.lerp(lead,weight);
    root.localToWorld(dest);
    pole.set(side*(.85-.59*beatGain),.1-1.06*beatGain,-.83+.36*beatGain).applyQuaternion(yaw);
    solveChain(arm,dest,pole);
    const finger=bones[right?"rightMiddle1":"leftMiddle1"];
    if(finger) {
      arm.tip.getWorldPosition(dest);
      point.set(0,-1+1.06*weight,weight+.09);
      if(beatGain) {
        const signal=Math.max(beatPose.signal,beatPose.warn);
        point.y+=beatGain*(.48+1.44*signal);
        point.z+=beatGain*(.42+.19*signal);
        if(beatPose.call && beatPose.gesture) {
          if(beatPose.call==="caution" && right)lead.set(0,-.08,1);
          else if(beatPose.call==="release")lead.set(side*.55,-.08,.5);
          else lead.set(0,right || ["rope","stop"].includes(beatPose.call)?1:-.5,.22);
          point.lerp(lead,beatGain*beatPose.gesture);
        }
      }
      point.applyQuaternion(yaw);
      aimAt(arm.tip,finger,dest.add(point));
    }
  }
}

export function followOfficial(ref,m,cx,cz,dt,snap,reduced,pin=m.pin) {
  const r=ref.referee;
  // A seek or new match owns its visibility before any previous count can
  // keep the official on screen. Continuous releases still ease upright.
  if(m.version>=39 && snap && !pin)ref.crouch=0;
  r.visible=!m.showground&&(m.options.mode!=="training" || !!pin || ref.crouch>.04)&&m.options.format!=="brawl";
  if(!r.visible){ref.presentation={visible:false,call:null,tick:m.tick};return;}
  const b=refereeBeat(m,reduced,pin);
  const d=m.players[pin?.defender??m.lock?.defender];
  let tx=d?.x??cx,tz=d?.z??cz;
  // Trail the exchange from the inside of the barricades. Waiting at
  // the back fence could leave the official an entire table away at one.
  const v=venues[m.options.venue];
  mark.set(clamp(cx*.82+1.72,-v.x+.64,v.x-.64),0,
    Math.max(-v.z+.65,cz-2.18));
  if(b) {
    const focus=b.watch;
    if(focus) {
      tx+=.61*(focus.x-tx);tz+=.61*(focus.z-tz);
      mark.x+=(tx-cx)*.52;
      mark.z+=(tz-cz)*.52;
    }
    mark.x+=.66*b.drift-.37*b.check;
    mark.z+=.38*b.check-.51*b.recoil;
  }
  // When the rail blocks the direct path behind a table, take the
  // near flank instead of continually walking into the rail. Once the
  // rail moves or breaks, the normal trailing position opens again.
  if (!pin && !v.ring) {
    const rail=m.objects?.find(o=>o.kind==="rail" && !o.outside && o.brokenAt==null &&
      o.owner==null && !o.flight);
    if (rail) {
      const front=rail.z+equipment.rail.rz+.55;
      const overlap=equipment.rail.rx+.6-Math.abs(mark.x-rail.x);
      if(overlap>0 && mark.z<front && cz>rail.z-.25){
        const flank=smooth((front-mark.z)/1.5)*smooth(overlap/.7);
        mark.z=Math.max(mark.z,front);
        mark.x+=flank*1.16;
      }
    }
  }
  if(pin && d) {
    const x=Math.sin(d.angle),z=Math.cos(d.angle),side=pin.path?.side??1;
    tx-=x*1.43;tz-=z*1.43;
    mark.set(tx-x*1.12+side*z*.59,0,tz-z*1.12-side*x*.59);
  }
  mark.x=clamp(mark.x,-v.x+.55,v.x-.55);
  mark.z=clamp(mark.z,-v.z+.55,v.z-.55);
  clearOfficial(mark,m);
  const lane=refereeLane(m,mark,ref.lane);
  if(lane.yielding && !pin){mark.x=lane.x;mark.z=lane.z;clearOfficial(mark,m);}
  if(m.version>=26 && !snap && !pin) {
    // Look a stride ahead. Route round the closest obstruction on the side
    // with most clearance before the hard collision constraint has to act.
    const dx=mark.x-r.position.x,dz=mark.z-r.position.z;
    const length=Math.hypot(dx,dz);
    if(length>.45) {
      let first=length,turn=0;
      const check=(o,radius)=>{
        const x=o.x-r.position.x,z=o.z-r.position.z;
        const along=(dx*x+dz*z)/length,across=(dz*x-dx*z)/length;
        if(along<0 || along>=Math.min(first,1.62) || Math.abs(across)>=radius)return;
        first=along;
        turn=(across>=0?-1:1)*(radius-Math.abs(across));
      };
      if(!v.ring && !m.table.broken)check(m.table,1.38);
      for(const o of m.objects??[])if(!o.outside && o.owner==null && !o.flight && o.brokenAt==null)
        check(o,.43+Math.max(equipment[o.kind].rx,equipment[o.kind].rz));
      if(m.version>=39)for(const f of m.players)if(!f.outside && !f.eliminated)check(f,.83);
      if(turn){
        mark.x=r.position.x+(dx*first+dz*turn)/length;
        mark.z=r.position.z+(dz*first-dx*turn)/length;
        clearOfficial(mark,m);
      }
    }
  }
  const delta=mark.distanceTo(r.position);
  was.copy(r.position);
  r.position.lerp(mark,snap?1:Math.min(1-Math.exp(-dt*6),dt*5.6/Math.max(.001,delta)));
  // Move smoothly away from a closing wrestler. Hard constraints on
  // travel apply to the fixtures, not a fighter chasing the official.
  clearOfficial(r.position,m,false);
  const ds=snap?0:r.position.distanceTo(was);
  ref.travel+=ds;
  const target=Math.atan2(tx-r.position.x,tz-r.position.z);
  const diff=target-r.rotation.y;
  r.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(snap?1:1-Math.exp(-dt*13));
  const gaze=Math.atan2((b?.watch?.x??tx)-r.position.x,(b?.watch?.z??tz)-r.position.z)-r.rotation.y;
  const headTurn=m.version>=39 && b?.call?clamp(Math.atan2(Math.sin(gaze),Math.cos(gaze)),-.46,.46):0;
  const blink=Math.exp(-(((m.tick+67)%247-120)**2)/6);
  if(b?.call)b.gaze=headTurn;
  const lower=pin?smooth(((pin.entry??36)-6)/29) *
    (1-smooth((r.position.distanceTo(mark)-.08)/.85)):0;
  ref.crouch=snap?lower:ref.crouch+(lower-ref.crouch)*Math.min(1,dt*15);
  // Make the last part of the drop a function of the count clock.
  // A slow renderer still shows the palm touching on the first count.
  const weight=Math.max(ref.crouch,pin ? smooth((pin.age-22)/27) : 0);
  ref.crouch=weight;
  // Count and reduced-idle poses have no head turn. During the rise, only
  // the applied fraction of that turn should be removed from the iris aim.
  const appliedHeadTurn=headTurn*(1-weight);
  for(const surface of ref.rig.surfaces)surface.look.value.set(Math.sin(gaze-appliedHeadTurn)*.86,blink);
  officialPose(ref,pin?.age??0,weight,Math.sin(ref.travel*6.35),reduced?0:Math.min(1,ds/Math.max(.001,dt*2)),b);
  // Read-only renderer evidence: these calls describe the pose, never a new
  // official rule or a command that can change the match.
  Object.assign(ref.presentation,{visible:true,tick:m.tick,call:pin?"count":b?.call??"watch",
    label:pin?"Official count":b?.label??"Watching the exchange",count:pin?Math.floor(pin.age/60):null,
    event:pin?null:b?.event??null,gesture:pin?weight:b?.gesture??0,
    watch:pin?pin.defender:b?.watchKind==="visitor"?null:b?.watch?.slot??null,
    watchKind:pin?"fighter":b?.watchKind??null,yielding:!pin&&lane.yielding,reduced:!!reduced});
}
