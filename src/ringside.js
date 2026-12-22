import {studio} from "./ultra.js";
import * as T from "three";
import { clearDebris } from "./canvas-marks.js";
import {tableFragment} from "./table-fragments.js";
import {checkedShinTarget} from "./checked-shin-target.js";
import { contactZone } from "./impact.js";
import { playStands,showVisitor } from "./stands.js";
import { ContactLight } from "./contact-light.js";
import { crowdHeat } from "./crowd.js";
import { drawFrontRow } from "./front-row.js";
import { cinematicSpray, compactSprayStride, sprayAccent, standingContactCue, standingMarkedScale } from "./impact-spray.js";

const fragmentSteel=new T.Color(0x87909a),fragmentWood=[0x99673b,0xc09158,0x76502c].map(c=>new T.Color(c));
const palettes = {
  dome: [0x151b2b, 0xffc699, 0x719adc],
  turkey_dome: [0x241a16, 0xffbc75, 0x8abac0],
  yard: [0x172325, 0xffcea3, 0x89bdaf],
  backstage: [0x132124, 0xc5e7dd, 0xffb47e],
  underground: [0x1b172b, 0xf3b19e, 0xb69cff],
};
export function lightVenue(arena, id, venue) {
  const [night, warm, cool] = palettes[id];
  arena.scene.background = new T.Color(night);
  arena.scene.fog = new T.Fog(night, 6, 22);
  arena.key.color.set(warm);
  arena.rim.color.set(cool);
  if (id === "yard") {
    const sky = arena.texture("/kit/night.webp");
    // The two ends of the cloud photograph differ. Mirror the wrap at
    // the side camera seam so a lift never reveals a vertical cut.
    sky.wrapS = T.MirroredRepeatWrapping;
    sky.repeat.x = 2;
    sky.needsUpdate = true;
    const skyPanel = arena.mesh(
      new T.SphereGeometry(39, 32, 16),
      new T.MeshBasicMaterial({
        map: sky,
        side: T.BackSide,
        fog: false,
        color: 0xb7c6dc,
        toneMapped: false,
        depthWrite: false,
      }),
    );
    skyPanel.receiveShadow = false;
    skyPanel.renderOrder = -2;
  }
  const rear = -venue.z - 5.8;
  for (const side of [-1, 1]) {
    const beam = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.FrontSide,
      uniforms: { tint: { value: new T.Color(side === 1 ? cool : warm) } },
      vertexShader:
        "varying vec2 coord; void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 coord; uniform vec3 tint; void main(){float b=sin(3.14159*coord.y);gl_FragColor=vec4(tint,b*b*(.016+.030*coord.y));}",
    });
    const a = new T.Vector3(side * 4.15, 4.35, rear),
      b = new T.Vector3(side * 1.4, -0.25, -venue.z + 1);
    const axis = a.clone().sub(b);
    const cone = arena.mesh(
      new T.CylinderGeometry(0.065, 1.26, axis.length(), 28, 1, true),
      beam,
    );
    cone.position.copy(a).add(b).multiplyScalar(0.5);
    cone.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      axis.normalize(),
    );
    cone.receiveShadow = false;
  }
}
const point = new T.Vector3(), contactPoint = new T.Vector3(), dummy = new T.Object3D();
const sweatColor = new T.Color(0xd5edf7), bloodColor = new T.Color(0x80091a),fineRed=new T.Color(0xa51322),darkRed=new T.Color(0x5e0710);
const glintRed = new T.Color(0xae202d);
const blockColor = new T.Color(0x97d7df), dustColor = new T.Color(0xc6b5a6);
// Legacy packets have a single cut flag. Their two overlapping sprays
// must fit the old 192-drop budget. Measured bleeding scales up to 192
// per impact, with at most four active contacts in the same draw.
const burstLimit=4,dropLimit=192,burstTicks=53;
function sprayCount(hit,volume,mat,guard,burst,strength) {
  if(!volume)return mat?72:guard?10:Math.round((burst?31:18)*strength);
  if(!Number.isFinite(hit.bleed))return Math.min(96,Math.round(32+42*volume));
  return Math.min(dropLimit,Math.round(26+88*volume));
}
// Preserve the same atomization and cast-off in a saved replay. Keep the
// independent directions, velocities and sizes out of the gameplay RNG.
const fraction=x=>x-Math.floor(x);
const randomDrop=(seed)=>fraction(Math.sin(seed*127.1+311.7)*43758.5453);
const impactTypes=new Set(["kick","punch","signature","throw","dive-hit","corner-hit","gear-hit","scenery-hit"]);
const impactSource=(hit,version)=> (!cinematicSpray(version) || hit.outcome!=="miss") &&
  (hit.outcome==="block" || impactTypes.has(hit.type));
