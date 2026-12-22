import {sectionMesh} from "./section-mesh.js";
import {sections} from "./ringside-kit.js";
import {chairGrip,chairPalm} from "./object-pose.js";
import {moves} from "./league.js";
import {debrisCount,debrisPose} from "./debris-pose.js";
import {settlePresentation,gripYaw,supportHeight,overheadPresentation,thrustPresentation,binSweepReach} from "./prop-presentation.js";
import * as T from "three";
import { clearDebris, canvasMarks } from "./canvas-marks.js";
import { equipment } from "./environment.js";
import {objectArc, objectProfiles} from "./object-combat.js";
const debris={};
const dummy = new T.Object3D(),
  point = new T.Vector3(),
  grip = new T.Vector3(), leftWrist=new T.Vector3(), rightWrist=new T.Vector3(),railAxis=new T.Vector3(),palmLine=new T.Vector3(),
  railRotation=new T.Quaternion();
function floorPrint(canvas) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  let seed = canvas ? 85 : 997;
  const noise = () =>
    ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296;
  const cloud = g.createRadialGradient(64, 64, 2, 64, 64, 58);
  cloud.addColorStop(0, canvas ? "#6a513b28" : "#4e453c55");
  cloud.addColorStop(1, "#3c302600");
  g.fillStyle = cloud;
  g.fillRect(0, 0, 128, 128);
  g.lineCap = "round";
  for (let i = 0; i < (canvas ? 95 : 15); i++) {
    const a = noise() * Math.PI * 2,
      r = noise() * 38,
      x = 64 + Math.cos(a) * r,
      y = 64 + Math.sin(a) * r;
    g.beginPath();
    g.moveTo(x, y);
    if (canvas) g.lineTo(x + 5 + noise() * 16, y + (noise() - 0.5) * 6);
    else {
      g.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 12);
      g.lineTo(
        x + Math.cos(a) * 21 + (noise() - 0.5) * 8,
        y + Math.sin(a) * 24,
      );
    }
    g.strokeStyle = canvas ? (i % 3 ? "#46372862" : "#cfb9a063") : "#362e285f";
    g.lineWidth = 0.6 + noise() * 1.5;
    g.stroke();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
