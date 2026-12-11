import * as T from "three";
import { venues } from "./league.js";
import { venueBooking } from "./circuit.js";
import { createMatch, clamp, DT } from "./simulation.js";
export const stops = [
  { id: "dome", x: 0, z: -9, poster: "helltown-throwdown" },
  { id: "turkey_dome", x: -12, z: -4, poster: "turkey-barn" },
  { id: "yard", x: 12, z: 0, poster: "backyard-night" },
  { id: "backstage", x: -10, z: 8, poster: "claw-vs-trevor" },
  { id: "underground", x: 9, z: 11, poster: "tournament-opening" },
];
export async function openGround(arena, id, design = null, visit = {}) {
  await arena.setCard([id], "yard", [design]);
  const old = arena.venue;
  old.visible = false;
  const ground = new T.Group();
  arena.scene.add(ground);
  arena.venue = ground;
  const map = document.createElement("canvas");
  map.id = "ground-map";
  map.width = 222;
  map.height = 190;
  map.setAttribute(
    "aria-label",
    "Showground map with venue entrances and your position",
  );
  document.getElementById("game").append(map);
  const pen = map.getContext("2d");
  function drawMap(f) {
    const mx = (x) => 111 + x * 5,
      mz = (z) => 92 + z * 4.7;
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
    pen.font = "bold 9px monospace";
    pen.textAlign = "center";
    const names = {
      dome: "ARENA",
      turkey_dome: "TURKEY DOME",
      yard: "FIGHT PIT",
      backstage: "BACKSTAGE",
      underground: "UNDERGROUND",
    };
    for (const s of stops) {
      pen.fillStyle = visit.wins?.includes(s.id) ? "#87d68d" : "#e0ba81";
      pen.fillRect(mx(s.x) - 3, mz(s.z) - 3, 6, 6);
      pen.fillText(names[s.id], mx(s.x), mz(s.z) + 15);
    }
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
    new T.SphereGeometry(38, 32, 16),
    new T.MeshBasicMaterial({
      map: arena.texture("/kit/night.webp"),
      side: T.BackSide,
      fog: false,
      color: 0xa9bbcc,
    }),
  );
  sky.receiveShadow = false;
  arena.box(0, -0.18, 0, 38, 0.36, 36, gravel);
  for (const stop of stops) {
    const v = venues[stop.id],
      steel = new T.MeshStandardMaterial({ color: v.color, roughness: 0.75 });
    arena.box(stop.x, 1.72, stop.z - 2.8, 5.8, 3.44, 3.1, steel);
    arena.mesh(
      new T.PlaneGeometry(4.8, 0.9),
      arena.placard(
        v.name.toUpperCase(),
        venueBooking(id, stop.id).format === "brawl"
          ? "LAST WRESTLER STANDING"
          : "ONE ON ONE",
      ),
      stop.x,
      3.38,
      stop.z - 1.19,
    );
    arena.mesh(
      new T.PlaneGeometry(2.4, 2.0),
      new T.MeshBasicMaterial({
        map: arena.texture("/archive/" + stop.poster + ".png"),
      }),
      stop.x,
      1.52,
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
      0.012,
      stop.z + 0.2,
    );
    ring.rotation.x = -Math.PI / 2;
  }
  const m = createMatch({ ids: [id, "dale"] });
  m.players.length = 1;
  const f = m.players[0];
  const stop = stops.find((s) => s.id === visit.last);
  f.x = stop?.x ?? 0;
  f.z = stop ? stop.z + 1.5 : 0;
  drawMap(f);
  return {
    m,
    near: null,
    move(c) {
      m.tick++;
      const mag = Math.hypot(c.x, c.z);
      f.speed = mag ? (c.run ? 5.7 : 3) : 0;
      if (mag) {
        const d = f.speed * DT;
        const nx = clamp(f.x + (c.x / mag) * d, -17, 17),
          nz = clamp(f.z + (c.z / mag) * d, -15, 15);
        if (
          !stops.some(
            (s) => Math.abs(nx - s.x) < 3.06 && Math.abs(nz - s.z + 2.8) < 1.75,
          )
        ) {
          f.x = nx;
          f.z = nz;
          f.distance += d;
        }
        f.angle = Math.atan2(c.x, c.z);
      }
      if (m.tick % 4 === 0) drawMap(f);
      this.near = stops.find((s) => Math.hypot(f.x - s.x, f.z - s.z) < 2.8);
      return this.near && c.act === "action" ? this.near.id : null;
    },
    close() {
      map.remove();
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
