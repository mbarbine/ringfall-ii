import * as T from "three";
import {gym,stations,obstructsGym,buildGym} from "./gym.js";
import { venues } from "./league.js";
import { stageFairground } from "./scenery.js";
import { cupQualified, houseSpots } from "./house.js";
import art from "./data/visuals.json" with { type: "json" };
import { venueBooking } from "./circuit.js";
import { createMatch, clamp, DT } from "./simulation.js";
import { groundBounds, groundPlan, groundRouteDistance } from "./ground-route.js";
import {worldCheckpoint} from "./world-checkpoint.js";
import { bookingDesk, bookingDeskBrief, nextTrainingMat, nearBookingDesk, obstructsBookingDesk } from "./ground-booking-desk.js";
import { gateRange, scoutRange, nearScoutingPost, obstructsScoutingPost, scoutingBrief, scoutingPost } from "./ground-scouting.js";
export const stops = [
  { id: "dome", x: 0, z: -9, poster: "helltown-throwdown" },
  { id: "turkey_dome", x: -12, z: -4, poster: "turkey-barn" },
  { id: "yard", x: 12, z: 0, poster: "backyard-night" },
  { id: "backstage", x: -10, z: 8, poster: "claw-vs-trevor" },
  { id: "underground", x: 9, z: 11, poster: "tournament-opening" },
];
const cup={id:"cup",x:3.3,z:7.3,poster:"tournament-opening"};
const gates=[...stops,cup];
const desk = { ...bookingDesk, id: "desk" };
export const scoutingPosts = gates.map(scoutingPost);
export const obstructsGround=(x,z)=>obstructsGym(x,z)||obstructsBookingDesk(x,z)||
  scoutingPosts.some(post=>obstructsScoutingPost(post,x,z))||gates.some(
  s=>Math.abs(x-s.x)<3.06&&Math.abs(z-s.z+2.8)<1.75);