export async function stageEquipment(get, fit, group, ring, fixtures) {
  const steel = [];
  const pairs = await Promise.all(
    Object.entries(equipment)
      .filter(([, s]) => s.asset)
      .map(async ([kind, s]) => {
        const gltf = await get("/kit/" + s.asset + ".glb"),
          model = fit(
            gltf.scene.clone(),
            s.width ?? s.height,
            s.width ? "x" : "y",
          );
        // Keep a broad brushed reflection when the lid faces the lights.
        if (kind==="bin") model.traverse(mesh=>{
          if (!mesh.isMesh || mesh.material.name!=="brushed-steel") return;
          const material=mesh.material=mesh.material.clone();
          material.roughness=.72;
          steel.push(material);
        });
        // The fitted group is centred horizontally with its origin at the sole.
        model.userData.supportBounds=new T.Box3().setFromObject(model,true);
        model.visible = false;
        group.add(model);
        return [kind, model];
      }),
  );
  const scars = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: floorPrint(ring),
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
    12,
  );
  const fragments = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ roughness: 0.78 }),
    72,
  );
  scars.frustumCulled = fragments.frustumCulled = false;
  scars.count = fragments.count = 0;
  group.add(scars, fragments);
  const stains=canvasMarks(group);
  for (const model of Object.values(fixtures)) {
    model.updateMatrixWorld(true);
    const local=new T.Box3(),part=new T.Box3(),inverse=model.matrixWorld.clone().invert(),transform=new T.Matrix4();
    model.traverse(node=>{
      if(!node.isMesh||!node.geometry)return;
      node.geometry.computeBoundingBox();
      if(!node.geometry.boundingBox)return;
      part.copy(node.geometry.boundingBox).applyMatrix4(transform.multiplyMatrices(inverse,node.matrixWorld));local.union(part);
    });
    if(!local.isEmpty())model.userData.supportBounds=local;
    model.userData.home = model.position.clone();
    model.userData.baseAngle = model.rotation.y;
  }
  return {
    group,models: { ...Object.fromEntries(pairs), ...fixtures },
    scars,
    stains,
    fragments,
    dispose() {
      stains.release();
      for(const kind of Object.keys(sections)){
        const model=this.models[kind];
        if(!model)continue;
        model.removeFromParent();
        model.geometry.dispose();
        model.material.dispose();
      }
      for (const material of steel) material.dispose();
      scars.material.map.dispose();
      for (const m of [scars, fragments]) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
const wood = new T.Color(0x936439),
  seatPad = new T.Color(0x26272c),
  metal = new T.Color(0x787e83);
export function drawEquipment(set, m, actors, reduced=false) {
  if (!set) return;
  const { models, scars, fragments } = set;
  let k = 0;
  for (const [kind, model] of Object.entries(models)) {
    model.visible = !m.objects && !!equipment[kind].fixture;
    if (model.visible) {
      model.position.copy(model.userData.home);
      model.rotation.set(0, model.userData.baseAngle, 0);
      model.scale.setScalar(1);
    }
  }
  for (const obj of m.objects ?? []) {
    if(!models[obj.kind] && Object.hasOwn(sections,obj.kind) && set.group)
      set.group.add(models[obj.kind]=sectionMesh(sections[obj.kind]));
    const model = models[obj.kind];
    if (!model) continue;
    const ground = obj.outside ? -0.67 : 0;
    const broken=obj.brokenAt!=null&&(m.version<39||m.tick>=obj.brokenAt);
    model.visible = true;
    model.scale.set(1, 1, 1);
    model.rotation.set(0, model.userData.baseAngle ?? 0, 0,"XYZ");
    model.position.set(obj.x, ground, obj.z);
    if(obj.seat){
      const u=reduced?1:Math.min(1,Math.max(0,(m.tick-obj.seat.t)/12));
      model.rotation.set(.24*(1-u),obj.restAngle,0,"YXZ");
      model.position.y+=.39*(1-u)**2;
      model.position.x-=.27*Math.sin(obj.restAngle)*(1-u);
      model.position.z-=.27*Math.cos(obj.restAngle)*(1-u);
      continue;
    }
    if(m.version>=31 && obj.owner==null && !obj.flight && obj.brokenAt==null && obj.restTilt!=null) {
      if(m.version>=39 && model.userData.supportBounds){
        const pose=settlePresentation(obj,m.tick,ground,reduced);
        model.rotation.set(pose.rx,pose.ry,pose.rz,"YXZ");
        model.position.y+=supportHeight(model.userData.supportBounds,pose.rx,pose.ry,pose.rz)+pose.lift;
      } else {
      model.rotation.order="YXZ";
      model.rotation.y=obj.restAngle??0;
      model.rotation.x=obj.restTilt;
      model.position.y+=obj.restTilt>.5?.21:0;
      if(obj.settle) {
        const s=obj.settle,age=Math.max(0,(m.tick-s.t)/60);
        const bounce=Math.max(0,s.vy*age-4.9*age*age);
        const remaining=Math.max(0,1-age/.65);
        model.position.y+=Math.max(0,(s.y-ground)*remaining*remaining)+bounce;
        model.rotation.y+=s.spin*Math.min(.65,age);
        model.rotation.z=.13*Math.sin(18*age)*remaining;
      }
      }
    }
    if(obj.struck!=null && !broken) {
      const t=(m.tick-obj.struck)/60;
      const bend=t>=0 && !reduced?.24*Math.sin(21*t)*Math.exp(-t*6.8):0;
      model.rotation.x+=bend*Math.cos(obj.bend);
      model.rotation.z-=bend*Math.sin(obj.bend);
    }
    if (broken) {
      const u = reduced&&m.version>=39?1:Math.min(1,Math.max(0,(m.tick-obj.brokenAt)/27)),
        pallet = obj.kind === "pallet";
      if(obj.shattered){
        // Reuse the shared debris pool. Seat, back, crossbars, four legs.
        model.visible=false;
        const progress=1-(1-u)**2;
        for(let i=0;i<8 && k<fragments.instanceMatrix.count;i++){
          const dir=obj.restAngle+i*2.399,side=i%2?1:-1;
          const radius=.13+progress*(.56+.14*(i%4));
          const height=i===0?.46:i===1?.76:i<4?.41:.24;
          const pitch=(i===1||i>=4?Math.PI/2:0)*(1-progress)+side*.76*Math.sin(Math.PI*u);
          const length=i===0?.4:i===1?.24:i>=4?.54:.04;
          dummy.position.set(obj.x+Math.sin(dir)*radius,
            ground+.035+height*(1-u)+.32*Math.sin(Math.PI*u)+.5*length*Math.abs(Math.sin(pitch)),
            obj.z+Math.cos(dir)*radius);
          dummy.rotation.set(pitch,dir+side*progress*1.4,0,"YXZ");
          dummy.scale.set(i<4?.43:.032,i<2?.052:.034,length);
          if(u>.48)clearDebris(dummy.position,actors,m.players,.24);
          dummy.updateMatrix();
          fragments.setMatrixAt(k,dummy.matrix);
          fragments.setColorAt(k++,i<2?seatPad:metal);
        }
        continue;
      }
      model.visible = !pallet;
      if (obj.kind==="bin") {
        // A crushed can slides out of the landing area. Reconstruct its
        // skid from the break tick without changing the room's prop state.
        const skid=1-(1-u)**3;
        const heading=obj.bend??Math.atan2(obj.x,obj.z);
        model.position.x+=Math.sin(heading)*1.19*skid;
        model.position.z+=Math.cos(heading)*1.19*skid;
        model.position.y+=.17*Math.sin(Math.PI*u)+.014*u;
        model.scale.set(1+.09*u,1-.88*skid,1-.17*u);
        model.rotation.set(.27*Math.sin(Math.PI*u),1.75*skid,.04*u);
        if(m.version>=22)clearDebris(model.position,actors,m.players,.75);
      } else if(!pallet && m.version>=22) {
        const yaw=obj.bend??Math.atan2(obj.x,obj.z);
        const buckle=1-(1-u)**3;
        const hop=Math.sin(Math.PI*u);
        const settle=.15*Math.sin(4*Math.PI*u)*(1-u);
        const chair=obj.kind==="chair",rail=obj.kind==="rail";
        const light=obj.kind.startsWith("lamp");
        const travel=chair?1.09:rail?.46:light?.23:.33;
        model.position.x+=Math.sin(yaw)*travel*buckle;
        model.position.z+=Math.cos(yaw)*travel*buckle;
        model.position.y+=(chair?.26:.13)*hop+(rail?.165:.105)*buckle;
        model.rotation.order="YXZ";
        model.rotation.y+=chair?1.48*buckle:rail?.08*hop:yaw*buckle;
        model.rotation.x=(chair?1.28:rail?1.48:light?1.51:1.19)*buckle+settle;
        model.scale.set(1+.11*hop,1-(light?.11:rail?.41:.49)*buckle,1-.29*buckle);
        clearDebris(model.position,actors,m.players,rail?.46:.38);
      } else if (!pallet) {
        model.scale.y = 1 - 0.68 * u;
        model.rotation.z =
          (obj.kind === "rail"
            ? 0.96
            : obj.kind.startsWith("lamp")
              ? 1.39
              : equipment[obj.kind].fixture
                ? 0.88
                : 0.48) * u;
        model.position.y += 0.09 * u;
      }
      if(m.version>=39&&model.visible&&model.userData.supportBounds){
        const bounds=model.userData.supportBounds;
        // Project the fitted local box through the actual rotation and scale.
        // Never raise a prop more than its support deficit; the recorded hop wins.
        const transformed=bounds.clone().applyMatrix4(new T.Matrix4().compose(new T.Vector3(),model.quaternion,model.scale));
        model.position.y=Math.max(model.position.y,ground-transformed.min.y);
      }
      if(m.version>=39) {
        for(let i=0;i<debrisCount(obj.kind) && k<fragments.instanceMatrix.count;i++) {
          if(!debrisPose(debris,obj,i,m.tick,ground,reduced))continue;
          dummy.position.set(debris.x,debris.y,debris.z);
          clearDebris(dummy.position,actors,m.players,pallet?.59:.42);
          dummy.rotation.set(debris.rx,debris.ry,debris.rz);
          dummy.scale.set(debris.sx,debris.sy,debris.sz);
          dummy.updateMatrix();
          fragments.setMatrixAt(k,dummy.matrix);
          fragments.setColorAt(k++,debris.wood?wood:metal);
        }
      } else for (let i = 0; i < (pallet ? 6 : 3); i++) {
        const a = i * 2.399 + obj.x,
          d = (0.26 + (i % 4) * 0.18) * u;
        dummy.position.set(
          obj.x + Math.cos(a) * d,
          ground + 0.035 + 0.34 * Math.sin(Math.PI * u),
          obj.z + Math.sin(a) * d,
        );
        clearDebris(dummy.position,actors,m.players,pallet?.59:.42);
        dummy.rotation.set(u * 0.14, a * u, 0.16 * u);
        dummy.scale.set(pallet ? 0.44 : 0.14, 0.041, pallet ? 0.095 : 0.056);
        dummy.updateMatrix();
        fragments.setMatrixAt(k, dummy.matrix);
        fragments.setColorAt(k++, pallet ? wood : metal);
      }
    } else if (obj.owner != null) {
      const actor = actors[obj.owner],
        p = m.players[obj.owner],
        hand = actor?.bones.rightHand;
      if (!hand) continue;
      hand.getWorldPosition(point);
      const paired=m.version>=31 && (p.objectMove?.style!=="pickup" || m.version>=39) && actor.bones.leftHand;
      if(paired) {
        rightWrist.copy(point);
        actor.bones.leftHand.getWorldPosition(leftWrist);
        point.lerp(leftWrist,.5);
      }
      const u =
        p.mode === "attack" && p.action === "prop" ? p.age / p.duration : 0;
      model.rotation.set(
        0.4 + 1.43 * Math.sin(u * Math.PI * 2),
        p.angle + 0.38,
        -0.45,
        "YXZ",
      );
      const thrust=thrustPresentation(p,moves[p.action],m.version);
      if(m.version>=31) {
        const style=p.objectMove?.style,side=p.objectMove?.side??1;
        const wind=Math.min(1,p.age/19.2),follow=Math.max(0,Math.min(1,(p.age-19.2)/25.2));
        const wave=Math.sin(Math.PI*wind)*(1-follow);
        const overhead=overheadPresentation(p,moves[p.action],m.version);
        model.rotation.set(thrust?.pitch??(overhead && obj.kind==="chair" ? .15+(.82*overhead.load-.90*overhead.strike)*overhead.active : overhead?.pitch)??(style==="bin_overhead"?-.5+1.5*wave:.15+.35*wave),
          p.angle+(style==="chair_sweep"?side*(.7-1.4*wind)*(1-follow):.08),
          style==="chair_sweep"?side*.22:0,"YXZ");
      }
      if(m.version>=39 && paired) {
        // Rotate around the lateral handle axis. Both hands remain on that line.
        // The existing action-specific pitch still gives the prop its swing.
        model.rotation.y=gripYaw(leftWrist,rightWrist,p.angle);
        model.rotation.z=0;
        if(obj.kind==="bin")model.rotation.x-=.32*binSweepReach(p,moves[p.action],m.version);
      }
      const section=sections[obj.kind];
      if(m.version>=39 && (obj.kind==="chair" || section) && paired &&
         chairPalm(actor,-1,leftWrist) && chairPalm(actor,1,rightWrist)){
        // Dock the actual top rail in the final palm poses. Align in 3D
        // so a tilted pair stays attached through turns and follow-through.
        // The seat projects beyond the rail. Tip the feet back around both
        // palms when the fitted torso leans into the drive. Never add reach.
        if(!section && p.mode==="ready" && m.options?.equipmentPolicy){
          // Roll the projecting seat back around the rail in close quarters.
          const axisX=Math.sin(p.angle),axisZ=Math.cos(p.angle);
          for(const rival of m.players){
            if(rival===p||rival.outside!==p.outside||rival.eliminated)continue;
            const x=rival.x-p.x,z=rival.z-p.z,d=x*axisX+z*axisZ;
            if(d>0 && Math.abs(x*axisZ-z*axisX)<.55)
              model.rotation.x=Math.max(model.rotation.x,Math.min(.51,.15+1.35*(1.27-d)));
          }
        }
        const chest=!section && thrust && actors[p.target]?.bones?.chest;
        if(chest && thrust.reach>0){
          chest.getWorldPosition(grip);
          point.copy(leftWrist).lerp(rightWrist,.5);
          const clearance=(grip.x-point.x)*Math.sin(p.angle)+(grip.z-point.z)*Math.cos(p.angle);
          const safePitch=Math.min(.52,Math.atan2(.455-clearance,.50));
          model.rotation.x+=Math.max(0,safePitch-model.rotation.x)*thrust.reach;
        }
        railAxis.set(1,0,0).applyQuaternion(model.quaternion);
        palmLine.subVectors(rightWrist,leftWrist).normalize();
        if(palmLine.lengthSq()>.5){
          if(railAxis.dot(palmLine)<0)palmLine.negate();
          railRotation.setFromUnitVectors(railAxis,palmLine);
          model.quaternion.premultiply(railRotation);
        }
        point.copy(leftWrist).lerp(rightWrist,.5);
        grip.set(0,section?.profile.grip??chairGrip.y,section?-section.rz:chairGrip.z).applyQuaternion(model.quaternion);
        model.position.copy(point).sub(grip);
        continue;
      }
      grip
        .set(0, m.version>=31?objectProfiles[obj.kind].grip:obj.kind === "chair" ? 0.76 : 0.7, 0)
        .applyQuaternion(model.quaternion);
      model.position.copy(point).sub(grip);
    } else if (obj.flight) {
      if(obj.flight.physical) {
        const arc=objectArc(obj.flight,m.tick),age=Math.max(0,(m.tick-obj.flight.t)/60);
        model.position.set(arc.x,arc.y-.28,arc.z);
        model.rotation.set(age*obj.flight.spin,obj.flight.angle+age*.8,age*1.4,"YXZ");
        continue;
      }
      const u = Math.min(
        1,
        Math.max(0, (m.tick - obj.flight.t) / obj.flight.duration),
      );
      model.position.x = obj.flight.x + (obj.flight.toX - obj.flight.x) * u;
      model.position.z = obj.flight.z + (obj.flight.toZ - obj.flight.z) * u;
      model.position.y = ground + 0.92 * (1 - u) + 0.65 * Math.sin(Math.PI * u);
      model.rotation.z = u * 4.9;
      model.rotation.y = u * 2.2;
    }
  }
  fragments.count = k;
  if (k) {
    fragments.instanceMatrix.needsUpdate = true;
    fragments.instanceColor.needsUpdate = true;
  }
  scars.count = m.marks?.length ?? 0;
  for (let i = 0; i < scars.count; i++) {
    const mark = m.marks[i];
    dummy.position.set(mark.x, (mark.outside ? -0.67 : 0) + 0.013, mark.z);
    dummy.rotation.set(-Math.PI / 2, 0, -mark.angle + i * 0.67);
    dummy.scale.set(1.15 * mark.force, 0.64 * mark.force, 1);
    dummy.updateMatrix();
    scars.setMatrixAt(i, dummy.matrix);
  }
  if (scars.count) scars.instanceMatrix.needsUpdate = true;
}