const crowdCues=new Set([
  ...impactTypes,"clash","grip-contest","gear-stop","surface","fan-in","fan-out","fan-ko","fan-aid",
  "lift","release","slip","combo","rope","reversal","break","count","cover","charge","buckles",
  "pad-crash","team-finish","near-fall","rope-save",
]);
// Every frame writes the visible prefix. A small contact should not upload
// the capacity of four simultaneous full sprays.
function updateDrops(attribute,count){
  if(!attribute.version)attribute.setUsage(T.DynamicDrawUsage);
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0,count*attribute.itemSize);
  attribute.needsUpdate=true;
}
export class ImpactFX {
  constructor(scene) {
    const material = new T.MeshStandardMaterial({color:0xffffff,roughness:.51,metalness:0});
    this.drops = new T.InstancedMesh(new T.IcosahedronGeometry(1,1),material,burstLimit*dropLimit);
    this.drops.count=0;
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    this.light = new ContactLight(scene);
    this.origin = new T.Vector3();
    this.bursts=[];
    this.impacts=new WeakMap();
    scene.add(this.drops);
  }
  bind(actors) {
    if(this.actors===actors)return;
    this.actors=actors;
    this.light.sprite.visible=this.drops.visible=false;
    this.drops.count=0;
    this.tick=undefined;
    this.bursts.length=0;
    this.impacts=new WeakMap();
  }
  // A link may start midway through a burst. Pose only unseen, still-active
  // contacts at their recorded tick, then let the caller pose the requested
  // frame. No sound, match steps or extra GPU draws during reconstruction.
  primeReplay(m,actors,frames,poseAt) {
    this.bind(actors);
    let remaining=burstLimit,pending;
    for(let j=m.events.length-1;j>=0 && remaining;j--){
      const hit=m.events[j];
      if(m.tick-hit.t>=burstTicks)break;
      if(hit.t>m.tick || !impactSource(hit,m.version))continue;
      const victim=actors[hit.defender??hit.target];
      if(!victim)continue;
      remaining--;
      if(this.impacts.has(hit) || !frames.some(f=>f.tick===hit.t))continue;
      if(hit.t===m.tick && this.tick===hit.t-1)continue;
      (pending??=[]).push(hit);
    }
    // A backwards step can reuse the spray but still needs the poses
    // before the requested tick to recover the attacking arm's follow-through.
    if(!pending && this.tick!=null && m.tick>=this.tick && m.tick-this.tick<=6)return;
    // A reaction starts from the preceding pose. Warm the longest blend
    // (17 ticks) before contact, then walk forward, never backwards from
    // a later hit. This work is paid once for each missed origin.
    const first=(pending?.at(-1).t??m.tick)-18;
    for(const frame of frames){
      if(frame.tick<first)continue;
      if(frame.tick>=m.tick)break;
      poseAt(frame);
      if(pending)for(const hit of pending)if(hit.t===frame.tick)
        this.capture(frame,actors,hit,actors[hit.defender??hit.target]);
    }
  }
  capture(m,actors,hit,victim){
    const guard=hit.outcome==="block";
    const mat=hit.type==="throw" || hit.type==="dive-hit" ||
      (hit.type==="signature" && hit.rear!=null);
    const source=actors[hit.attacker??hit.slot];
    const axis=hit.landingAxis??hit.axis??m.players[hit.attacker??hit.slot]?.angle??0;
    // Alternating inside strikes and airborne contacts can use a different
    // limb than the last standing pose. Prefer the recorded contacting side.
    const block=guard&&m.version>=39?m.players[hit.defender??hit.target]?.guardContact:null;
    const side = hit.side ?? (block?.t===hit.t?block?.side:null) ?? source?.strikeSide ?? 1;
    const limb = source?.contacts?.[side>0?1:0];
    const shield = (side>0 ? "left" : "right") +
      (contactZone(hit.move)==="leg" ? "Shin" : "Hand");
    const bone = mat ? "pelvis" : guard ? shield :
      hit.zone==="leg"?(hit.legSide>0?"rightShin":"leftShin"):hit.zone==="body"?"chest":"head";
    // The shin joint sits at the knee. Use the same braced segment as
    // the kick solver so the flash and spray meet the raised boot.
    const check=guard&&!mat&&m.version>=39&&contactZone(hit.move)==="leg";
    if(!check||!checkedShinTarget(point,contactPoint,victim.contacts?.[side>0?0:1]?.leg,
      {rules:m.version,kick:true,guarded:true,zone:"leg"})){
      (victim.bones[bone]??victim.root).getWorldPosition(point);
    }
    if (mat) point.y = victim.root.position.y+.055;
    else {
      // Start the spray at the surface between the two posed rigs.
      const tip = hit.move==="comet_high_elbow"?limb?.arm?.lower:/knee|wizard/.test(hit.move) ? limb?.leg?.lower :
        hit.move==="spear" ? limb?.arm?.upper :
        hit.move?.endsWith("headbutt")?source?.bones.head:
        (source?.kickingSide ? limb?.leg : limb?.arm)?.tip;
      if (hit.move==='tie_knee' && tip) tip.getWorldPosition(point);
      else if (tip && tip.getWorldPosition(contactPoint).distanceTo(point)<.42)
        point.lerp(contactPoint,.62);
      else {
        point.x-=Math.sin(axis)*.11;
        point.z-=Math.cos(axis)*.11;
      }
    }
    const floor=m.players[hit.defender??hit.target].outside?-.67:0;
    let spot=null,best=Infinity;
    if(hit.mark)for(const s of m.spots??[]){
      if(s.t!==hit.t)continue;
      const gap=(s.x-point.x)**2+(s.z-point.z)**2;
      if(gap<best){best=gap;spot=s;}
    }
    const sampled={t:hit.t,hit,guard,mat,axis,origin:point.clone(),floor,spot,
      key:((m.options?.seed??0)>>>0)%65521+hit.t*3.1+(hit.n??0)*13.71};
    this.impacts.set(hit,sampled);
    return sampled;
  }
  draw(m,actors,enabled,blood,compact=false) {
    this.light.sprite.visible=this.drops.visible=false;
    this.bind(actors);
    if(!enabled || this.tick>m.tick)this.bursts.length=0;
    this.tick=m.tick;
    if(!enabled){this.drops.count=0;return;}
    const firstBell=m.version>=31,rough=m.version>=32;
    // Active contacts stay sorted newest first.
    while(this.bursts.length && m.tick-this.bursts.at(-1).t>=burstTicks)this.bursts.pop();
    for(let j=m.events.length-1;j>=0;j--) {
      const hit=m.events[j];
      if(m.tick-hit.t>=burstTicks)break;
      if(hit.t>m.tick || !impactSource(hit,m.version))continue;
      const victim=actors[hit.defender??hit.target];
      if(!victim || this.bursts.some(b=>b.hit.n===hit.n && b.t===hit.t))continue;
      // Backward frame stepping must not respawn an old spray at the
      // moving receiver's new position. Reuse the sampled contact point.
      const recorded=this.impacts.get(hit);
      if(recorded){this.bursts.push(recorded);continue;}
      if(m.tick-hit.t>6)continue;
      this.bursts.push(this.capture(m,actors,hit,victim));
    }
    this.bursts.sort((a,b)=>b.t-a.t||b.hit.n-a.hit.n);
    this.bursts.length=Math.min(this.bursts.length,burstLimit);
    let n=0;
    for(const b of this.bursts) {
      const {hit,guard,mat,axis,origin,floor,spot}=b;
      const age=(m.tick-b.t)/60;
      const standing=standingContactCue(m.version,hit,mat);
      if(b===this.bursts[0]) {
        this.origin.copy(origin);
        this.light.draw(origin,hit,age,!mat,standing,cinematicSpray(m.version));
      }
      const marked=blood && studio.bleed>0 && (!firstBell || !guard) && hit.mark;
      const t=age+.007;
      if(t>=(guard?.18:marked?.85:mat?.39:.34))continue;
      const heavy=hit.flurry || hit.wire || !!hit.flight || hit.move?.endsWith("headbutt") || hit.mountFinish || hit.riposte;
      const turn=hit.flight==="turn" || /heel_drop|wheel_kick|roundhouse|spinning|hook|slap|crescent|switch_high/.test(hit.move);
      const burst=heavy || turn;
      const strength=Math.min(1.42,.64+.61*(hit.impulse??1));
      // Increase readability of existing confirmed bleeding at normal camera
      // distance. The v39 readability gain rides on droplet size (see
      // sizeScale below), never on volume: volume sets the droplet count,
      // and the spray contract is readability without adding particles, so
      // the count stays identical across versions for the same marked hit.
      const volume=marked ? studio.bleed*(.54+.46*(hit.bleed??.66)) : 0;
      const sizeScale=marked && m.version>=39?1.22:1;
      const count=firstBell?sprayCount(hit,volume,mat,guard,burst,strength):mat?39:guard?10:marked?48:Math.round(18*strength);
      const shear=(hit.side??1)*(hit.zone==="head"?.74:hit.zone==="leg"?.37:.16);
      const stride=compactSprayStride(m.version,compact,count);
      for(let i=0;i<count;i+=stride) {
        const red=marked && (firstBell?(mat?i%3!==1:i%8!==0):i%4!==0);
        const seed=firstBell?b.key+i*13.71:i*13.71+(hit.n??0);
        const radius=randomDrop(seed);
        const mist=firstBell && !mat && !guard && (red?radius<.37:i%4===0);
        const angleNoise=2*randomDrop(seed+1)-1;
        const speed=randomDrop(seed+2);
        const rise=randomDrop(seed+3);
        // A short tangential fan separates from the heavier falling drops.
        const a=axis+(mat?i*2.4:!firstBell?Math.sin(seed)*1.32:turn?shear*1.52+angleNoise*.47:
          hit.move?.endsWith("headbutt")?angleNoise*.74:shear+angleNoise*(mist?.53:1.17)*(!red && standing ? standing.spread : 1));
        const v=(.68+(firstBell?speed*1.99:((i*7)%19)*.11))*strength*(rough && mat?1.35:1);
        const life=guard?.18:red?(mist?.18+.21*speed:.85):mat?.39:.34;
        if(t>=life)continue;
        let vx=Math.sin(a)*v,vz=Math.cos(a)*v;
        let vy=firstBell?(mat?1.09+.91*angleNoise:.41+rise*1.71):mat?.89+.76*Math.sin(seed):.41+((i*11)%17)*.106;
        if(!red && standing) {
          vx*=standing.pace;vz*=standing.pace;vy*=standing.lift;
        }
        if(mat && hit.branch==="sling") {
          vx+=Math.sin(axis)*1.45;vz+=Math.cos(axis)*1.45;
          vy*=.77;
        } else if(mat && hit.branch==="drive") {
          vy*=i%3===0?1.39:.72;
          vx*=1.16;vz*=1.16;
        }
        if(mist) {
          const fan=turn?1.69:heavy?1.38:1.25;
          vx*=fan;vz*=fan;vy*=heavy?1.41:1.12;
        }
        if(red && spot && !mist) {
          // Solve the arc to the stored print, including the lower apron
          // and the much shorter path from a mounted strike.
          const land=((spot.delay??29)+(firstBell?speed*8:i%9))/60;
          if(firstBell) {
            const length=(hit.mat?.28:.68)*rise*rise;
            const bias=spot.angle+angleNoise*.81;
            vx=(spot.x-origin.x+length*Math.sin(bias)+.063*angleNoise)/land;
            vz=(spot.z-origin.z+length*Math.cos(bias)+.063*(radius-.68)*3)/land;
          } else {
            vx=(spot.x-origin.x+.27*Math.sin(seed))/land;
            vz=(spot.z-origin.z+.27*Math.cos(seed))/land;
          }
          vy=(floor-origin.y+4.905*land*land)/land;
        }
        // The smallest droplets shed forward speed quickly. Integrate
        // linear drag analytically for repeatable pause and slow motion.
        const drag=mist?3.2+3*radius:0;
        const travel=mist?-Math.expm1(-drag*t)/drag:t;
        const drop=mist?9.81*(t-travel)/drag:4.905*t*t;
        dummy.position.set(origin.x+travel*vx,origin.y+travel*vy-drop,origin.z+travel*vz);
        if(dummy.position.y<floor+.005)continue;
        // Fine cast-off dominates. Vary radius and breakup independently of
        // volume so a heavy hit never produces a cluster of bright beads.
        const size=!firstBell?(red?1.14:1)*(.006+(i%5)*.0023)*(1-(t/life)**2):red ? (.00135+.00395*radius**3)*(mist?.81:1)*(.84+.16*volume)*
          (1-(t/life)**4) : (mat?.004:mist?.0016:.0024)*(1+radius)*(1-(t/life)**2);
        const accent=sprayAccent(m.version,red,mist,guard,i,age);
        // Help the first few visible droplets survive the compact stride.
        const readability=m.version>=39&&red&&!guard?
          1.62+.24*Math.max(0,1-age/.24)*strength:1;
        const visibleSize=(size*(1+1.55*accent)+.0026*accent)*standingMarkedScale(standing,red,hit.impulse,accent)*readability*sizeScale;
        const vertical=vy*(1-drag*travel)-9.81*travel;
        const horizontal=Math.hypot(vx,vz)*(1-drag*travel);
        dummy.rotation.set(-Math.atan2(vertical,horizontal),Math.atan2(vx,vz),0,"YXZ");
        const stretch=Math.min(3.5,.49*Math.hypot(horizontal,vertical));
        dummy.scale.set(visibleSize,visibleSize*.82,visibleSize*(1+stretch+.64*accent));
        this.drops.setColorAt(n,red?(accent>.25?glintRed:mist?fineRed:i%3?bloodColor:darkRed):mat?dustColor:guard?blockColor:sweatColor);
        dummy.updateMatrix();this.drops.setMatrixAt(n++,dummy.matrix);
      }
    }
    this.drops.count=n;
    this.drops.visible=n>0;
    if(n){
      updateDrops(this.drops.instanceMatrix,n);
      updateDrops(this.drops.instanceColor,n);
    }
  }
}
export function crowdReaction(decoration, m, reduced, actors=[],compact=false) {
  if (!decoration?.fans) return;
  const debris = decoration.debris;
  if (debris) {
    debris.visible = !!m.table.broken;
    if(m.version>=39)debris.material.color.setHex(0xffffff);
    const age = Math.min(1.2, Math.max(0, (m.tick - (m.table.brokeAt ?? m.tick - 72)) / 60));
    decoration.fold?.(debris.visible && m.version>=12,reduced&&m.version>=39?1.2:age);
    if (debris.visible) {
      const t = age,
        ground = decoration.table.position.y;
      for (let i = 0; i < debris.count; i++) {
        if(m.version>=39){
          const piece=tableFragment({...m.table,brokeAt:m.table.brokeAt??m.tick-72},i,m.tick,ground,reduced);
          if(!piece){dummy.scale.setScalar(0);dummy.updateMatrix();debris.setMatrixAt(i,dummy.matrix);continue;}
          dummy.position.set(piece.x,piece.y,piece.z);
          clearDebris(dummy.position,actors,m.players,.64);
          dummy.rotation.set(piece.rx,piece.ry,piece.rz,"YXZ");
          dummy.scale.set(piece.sx,piece.sy,piece.sz);
          debris.setColorAt(i,piece.metal?fragmentSteel:fragmentWood[i%3]);
          dummy.updateMatrix();debris.setMatrixAt(i,dummy.matrix);
          continue;
        }
        const angle = i * 2.399,
          v = m.version>=12 ? .48 + (i%5)*.245 : 0.38 + (i % 5) * 0.16;
        dummy.position.set(
          m.table.x + Math.cos(angle) * t * v,
          ground +
            Math.max(0.05, 0.62 + (1.25 + 0.2 * (i % 3)) * t - 4 * t * t),
          m.table.z + Math.sin(angle) * t * v,
        );
        clearDebris(dummy.position,actors,m.players,.64);
        dummy.rotation.set(
          0.3 * Math.sin(t * 3 + i),
          angle + i * t,
          0.12 * Math.cos(t * 4 + i),
        );
        if(m.version>=12)dummy.scale.set(.085+(i%4)*.056,.022,.024+(i%2)*.035);
        else dummy.scale.set(0.23 + (i % 4) * 0.1, 0.04, 0.085 + (i % 2) * 0.13);
        dummy.updateMatrix();
        debris.setMatrixAt(i, dummy.matrix);
      }
      debris.instanceMatrix.needsUpdate = true;
      if(m.version>=39&&debris.instanceColor)debris.instanceColor.needsUpdate=true;
    }
  }
  const impact = m.events.findLast(e=>e.t<=m.tick && crowdCues.has(e.type));
  const age = impact ? (m.tick - impact.t) / 60 : 20;
  const focus = impact && (m.players[impact.target] ?? m.players[impact.slot]);
  const buzz = crowdHeat(m.events, m.tick) / 100;
  playStands(decoration,m,buzz,reduced);
  // Defer terrace poses until clearSightlines has the final camera.
  decoration.gallery?.draw(m,buzz,reduced,impact,compact,true);
  showVisitor(decoration,m,reduced);
  if(m.version>=39) {
    drawFrontRow(decoration,m,buzz,reduced);
    return;
  }
  decoration.fans.forEach(({ group, base, angle, idle, cheer }, i) => {
    const delayed =
      age -
      (focus ? Math.abs(group.position.x - focus.x) * 0.026 : 0) -
      (i % 3) * 0.035;
    const lift =
      delayed >= 0 && delayed < 2.3
        ? Math.sin(Math.PI * Math.min(1, delayed / 0.19) * 0.5) *
          Math.exp(-Math.max(0, delayed - 0.27) * 2.5)
        : 0;
    const glance =
      focus && age >= 0 && age < 3
        ? Math.max(
            -0.56,
            Math.min(
              0.56,
              Math.atan2(
                focus.x - group.position.x,
                Math.max(1, focus.z - group.position.z),
              ),
            ),
          )
        : 0;
    if (idle && cheer && idle !== cheer) {
      const weight = reduced ? 0 : Math.min(1, lift*(.57+.13*(i%5)) + buzz * (.26+.16*(i%4)));
      idle.setEffectiveWeight(1 - weight);
      cheer.setEffectiveWeight(weight);
    }
    // Apply both clips after their weights are set. A scrub, pause or camera
    // change must see the same audience as continuous playback at this tick.
    if(idle)idle.getMixer().setTime(.41*i+(reduced ? 0 : m.tick/60*(.89+.051*(i%5))));
    const slow = m.tick * (0.014 + (i % 3) * 0.001) + i * 1.73;
    group.rotation.x = reduced
      ? 0
      : (0.017 + buzz * 0.048) * Math.sin(slow) +
        lift * (0.06 + (i % 4) * 0.043);
    group.rotation.y =
      angle +
      (reduced
        ? 0
        : 0.05 * Math.sin(slow * 0.6) +
          glance * Math.min(1, lift + buzz * 0.32));
    group.scale.y = 1 + (reduced ? 0 : lift * (i % 3) * 0.025);
    group.position.y = base;
  });
}