export async function openGround(arena, id, design = null, visit = {}, isCurrent=()=>true) {
  const {minX,maxX,minZ,maxZ}=groundBounds;
  const qualified = cupQualified(visit);
  const selectable=[...(qualified?gates:stops),gym];
  const waypoints = [...selectable, desk];
  const trainingMat = nextTrainingMat(visit, stations);
  const brief = bookingDeskBrief(visit, stations.map(({ id }) => id));
  const suggestedGate = selectable.find(({ id }) => id === brief.target) ?? selectable[0];
  const suggestedName = suggestedGate === gym ? trainingMat?.name ?? "Training Hall"
    : suggestedGate === cup ? "Federation Cup" : venues[suggestedGate.id].name;
  const scouts = new Map(scoutingPosts.map(post => [post, scoutingBrief(id, post.gate, visit)]));
  let atDesk = false, deskRouted = false, atPost = null;
  let route =
    selectable.find((s) => s.id === visit.track) ??
    selectable.find((s) =>
      s.id === "cup" ? !visit.cups : !visit.spots?.includes(s.id),
    ) ??
    selectable[0];
  // The Desk and scouting boards are waypoints, not v1 trackable gates.
  let trackable = route;
  function selectRoute(next) {
    route = next;
    if (selectable.includes(next)) trackable = next;
    if (next !== suggestedGate) deskRouted = false;
  }
  const arrival = () => route === gym && trainingMat ? trainingMat : route;
  let planner=null,plannedGate=null,path=null,meters=null,nextMark=null,routeX,routeZ;
  function updateRoute(f) {
    if(plannedGate!==route){planner=groundPlan(arrival(),obstructsGround);plannedGate=route;}
    else if(routeX===f.x&&routeZ===f.z)return;
    routeX=f.x;routeZ=f.z;
    path=planner(f);
    meters=groundRouteDistance(f,path);
    nextMark=path?.find(p=>Math.hypot(p.x-f.x,p.z-f.z)>.32)??null;
  }
  const distanceLabel=()=>meters==null?"route unavailable":Math.ceil(meters)+" m on foot";
  const [site,card] = await Promise.allSettled([
    stageFairground(gates),
    arena.setCard([id], "yard", [design]),
  ]);
  // A late fairground must never swap out a newer match's venue or map.
  const current=isCurrent();
  if(!current || site.status==="rejected" || card.status==="rejected"){
    if(site.status==="fulfilled")site.value.close();
    if(!current)return null;
    if(card.status==="fulfilled")arena.retireCard();
    throw site.status==="rejected" ? site.reason : card.reason;
  }
  const fair=site.value;
  const old = arena.venue;
  old.visible = false;
  const ground = new T.Group();
  arena.scene.add(ground);
  arena.venue = ground;
  ground.add(fair.group);
  const map = document.createElement("canvas");
  map.id = "ground-map";
  map.width = 222;
  map.height = 190;
  map.setAttribute(
    "aria-label",
    "Booking map. Tap a marker or use Grab to track an entrance or the Booking Desk. Tap an info dot to track a scouting post. At the Desk, use Action for a recommendation.",
  );
  document.getElementById("game").append(map);
  const pen = map.getContext("2d");
  const mx = (x) => 111 + x * 5,
    mz = (z) => 92 + z * 4.7;
  map.addEventListener("pointerdown", (e) => {
    const rect = map.getBoundingClientRect(),
      x = ((e.clientX - rect.left) / rect.width) * map.width,
      z = ((e.clientY - rect.top) / rect.height) * map.height;
    const post = scoutingPosts.find(p => Math.hypot(x - mx(p.x), z - mz(p.z)) < 7);
    if (post) {
      selectRoute(post); updateRoute(f); drawMap(f);
      return;
    }
    const nearest = waypoints.reduce((a, b) =>
      Math.hypot(x - mx(a.x), z - mz(a.z)) <
      Math.hypot(x - mx(b.x), z - mz(b.z))
        ? a
        : b,
    );
    if (Math.hypot(x - mx(nearest.x), z - mz(nearest.z)) < 28) {
      selectRoute(nearest); updateRoute(f); drawMap(f);
    }
  });
  function drawMap(f) {
    pen.fillStyle = "#171a18";
    pen.fillRect(0, 0, 222, 190);
    pen.strokeStyle = "#373b34";
    pen.lineWidth = 1;
    for (let i = 0; i < 222; i += 21) {
      pen.beginPath();
      pen.moveTo(i, 0);
      pen.lineTo(i, 190);
      pen.stroke();
    }
    for (let i = 0; i < 190; i += 21) {
      pen.beginPath();
      pen.moveTo(0, i);
      pen.lineTo(222, i);
      pen.stroke();
    }
    pen.fillStyle="#4a4339";
    for(const gate of gates)pen.fillRect(mx(gate.x-3.06),mz(gate.z-4.55),6.12*5,3.5*4.7);
    pen.strokeStyle="#65594a";
    pen.strokeRect(mx(gym.x-4.52),mz(gym.z-3.2),9.04*5,1.25*4.7);
    pen.font = "bold 9px monospace";
    pen.textAlign = "center";
    pen.strokeStyle = "#83c3bd";
    pen.setLineDash([3, 4]);
    pen.beginPath();
    pen.moveTo(mx(f.x), mz(f.z));
    for(const p of path??[])pen.lineTo(mx(p.x),mz(p.z));
    pen.stroke();
    pen.setLineDash([]);
    const names = {
      gym:"GYM",cup:"CUP",
      dome: "ARENA",
      turkey_dome: "TURKEY DOME",
      yard: "FIGHT PIT",
      backstage: "BACKSTAGE",
      underground: "UNDERGROUND",
    };
    for (const s of [...gates,gym]) {
      pen.fillStyle =
        s === route
          ? "#aaf1e0"
          : s === cup && !qualified
            ? "#8b8480"
            : visit.wins?.includes(s.id)
              ? "#87d68d"
              : "#e0ba81";
      pen.fillRect(mx(s.x) - 3, mz(s.z) - 3, 6, 6);
      pen.fillText(names[s.id], mx(s.x), mz(s.z) + 15);
      if (visit.spots?.includes(s.id)) {
        pen.strokeStyle = "#ffd472";
        pen.lineWidth = 2;
        pen.strokeRect(mx(s.x) - 6, mz(s.z) - 6, 12, 12);
      }
    }
    if (route === gym && trainingMat) {
      pen.strokeStyle = "#aaf1e0";
      pen.lineWidth = 2;
      pen.strokeRect(mx(trainingMat.x) - 5, mz(trainingMat.z) - 5, 10, 10);
    }
    for (const post of scoutingPosts) {
      pen.fillStyle = route === post || atPost === post ? "#aaf1e0" : "#b4a4d5";
      pen.fillText("i", mx(post.x), mz(post.z) + 3);
    }
    pen.fillStyle = atDesk || route === desk ? "#aaf1e0" : "#91becc";
    pen.fillRect(mx(bookingDesk.x) - 3, mz(bookingDesk.z) - 3, 6, 6);
    pen.fillText("DESK", mx(bookingDesk.x), mz(bookingDesk.z) + 13);
    pen.save();
    pen.translate(mx(f.x), mz(f.z));
    pen.rotate(-f.angle);
    pen.fillStyle = "#ff6647";
    pen.beginPath();
    pen.moveTo(0, 6);
    pen.lineTo(-4, -4);
    pen.lineTo(4, -4);
    pen.closePath();
    pen.fill();
    pen.restore();
  }
  const gravel = new T.MeshStandardMaterial({
    color: 0xc6b6a0,
    map: arena.texture("/kit/floor-backstage-concrete.webp", 15),
    roughness: 0.92,
  });
  const sky = arena.mesh(
    new T.SphereGeometry(68, 32, 16),
    new T.MeshBasicMaterial({
      map: arena.texture("/kit/night.webp"),
      side: T.BackSide,
      fog: false,
      color: 0xa9bbcc,
    }),
  );
  sky.receiveShadow = false;
  arena.box(
    0,
    -0.32,
    0,
    102,
    0.33,
    102,
    new T.MeshStandardMaterial({
      color: 0x61735e,
      map: arena.texture(art.surfaces.yardTurf, 28),
    }),
  );
  arena.box(0, -0.18, 0, 38, 0.36, 36, gravel);
  // Two continuous ridge silhouettes close the grounds beyond the oak perimeter.
  for (let band = 0; band < 2; band++) {
    const points = [],
      indices = [],
      segments = 80;
    for (let i = 0; i <= segments; i++) {
      const a = (2 * Math.PI * i) / segments,
        r = 37 + band * 12;
      const h =
        4.5 +
        band * 2.9 +
        1.6 * Math.sin(a * 3 + band) +
        1.1 * Math.sin(a * 7 - band) +
        0.5 * Math.sin(a * 13 + band);
      points.push(
        Math.sin(a) * r,
        -0.7,
        Math.cos(a) * r,
        Math.sin(a) * r,
        h,
        Math.cos(a) * r,
      );
      if (i < segments) {
        const v = i * 2;
        indices.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      }
    }
    const slope = new T.BufferGeometry();
    slope.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    slope.setIndex(indices);
    arena.mesh(
      slope,
      new T.MeshBasicMaterial({
        color: band ? 0x485967 : 0x344e4f,
        side: T.DoubleSide,
      }),
    );
  }
  const material = (surface, color) =>
    new T.MeshStandardMaterial({
      color,
      map: arena.texture(art.surfaces[surface], 2),
      roughness: 0.79,
    });
  const timber = material("timber", 0xb79875),
    metal = material("steel", 0x9ba6a8),
    concrete = material("concrete", 0x8c8989);
  const glass = new T.MeshStandardMaterial({
    color: 0x273940,
    metalness: 0.42,
    roughness: 0.28,
  });
  const amber = new T.MeshBasicMaterial({ color: 0xf1bf71 });
  const pointer = arena.mesh(
    new T.ConeGeometry(0.14, 0.45, 3),
    new T.MeshBasicMaterial({ color: 0x84e2ca }),
  );
  pointer.geometry.rotateX(Math.PI / 2);
  const facades = [];
  const register = (stop, first) => {
    const meshes = ground.children.slice(first),
      facade = new T.Group();
    facade.add(...meshes);
    ground.add(facade);
    const box = new T.Box3(
      new T.Vector3(stop.x - 3.15, -0.1, stop.z - 4.7),
      new T.Vector3(stop.x + 3.15, 5.05, stop.z - 0.3),
    );
    facades.push({ facade, models: fair.frontage.get(stop.id), box });
  };
  for (const stop of stops) {
    const first = ground.children.length;
    const v = venues[stop.id],
      steel = new T.MeshStandardMaterial({
        color: v.color,
        map: arena.texture(art.surfaces.steel, 2),
        roughness: 0.59,
        metalness: 0.28,
      });
    const { x, z } = stop;
    arena.box(x, 0.019, z - 0.02, 6.15, 0.048, 3.15, concrete);
    if (stop.id !== "yard") {
      for (const side of [-1, 1]) {
        arena.box(
          x + 0.62 + side * 0.42,
          1.09,
          z - 1.25,
          0.78,
          2.12,
          0.1,
          glass,
        );
        arena.box(
          x + 0.62 + side * 0.11,
          1.08,
          z - 1.16,
          0.045,
          0.42,
          0.045,
          metal,
        );
      }
      arena.box(x + 0.62, 2.42, z - 1.1, 2.1, 0.14, 0.69, steel);
    }
    if (stop.id !== "yard") {
      const wall =
        stop.id === "turkey_dome"
          ? timber
          : stop.id === "dome"
            ? steel
            : concrete;
      arena.box(x, 1.68, z - 2.84, 5.8, 3.36, 3.02, wall);
      if (stop.id === "turkey_dome") {
        for (const side of [-1, 1]) {
          const roof = arena.box(
            x + side * 1.5,
            3.98,
            z - 2.81,
            3.43,
            0.17,
            3.65,
            metal,
          );
          roof.rotation.z = -side * 0.37;
        }
      } else if (stop.id === "dome") {
        const crown = arena.mesh(
          new T.SphereGeometry(1, 24, 8, 0, 2 * Math.PI, 0, Math.PI / 2),
          metal,
          x,
          3.35,
          z - 2.9,
        );
        crown.scale.set(3.25, 1.42, 1.9);
      } else if (stop.id === "backstage") {
        for (const side of [-1, 1])
          arena.box(x + side * 2.56, 1.6, z - 1.2, 0.18, 3.2, 0.26, amber);
      } else {
        arena.box(x, 3.56, z - 1.7, 5.9, 0.23, 1.4, steel);
      }
    }
    if (stop.id === "yard") {
      for (const side of [-1, 1])
        arena.box(x + side * 1.81, 1.8, z - 1.34, 0.12, 3.6, 0.12, timber);
    }
    arena.mesh(
      new T.PlaneGeometry(4.8, 0.9),
      arena.placard(
        v.name.toUpperCase(),
        venueBooking(id, stop.id).format === "brawl"
          ? "LAST WRESTLER STANDING"
          : "ONE ON ONE",
      ),
      stop.x,
      3.08,
      stop.z - 0.13,
    );
    arena.mesh(
      new T.PlaneGeometry(stop.id === "yard" ? 2.35 : 1.53, 1.77),
      new T.MeshBasicMaterial({
        map: arena.texture("/archive/" + stop.poster + ".png"),
      }),
      stop.x - (stop.id === "yard" ? 0 : 1.58),
      1.53,
      stop.z - 1.18,
    );
    const gate = new T.MeshBasicMaterial({
      color: 0xffae55,
      transparent: true,
      opacity: 0.55,
    });
    const ring = arena.mesh(
      new T.RingGeometry(1.1, 1.2, 48),
      gate,
      stop.x,
      0.049,
      stop.z + 0.2,
    );
    ring.rotation.x = -Math.PI / 2;
    register(stop, first);
  }
  const cupStart = ground.children.length;
  arena.mesh(
    new T.PlaneGeometry(3.1, 0.62),
    arena.placard(
      "FEDERATION CUP",
      qualified ? "TWO OUT OF THREE FALLS" : "EARN FIVE HOUSE SPOTS",
    ),
    cup.x,
    2.28,
    cup.z - 1.5,
  );
  for (const side of [-1, 1])
    arena.box(cup.x + side * 1.95, 1.32, cup.z - 1.7, 0.11, 2.64, 0.11, metal);
  register(cup, cupStart);
  const animateGym=buildGym(arena,{metal,timber,concrete,amber},visit);
  const { x: deskX, z: deskZ } = bookingDesk;
  arena.box(deskX, 1.17, deskZ - 1.06, 2.6, .18, .43, timber);
  for (const side of [-1, 1])
    arena.box(deskX + side * 1.14, .55, deskZ - 1.06, .14, 1.1, .28, metal);
  arena.mesh(new T.PlaneGeometry(2.65, .70), arena.placard(
    "BOOKING DESK", brief.houseTally.toUpperCase(),
  ), deskX, 1.85, deskZ - .99);
  const deskLight = new T.MeshBasicMaterial({ color: 0x91becc });
  const deskRing = arena.mesh(new T.RingGeometry(.77, .82, 32), deskLight, deskX, .062, deskZ);
  deskRing.rotation.x = -Math.PI / 2;
  const scoutRings = scoutingPosts.map(({ x, z }) => {
    arena.box(x, .65, z - 1.05, .09, 1.30, .13, metal);
    arena.mesh(new T.PlaneGeometry(1.38, .55),
      arena.placard("BOUT SCOUT", "WALK UP FOR CARD"), x, 1.53, z - 1.01);
    const marker = arena.mesh(new T.RingGeometry(.57, .62, 32),
      new T.MeshBasicMaterial({ color: 0xb4a4d5 }), x, .065, z);
    marker.rotation.x = -Math.PI / 2;
    return marker;
  });
  const ray = new T.Ray(),
    hit = new T.Vector3(),
    cameraEnd = new T.Vector3();
  function clearSightline(f) {
    ray.origin.set(f.x, 1.25, f.z);
    if (arena.snap)
      cameraEnd.set(
        f.x + 1.45,
        3.85,
        f.z + 9.3 * Math.max(1, 0.95 / arena.camera.aspect),
      );
    else cameraEnd.copy(arena.camera.position);
    ray.direction.copy(cameraEnd).sub(ray.origin).normalize();
    const span = cameraEnd.distanceToSquared(ray.origin);
    for (const { facade, models, box } of facades) {
      const blocked =
        ray.intersectBox(box, hit) && hit.distanceToSquared(ray.origin) < span;
      facade.visible = models.visible = !blocked;
    }
  }
  const m = createMatch({ ids: [id, "dale"] });
  m.showground = true;
  m.players.length = 1;
  const f = m.players[0];
  const stop = [...gates,...stations].find((s) => s.id === visit.last);
  f.x = stop?.x ?? 0;
  f.z=stop?stop.z+(stations.includes(stop)?.5:1.5):0;
  f.exploring = true;
  f.angle = Math.PI;
  const restored=worldCheckpoint(visit.position,obstructsGround);
  if(restored)Object.assign(f,restored);
  clearSightline(f);
  updateRoute(f);
  drawMap(f);
  return {
    m,
    near: null,
    get route() {
      return trackable.id;
    },
    checkpoint(){return {position:worldCheckpoint(f,obstructsGround),track:trackable.id};},
    get direction() {
      if (atPost) {
        const report = scouts.get(atPost);
        return report.title + " scouting · " + report.line +
          (report.ready ? route === atPost.gate ? " · Gate tracked" : " · Action: track gate" : "");
      }
      if (route.gate)
        return scouts.get(route).title + " scouting post · " + distanceLabel();
      if (atDesk) {
        return "Booking Desk · " + brief.houseTally + " · " + brief.trainingTally + " · " +
          brief.crownTally + " · " + (deskRouted ? "Tracking " : "Action: track ") + suggestedName;
      }
      if (route === desk) return "Booking Desk · " + distanceLabel() + " · Walk to the stand for booking advice";
      if (route === gym) return "Training Hall · " + distanceLabel() + " · " +
        (trainingMat ? "Next: " + trainingMat.name : "All practice mats cleared") + " · " + brief.trainingTally;
      const title = route === cup ? "Federation Cup" : venues[route.id].name;
      return (
        title +
        " · " +
        distanceLabel() +
        " · " +
        (route === cup ? "Two out of three falls" : houseSpots[route.id].goal) +
        " · Grab or tap map to change track"
      );
    },
    move(c) {
      m.tick++;
      if (c.act === "grapple")
        selectRoute(waypoints[(waypoints.indexOf(route) + 1) % waypoints.length]);
      const mag = Math.hypot(c.x, c.z);
      f.speed = mag ? (c.run ? 5.7 : 3) : 0;
      if (mag) {
        const d = f.speed * DT;
        const nx = clamp(f.x + (c.x / mag) * d,minX,maxX),
          nz = clamp(f.z + (c.z / mag) * d,minZ,maxZ);
        if (!obstructsGround(nx,nz)) {
          f.x = nx;
          f.z = nz;
          f.distance += d;
        }
        const turn = Math.atan2(c.x, c.z) - f.angle;
        f.angle += clamp(
          Math.atan2(Math.sin(turn), Math.cos(turn)),
          -0.21,
          0.21,
        );
      }
      const prevPost = atPost;
      atPost = scoutingPosts.find(post => nearScoutingPost(post, f.x, f.z)) ?? null;
      const scoutAction = atPost && c.act === "action";
      if (scoutAction && scouts.get(atPost).ready) selectRoute(atPost.gate);
      for (const [i, post] of scoutingPosts.entries())
        scoutRings[i].scale.setScalar(post === atPost ? 1.15 : 1);
      const wasAtDesk = atDesk;
      atDesk = nearBookingDesk(f.x, f.z);
      if (!atDesk || route !== suggestedGate) deskRouted = false;
      const deskAction = atDesk && c.act === "action";
      if (deskAction) {
        selectRoute(suggestedGate);
        deskRouted = true;
      }
      deskRing.scale.setScalar(atDesk ? 1.15 : 1);
      if (m.tick % 4 === 0 || plannedGate!==route || wasAtDesk!==atDesk || prevPost !== atPost) {
        updateRoute(f);
        drawMap(f);
      }
      clearSightline(f);
      fair.update(f, DT, arena.minimizeMotion.matches);
      const angle=nextMark?Math.atan2(nextMark.x-f.x,nextMark.z-f.z):0;
      pointer.position.set(
        f.x + Math.sin(angle) * 0.88,
        0.085,
        f.z + Math.cos(angle) * 0.88,
      );
      pointer.rotation.y = angle;
      const target = arrival();
      const markerRadius = route === desk ? 1.18 : route === gym ? 1.24 : route.gate ? scoutRange : 2.75;
      pointer.visible = !!nextMark && Math.hypot(target.x - f.x, target.z - f.z) > markerRadius;
      animateGym(f);
      this.near=stations.find(s=>Math.hypot(s.x-f.x,s.z-f.z)<1.24)??gates.find((s) => Math.hypot(f.x - s.x, f.z - s.z) < gateRange);
      return !scoutAction && !deskAction && this.near && (this.near !== cup || qualified) && c.act === "action"
        ? this.near.id
        : null;
    },
    close() {
      map.remove();
      fair.close();
      const resources = new Set();
      ground.traverse((o) => {
        if (o.isMesh) {
          resources.add(o.geometry);
          resources.add(o.material);
          if (o.material.map?.isCanvasTexture) resources.add(o.material.map);
        }
      });
      resources.forEach((r) => r.dispose());
      arena.scene.remove(ground);
      arena.venue = old;
      old.visible = true;
      arena.venueId = "yard";
    },
  };
}
