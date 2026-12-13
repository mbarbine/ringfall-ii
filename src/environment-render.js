import * as T from "three";
import { clearDebris, canvasMarks } from "./canvas-marks.js";
import { equipment } from "./environment.js";
const dummy = new T.Object3D(),
  point = new T.Vector3(),
  grip = new T.Vector3();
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
    36,
  );
  scars.frustumCulled = fragments.frustumCulled = false;
  scars.count = fragments.count = 0;
  group.add(scars, fragments);
  const stains=canvasMarks(group);
  for (const model of Object.values(fixtures)) {
    model.userData.home = model.position.clone();
    model.userData.baseAngle = model.rotation.y;
  }
  return {
    models: { ...Object.fromEntries(pairs), ...fixtures },
    scars,
    stains,
    fragments,
    dispose() {
      stains.release();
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
  metal = new T.Color(0x787e83);
export function drawEquipment(set, m, actors) {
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
    const model = models[obj.kind];
    if (!model) continue;
    const ground = obj.outside ? -0.67 : 0;
    model.visible = true;
    model.scale.set(1, 1, 1);
    model.rotation.set(0, model.userData.baseAngle ?? 0, 0,"XYZ");
    model.position.set(obj.x, ground, obj.z);
    if(obj.struck!=null && obj.brokenAt==null) {
      const t=(m.tick-obj.struck)/60;
      const bend=t>=0?.24*Math.sin(21*t)*Math.exp(-t*6.8):0;
      model.rotation.x=bend*Math.cos(obj.bend);
      model.rotation.z=-bend*Math.sin(obj.bend);
    }
    if (obj.brokenAt != null) {
      const u = Math.min(1, Math.max(0, (m.tick - obj.brokenAt) / 27)),
        pallet = obj.kind === "pallet";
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
      for (let i = 0; i < (pallet ? 6 : 3); i++) {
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
      const u =
        p.mode === "attack" && p.action === "prop" ? p.age / p.duration : 0;
      model.rotation.set(
        0.4 + 1.43 * Math.sin(u * Math.PI * 2),
        p.angle + 0.38,
        -0.45,
        "YXZ",
      );
      grip
        .set(0, obj.kind === "chair" ? 0.76 : 0.7, 0)
        .applyQuaternion(model.quaternion);
      model.position.copy(point).sub(grip);
      if(m.version>=30) {
        if(p.mode==="pickup") {
          const lift=T.MathUtils.smoothstep(p.age,4,15);
          model.position.lerp(point.set(obj.x,ground,obj.z),1-lift);
          model.rotation.x*=lift;model.rotation.z*=lift;
        }
        if(obj.flight) {
          const release=T.MathUtils.smoothstep(m.tick-obj.flight.t,-5,0);
          model.position.lerp(point.set(obj.flight.x,ground+.92,obj.flight.z),release);
          model.rotation.x*=1-release;model.rotation.z*=1-release;
        }
        model.position.y=Math.max(ground,model.position.y);
      }
    } else if (obj.flight) {
      const u = Math.min(
        1,
        Math.max(0, (m.tick - obj.flight.t) / obj.flight.duration),
      );
      model.position.x = obj.flight.x + (obj.flight.toX - obj.flight.x) * u;
      model.position.z = obj.flight.z + (obj.flight.toZ - obj.flight.z) * u;
      model.position.y = ground + 0.92 * (1 - u) + 0.65 * Math.sin(Math.PI * u);
      model.rotation.z = u * 4.9;
      model.rotation.y = u * 2.2;
      if(m.version>=30 && obj.kind==="bin")model.rotation.z=u*3.1;
    } else if(m.version>=30 && obj.settled!=null) {
      const t=Math.max(0,(m.tick-obj.settled)/60);
      const sway=Math.exp(-8*t)*Math.sin(29*t);
      model.rotation.z=sway*(obj.kind==="bin"?.39:.24);
      model.position.y+=Math.abs(sway)*.11;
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
