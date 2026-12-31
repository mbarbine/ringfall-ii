import {kinetic} from "./kinetic-recovery.js";
import {exchangeCinema} from "./exchange-cinema.js";
import {createCinemaEvidence,clearCinemaEvidence,invalidateCinemaEvidence,beginCinemaEvidence,stageCinemaCue,stageAuthoredShot,commitCinemaEvidence} from "./cinema-evidence.js";
import {cinemaLens} from "./cinema.js";
import {createRenderMetrics} from "./render-metrics.js";
import {venueProbe} from "./venue-probe.js";
import {immersivePixelRatio} from "./venue-radiance.js";
import {clearSightlines,clearTowerView} from "./sightlines.js";
import {royalArrival} from "./royal-arrival.js";
import {studio,wardrobe} from "./ultra.js";
import {followExchange,hangRig} from "./fight-night.js";
import {federationPrint} from "./canvas-print.js";
import {flightProfile,launches} from "./breakaway.js";
import {dressCorners,apronLights,cameras,ropeWrap} from "./arena-dress.js";
import {riseAt} from "./climb.js";
import {stageMoment} from "./performance.js";
import { houseLight } from "./house-light.js";
import { observeFrameBudget, frameBudget } from "./frame-budget.js";
import { CinematicGovernor, resolveSelectedTier, tierPixelCap } from "./cinematic-quality.js";
import { otsFrame } from "./match-cinema.js";
import { setKitClothScale } from "./fight-kit.js";
import { frameAngle, impactAngle, exchangeYaw, shoulderYaw, clearLiftYaw } from "./director.js";
import { landingWeight } from "./impact-presentation.js";
// Venue construction and broadcast camera never feed state back into the match.
import { Portrait } from "./portrait.js";
import { contactShadows } from "./contact-shadows.js";
import {sampleRebounds} from "./rope-samples.js";
import {bowRope,createRopeSamples} from "./rope-contact.js";
import { followOfficial } from "./official.js";
import { clearance, controlFrameState, frameFaces, hudLimit, replayFrame, liftFrame, pinFrame, countView, groundFrame, clearApronView } from "./framing.js";
import { liveVenue } from "./venue-live.js";
import { drawEquipment } from "./environment-render.js";
import { deckGeometry, deckHeight, deckResponse } from "./deck.js";
import {clearLens} from "./sightline.js";
import { poseCard } from "./ensemble.js";
import { shadeContact } from "./athlete.js";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { lightVenue, crowdReaction, ImpactFX } from "./ringside.js";
import { fixedPlacement,stageVenue } from "./scenery.js";
import { loadActor } from "./actors.js";
import art from "./data/visuals.json" with { type: "json" };
import { venues } from "./league.js";
const mat = (color, roughness = 0.72, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
const posters = [
  "helltown-throwdown",
  "the-claw",
  "claw-vs-trevor",
  "dale-damage",
  "beer-bandits",
  "mondo-vs-karate-kyle",
];
// A packed instance changes its slot when a neighbouring seat leaves
// the frame. Keep stable slots for spatial views and motion history.
export function arenaSightlines({camera,renderer,spectator,presentation,decoration,actors},m,tabletop){
  const effects=presentation?.effects;
  const single=m.version===39 && !tabletop && !spectator && !renderer.xr?.isPresenting &&
    !camera.isArrayCamera && !presentation?.preparing && !effects?.temporal && !effects?.shutter;
  const cull=single && !renderer.shadowMap.enabled;
  if(single&&!cull)decoration.gallery?.singleView?.(camera);
  clearSightlines(decoration,camera.position,actors,m,!!tabletop,cull?camera:null);
}
export class Arena {
  // The opt-in GPU lab supplies an already initialized renderer and owns
  // its drawing buffer. Ordinary matches and archived hosts need no adapter.
  constructor(canvas, spectator = false, initialQuality, presentation = null) {
    this.presentation=presentation;
    this.spectator = spectator;
    this.cinemaEvidence = createCinemaEvidence();
    this.touchDisplay = presentation?.display ?? matchMedia("(pointer:coarse),(max-width:750px)");
    this.canvas = canvas;
    this.renderer = presentation?.renderer ?? new T.WebGLRenderer({
      canvas,
      alpha: spectator,
      // Default-framebuffer MSAA is fixed when WebGL creates the context.
      // Avoid sampling every triangle repeatedly on the low-cost preset.
      antialias: spectator || initialQuality!=="performance",
      powerPreference: "high-performance",
    });
    this.expose=spectator?null:(presentation?.lens ?? cinemaLens)(this.renderer);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    this.scene = fixedPlacement(new T.Scene());
    this.venueProbe=(presentation?.probe ?? venueProbe)(this.renderer,this.scene);
    this.immersiveLook=false;
    this.showLight=houseLight(this.scene);
    this.drawShadows = contactShadows(this.scene);
    this.impactFX = new ImpactFX(this.scene);
    this.blood = true;
    this.camera = new T.PerspectiveCamera(34, 1, 0.05, 100);
    this.venue = fixedPlacement(new T.Group());
    this.scene.add(this.venue);
    this.actors = [];
    this.tokens = 0;
    this.target = new T.Vector3();
    this.toward = new T.Vector3();
    this.targetPoint = new T.Vector3();
    this.previousView = new T.Vector3();
    this.camPos = new T.Vector3();
    this.textures = new Map();
    this.textureLoader = new T.TextureLoader();
    this.ambient=new T.HemisphereLight(0xfff0e1,0x42495c,1.32);
    this.scene.add(this.ambient);
    const key = new T.DirectionalLight(0xffe7d1, 3.1);
    key.position.set(-4, 10, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, {
      left: -12,
      right: 12,
      top: 10,
      bottom: -10,
    });
    key.shadow.normalBias = 0.025;
    this.scene.add(key,key.target);
    this.key = key;
    const rim = new T.DirectionalLight(0x88b5ed, 2.8);
    rim.position.set(2, 4, -5);
    this.scene.add(rim);
    this.rim = rim;
    this.camera.position.set(1, 4.3, 9.4);
    this.cameraBase = this.camera.position.clone();
    this.controlFrame={lower:null,pan:0,enabled:false};
    this.minimizeMotion = matchMedia("(prefers-reduced-motion: reduce)");
    this.budget = frameBudget(this.touchDisplay.matches);
    this.pixelCap = this.budget.cap;
    const resize = () => this.resize();
    if (presentation) {
      this.observer={disconnect(){}};
    } else if (typeof ResizeObserver === "function") {
      this.observer = new ResizeObserver(resize);
      this.observer.observe(canvas);
    } else {
      window.addEventListener("resize", resize);
      this.observer = {disconnect: () => window.removeEventListener("resize", resize)};
    }
    this.resize();
  }
  venueAnisotropy(){
    if(this.quality==="performance")return 1;
    const ceiling=this.quality==="cinematic"?16:8;
    const available=this.renderer.getMaxAnisotropy?.()??this.renderer.capabilities.getMaxAnisotropy();
    return Math.max(1,Math.min(ceiling,available));
  }
  // Apply an effective tier beneath the player's selection. Used only by
  // the Cinematic governor: pixels, shadows and caps follow the tier, but
  // frame metrics and stored preferences are left exactly as they were.
  applyEffectiveTier(tier){
    if(this.quality===tier)return;
    this.quality=tier;
    this.budget=frameBudget(this.touchDisplay.matches,tier==="performance");
    this.pixelCap=tierPixelCap(tier,this.budget.cap);
    this.renderer.shadowMap.enabled=tier!=="performance";
    setKitClothScale(tier==="cinematic"?2:1);
    this.resize();
  }
  configure(quality,reduced){
    this.resetFrameMetrics();
    // Cinematic is a desktop, full-motion tier: phones and reduced-motion
    // players resolve the selection down before any budget is spent.
    quality=resolveSelectedTier(quality,{phone:this.touchDisplay.matches,reducedMotion:!!reduced});
    if(this.quality!==quality){
      this.quality=quality;
      // Only the venue owns these maps. Leave shared gear and hair alone.
      const filtering=this.venueAnisotropy();
      for(const texture of this.textures.values()){
        if(texture.anisotropy===filtering)continue;
        texture.anisotropy=filtering;
        texture.needsUpdate=true;
      }
    }
    this.governor??=new CinematicGovernor(quality);
    this.governor.reset(quality);
    setKitClothScale(quality==="cinematic"?2:1);
    this.budget = frameBudget(this.touchDisplay.matches,quality==="performance");
    this.pixelCap = tierPixelCap(quality,this.budget.cap);
    this.renderer.shadowMap.enabled = quality !== "performance";
    const shadowSize=quality!=="performance"&&!this.touchDisplay.matches?2048:1024;
    if(this.key.shadow.mapSize.x!==shadowSize){
      this.key.shadow.mapSize.set(shadowSize,shadowSize);
      this.key.shadow.map?.dispose();this.key.shadow.map=null;this.key.shadow.needsUpdate=true;
    }
    this.minimizeMotion={matches:reduced};
    this.resize();
  }
  restoreGraphics(){
    // A canceled Performance retry may have prepared lower-cost gear.
    setKitClothScale(this.quality==="cinematic"?2:1);
    this.resetFrameMetrics();
    // Render targets have no CPU copy. Regenerate the room reflections and
    // the cinema buffers instead of sampling a stale pre-loss texture.
    this.expose?.releaseTarget();
    this.venueProbe.dispose();
    this.venueProbe=(this.presentation?.probe ?? venueProbe)(this.renderer,this.scene);
    this.renderer.shadowMap.needsUpdate=true;
  }
  resize() {
    if(this.presentation)return this.presentation.resize(this);
    if (this.renderer.xr.isPresenting) return;
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    const oldWidth=this.canvas.width,oldHeight=this.canvas.height;
    // A stopped replay retains its existing detail floor. Frame timing does
    // not change the selected live quality or the stored pixel cap.
    const still=this.reviewStill && this.quality!=="performance";
    const floor=still?Math.min(1.5,Math.sqrt(2360000/(w*h))):this.reviewStill?1:0;
    const cap=Math.max(floor,this.pixelCap);
    const ratio=this.immersiveLook
      ? immersivePixelRatio(w,h,devicePixelRatio,cap,this.quality,this.touchDisplay.matches)
      : Math.min(devicePixelRatio,cap);
    // setPixelRatio also sizes the canvas, using the *old* viewport. That can
    // allocate a transient larger buffer during rotation. Repeated writes at
    // the same size also clear a submitted frame. Keep CSS in charge of layout.
    const size=this.renderer.getSize(this.logicalSize??=new T.Vector2());
    if(size.x!==w||size.y!==h||this.renderer.getPixelRatio()!==ratio||
       oldWidth!==Math.floor(w*ratio)||oldHeight!==Math.floor(h*ratio))
      this.renderer.setDrawingBufferSize(w,h,ratio);
    if(oldWidth!==this.canvas.width||oldHeight!==this.canvas.height)this.resetFrameMetrics();
    if(this.reviewStill)this.poseTick=null;
    this.viewHeight=h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  texture(url, repeat = 1) {
    const k = url + "#" + repeat;
    if (this.textures.has(k)) return this.textures.get(k);
    const t = this.textureLoader.load(url);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = this.venueAnisotropy();
    if (repeat !== 1) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(repeat, repeat);
    }
    this.textures.set(k, t);
    return t;
  }
  mesh(geometry, material, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    this.venue.add(m);
    return m;
  }
  box(x, y, z, w, h, d, material) {
    return this.mesh(new T.BoxGeometry(w, h, d), material, x, y, z);
  }
  bar(a, b, r, material) {
    const va = new T.Vector3(...a),
      vb = new T.Vector3(...b),
      d = vb.clone().sub(va);
    const m = this.mesh(new T.CylinderGeometry(r, r, d.length(), 8), material);
    m.position.copy(va.add(vb).multiplyScalar(0.5));
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
    return m;
  }
  ringRope(length, across, x, y, z, material) {
    const g = new T.CylinderGeometry(0.024, 0.024, length, 8, 20);
    if (across) g.rotateZ(Math.PI / 2);
    else g.rotateX(Math.PI / 2);
    const vertices = g.attributes.position;
    const vibration = new Float32Array(vertices.count * 3);
    const bow = new Float32Array(vertices.count * 3);
    for (let i = 0; i < vertices.count; i++) {
      const along = across ? vertices.getX(i) : vertices.getZ(i);
      const envelope = Math.cos((Math.PI * along) / length);
      vertices.setY(i, vertices.getY(i) - envelope * 0.036);
      bow[3 * i + (across ? 2 : 0)] = Math.sign(x || z) * 0.31 * envelope;
      vibration[3 * i + 1] = 0.075 * envelope;
      vibration[3 * i + (across ? 2 : 0)] = 0.034 * envelope;
    }
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [new T.Float32BufferAttribute(vibration, 3), new T.Float32BufferAttribute(bow, 3)];
    const rope = this.mesh(g, material, x, y, z);
    this.ropes.push(rope);
  }
  placard(label, sub) {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 192;
    const g = c.getContext("2d");
    g.fillStyle = "#141416";
    g.fillRect(0, 0, 1024, 192);
    g.fillStyle = "#ef532d";
    g.fillRect(0, 0, 18, 192);
    g.fillStyle = "#e7e2d5";
    g.font = "italic 900 108px sans-serif";
    g.fillText(label, 38, 116, 945);
    g.font = "bold 29px monospace";
    g.fillStyle = "#df9d69";
    g.fillText(sub.toUpperCase(), 46, 165);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return new T.MeshBasicMaterial({ map: t });
  }
  build(id) {
    if (this.venueId === id) return;
    this.venueId = id;
    this.apron=null;
    this.ropes = [];
    this.deck = [];
    this.decoration?.release();
    this.decoration?.group.removeFromParent();
    this.decoration = null;
    const resources = new Set();
    this.venue.traverse((o) => {
      if (o.isMesh || o.isSprite) {
        if (o.isMesh) resources.add(o.geometry);
        resources.add(o.material);
        if (o.material.map?.isCanvasTexture) resources.add(o.material.map);
      }
    });
    this.venue.clear();
    resources.forEach((r) => r.dispose());
    const v = venues[id],
      x = v.x,
      z = v.z;
    lightVenue(this, id, v);
    const firstRingPart = this.venue.children.length;
    const steel = mat(0x444751, 0.38, 0.7),
      ink = mat(0x20212a),
      leather = mat(v.color, 0.44),
      wood = mat(0x917157);
    leather.map = this.texture("/kit/surface-turnbuckle-vinyl.webp", 1);
    wood.map = this.texture(art.surfaces.timber, 4);
    const floor = mat(v.ring ? 0xc6c0b3 : id === "yard" ? 0x8c9d6b : 0x797777);
    const surface = v.ring
      ? "/kit/canvas-worn-ivory.webp"
      : id === "backstage"
        ? "/kit/floor-backstage-concrete.webp"
        : id === "underground"
          ? "/kit/surface-safety-rubber.webp"
          : art.surfaces[v.floor];
    floor.map = this.texture(surface, 4);
    floor.bumpMap = floor.map;
    floor.bumpScale = v.ring ? 0.014 : 0.035;
    if (v.ring) {
      const canvas = this.mesh(deckGeometry(new T.PlaneGeometry(2*x, 2*z, 36, 28), v), floor, 0, 0, 0);
      canvas.rotation.x = -Math.PI / 2;
      this.deck.push(canvas);
      this.box(0, -0.205, 0, 2*x, 0.21, 2*z, ink);
    } else this.box(0, -0.16, 0, 2 * x, 0.32, 2 * z, floor);
    const aisle=mat(0x47454a,.84);
    if(v.ring) {
      aisle.map=this.texture("/kit/floor-backstage-concrete.webp",14);
      aisle.bumpMap=aisle.map;
      aisle.bumpScale=.023;
    }
    this.box(0, -0.775, 0, 58, 0.2, 48, aisle);
    if (v.ring) {
      this.box(0, -0.48, 0, 2 * x, 0.55, 2 * z, ink);
      dressCorners(this,v,steel,leather);
      this.apron=apronLights(this,v);
      const wrap=ropeWrap(this);
      for (const h of [0.48, 0.9, 1.33]) {
        const rope=wrap(h===0.9?0xddd4c2:v.color);
        for (const side of [-1, 1]) {
          this.ringRope(2 * x, true, 0, h, side * z, rope);
          this.ringRope(2 * z, false, side * x, h, 0, rope);
        }
      }
      if (this.spectator) {
        for (const part of this.venue.children.slice(firstRingPart))
          if (part.position.y > -0.78) part.userData.ring = true;
      }
    } else {
      for (const side of [-1, 1]) {
        this.box(
          x * side,
          0.34,
          0,
          0.12,
          0.7,
          z * 2,
          id === "yard" ? wood : steel,
        );
        this.box(
          0,
          0.34,
          z * side,
          x * 2,
          0.7,
          0.12,
          id === "yard" ? wood : steel,
        );
      }
    }
    const rear = -z - 6.0;
    // Warm practical lights across the truss keep the fighters readable against darker seating.
    const lamp = this.truss = new T.MeshBasicMaterial({ color: 0xffe0b4 });
    const hazeCanvas = document.createElement("canvas");
    hazeCanvas.width = hazeCanvas.height = 64;
    const ctx = hazeCanvas.getContext("2d"),
      glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "rgba(255,230,182,.92)");
    glow.addColorStop(0.12, "rgba(255,206,129,.63)");
    glow.addColorStop(1, "rgba(255,193,120,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    const halo = new T.CanvasTexture(hazeCanvas);
    this.glints=cameras(this,v,halo);
    const lightSprite = this.halo = new T.SpriteMaterial({
      map: halo,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const lx = side * (3.5 + 0.46 * i);
        this.box(lx, 4.05, rear, 0.24, 0.13, 0.15, lamp);
        const sprite = new T.Sprite(lightSprite);
        sprite.position.set(lx, 4.05, rear + 0.1);
        sprite.scale.setScalar(1.27);
        this.venue.add(sprite);
      }
    if (id !== "yard") {
      const back = mat(id === "turkey_dome" ? 0x544233 : 0x302d32);
      back.map = this.texture(
        id === "turkey_dome" ? art.surfaces.timber : art.surfaces.concrete,
        7,
      );
      // The rear terrace reaches beyond the truss. Put its backdrop behind
      // the people so a reverse angle cannot slice through their heads.
      this.box(0, 2.7, rear - (v.ring?1.85:1.2), 36, 7.2, 0.26, back).userData.sightline=true;
      for (const side of [-1, 1])
        this.box(side * (x + (v.ring?8.05:5.7)), 2.4, -2, 0.23, 6.5, 27, back).userData.sightline=true;
    }
    if (v.ring) {
      const ink=federationPrint(v,this.quality==="performance" || this.touchDisplay.matches);
      const decal = this.mesh(
        deckGeometry(new T.PlaneGeometry(2*x,2*z,36,28), v),
        new T.MeshBasicMaterial({
          map: ink,
          transparent: true,
          opacity: .68,
          polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
          depthWrite: false,
        }),
        0,
        0.003,
        0,
      );
      decal.rotation.x = -Math.PI / 2;
      this.deck.push(decal);
    }
    this.houseBoard = this.mesh(
      new T.PlaneGeometry(7.9, 1.5),
      this.placard(v.name.toUpperCase(), "FRWF   /   RINGFALL II"),
      0,
      3.7,
      rear,
    );
    for (const side of [-1, 1]) {
      this.bar([side * 7.4, -0.65, rear], [side * 7.4, 5.2, rear], 0.12, steel);
      for (let i = 0; i < 3; i++)
        this.box(
          side * (5.2 + i * 0.75),
          4.95,
          rear,
          0.52,
          0.09,
          0.14,
          new T.MeshBasicMaterial({ color: i === 1 ? 0xffecd0 : v.accent }),
        );
    }
    this.bar([-7.6, 5.18, rear], [7.6, 5.18, rear], 0.11, steel);
    for (let i = 0; i < posters.length; i++) {
      const screen = new T.MeshBasicMaterial({
        map: this.texture("/archive/" + posters[i] + ".png"),
        color: 0xbdb2a9,
      });
      this.mesh(
        new T.PlaneGeometry(1.45, 1.68),
        screen,
        (i - 2.5) * 2.1,
        2.08,
        rear + (v.ring?-1.6:.04),
      );
    }
    if (id==="yard") {
      // Both fan rows stand on the same levels as the imported risers.
      const seats=-z-4.5;
      this.box(0,-.58,seats+1.14,13.2,.22,.8,wood);
      this.box(0,-.385,seats+.40,13.2,.61,.76,wood);
      for (const x of [-6.48,-3.23,0,3.23,6.48])
        this.bar([x,-.68,seats+1.61],[x,.36,seats+1.61],.028,steel);
      for(const y of [-.13,.32])
        this.bar([-6.48,y,seats+1.61],[6.48,y,seats+1.61],.028,steel);
    }
    if (id === "turkey_dome" || id === "yard") {
      for (let i = -5; i <= 5; i++) {
        this.box(i * 1.7, 1.35, rear - (v.ring?1.85:.3), 1.6, 4, 0.25, wood).userData.sightline=true;
      }
      if (id === "turkey_dome")
        for (const side of [-1, 1])
          this.bar([side * 9, 3.55, rear], [0, 6.6, rear], 0.18, wood);
    }
    if(v.ring){
      const end=z+8.16;
      this.box(0,2.6,end,35,7.3,.21,ink).userData.sightline=true;
      for(const side of [-1,1]){
        const panel=this.mesh(new T.PlaneGeometry(6.9,.88),
          this.placard(side<0?"FRONT ROYAL":"SHENANDOAH","VIRGINIA    /    FRWF"),
          side*4.4,3.16,end-.125);
        panel.rotation.y=Math.PI;
        panel.userData.sightline=true;
      }
      const line=this.mesh(new T.PlaneGeometry(2.47,2.92),
        new T.MeshBasicMaterial({map:this.texture("/archive/season-one.png"),color:0xd2cbbf}),
        0,2.18,end-.145);
      line.rotation.y=Math.PI;
      line.userData.sightline=true;
    }
    this.night=hangRig(this,v,id);
    // Merge untouched stage pieces sharing a material. Animated ropes stay separate.
    const batches = new Map();
    for (const mesh of this.venue.children) {
      if (
        mesh.userData.ring || mesh.userData.sightline ||
        !mesh.isMesh ||
        mesh.material.transparent ||
        mesh.morphTargetInfluences ||
        !mesh.receiveShadow
      )
        continue;
      if (!batches.has(mesh.material)) batches.set(mesh.material, []);
      batches.get(mesh.material).push(mesh);
    }
    for (const [material, meshes] of batches) {
      if (meshes.length < 3) continue;
      for (const mesh of meshes) {
        mesh.updateMatrix();
        mesh.geometry.applyMatrix4(mesh.matrix);
      }
      const combined = mergeGeometries(meshes.map((mesh) => mesh.geometry));
      if (!combined) throw Error("Cannot batch static stage geometry");
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      this.mesh(combined, material);
    }
    // The stage is now placed. Ropes and the canvas deform their vertices,
    // screens update their maps, and camera flash sprites still move.
    for(const part of this.venue.children)if(part.isMesh)fixedPlacement(part);
  }
  retireCard() {
    ++this.tokens;
    this.resetFrameMetrics();
    clearCinemaEvidence(this.cinemaEvidence);
    for(const actor of this.actors) {
      this.scene.remove(actor.root);
      actor.release();
    }
    this.actors=[];
    this.impactFX.bind(null);
    this.expose?.releaseTarget();
  }
  async setCard(ids, venue, designs = []) {
    const token = ++this.tokens;
    this.build(venue);
    // A failed or superseded load must retire the resources that finished
    // after it. Keep the cached venue alive while the next card uses it.
    const loaded=await Promise.allSettled([
      ...ids.map((id,i)=>loadActor(id,designs?.[i])),
      this.decoration || stageVenue(venue,venues[venue],this.presentation?.native),
    ]);
    const failure=loaded.find(entry=>entry.status==="rejected");
    if (failure || token !== this.tokens) {
      for(const entry of loaded)
        if(entry.status==="fulfilled" && entry.value!==this.decoration)entry.value.release();
      if(failure && token===this.tokens)throw failure.reason;
      return;
    }
    const decor=loaded.pop().value,actors=loaded.map(entry=>entry.value);
    this.decoration = decor;
    this.venue.add(decor.group);
    this.actors.forEach((a) => {
      this.scene.remove(a.root);
      a.release();
    });
    this.lastShot = null;
    clearCinemaEvidence(this.cinemaEvidence);
    this.poseTick = null;
    this.actors = actors;
    actors.forEach((a) => this.scene.add(a.root));
    this.snap = true;
    this.poseTick = null;
  }
  poseOnDeck(m,house=m) {
    poseCard(this.actors,house,this.blood,this.minimizeMotion.matches);
    const v = venues[this.venueId];
    const q = this.deck.length ? deckResponse(v, m.events, m.tick, this.minimizeMotion.matches,m.version>=39?this.actors:null) : null;
    if (q) {
      for (const [i, actor] of this.actors.entries()) {
        const f = m.players[i];
        if (f.outside || f.mode === "thrown") continue;
        const onBack = f.mode === "grounded" || f.mode === "down" || f.mode === "covered";
        actor.root.position.y += deckHeight(v, q,
          f.x - (onBack ? Math.sin(f.angle) : 0), f.z - (onBack ? Math.cos(f.angle) : 0));
      }
    }
    return q;
  }
  draw(m, dt, replayEvent = null, tabletop = null, timing = null) {
    if (!m || !this.actors.length) return;
    invalidateCinemaEvidence(this.cinemaEvidence);
    const immersive=m.version>=39;
    if(immersive!==this.immersiveLook){this.immersiveLook=immersive;this.resize();}
    // A current arena can also play older cards. Keep their original haze
    // when the same canvas changes rules without changing its venue.
    if(m.version>=31 && this.scene.fog?.isFogExp2)
      this.scene.fog=new T.Fog(this.scene.fog.color,6,22);
    else if(m.version<31 && this.scene.fog?.isFog)
      this.scene.fog=new T.FogExp2(this.scene.fog.color,.041);
    if(m.version>=25 && m.result?.winner!=null && m.options.mode!=="training" &&
        m.showcase==null && !replayEvent && !tabletop && (m.options.mode==="online" || this.minimizeMotion.matches))
      m=stageMoment(m,2.35,true);
    const still=!!replayEvent?.freeze;
    if(still!==!!this.reviewStill){
      this.reviewStill=still;
      // Restore the desktop key for a single still without resetting the
      // live budget or overriding the player's performance setting.
      this.renderer.shadowMap.enabled=this.quality!=="performance" &&
        (this.quality==="cinema" || this.budget.shadows || (still && !this.touchDisplay.matches));
      this.resize();
    }
    if (!still && !tabletop) {
      observeFrameBudget(this.budget,dt);
      // The Cinematic governor spends the same presentation dt: sustained
      // pressure steps the effective tier down before it can feel choppy.
      if(this.governor?.enabled && !this.presentation){
        const effective=this.governor.observe(dt);
        if(effective!==this.quality)this.applyEffectiveTier(effective);
      }
    }
    if (this.decoration?.table){
      const board=this.decoration.table;
      board.visible=!m.table?.broken;
      const age=m.tick-m.table?.struck;
      if(board.userData.braced || age>=0 && age<27){
        const rest=board.userData.braced??=board.quaternion.clone();
        board.quaternion.copy(rest);
        if(age>=0 && age<27 && !this.minimizeMotion.matches){
          const tilt=.054*Math.sin(age*.47)*Math.exp(-age*.13);
          board.rotateX(tilt*Math.cos(m.table.bend));
          board.rotateZ(-tilt*Math.sin(m.table.bend));
        }else delete board.userData.braced;
      }
    }
    this.night?.(m,this.minimizeMotion.matches);
    this.apron?.(m,this.minimizeMotion.matches);
    this.glints?.(m,this.minimizeMotion.matches || this.quality==="performance" || !!tabletop);
    // Let the wrestlers breathe before the first input. The menu clock
    // cannot advance the opponent, drain stamina or write replay commands.
    const atBell=m.version>=35 && m.tick===0 && m.options.closeStart && !m.showground &&
      m.showcase==null && !replayEvent && !tabletop && !this.minimizeMotion.matches;
    this.bellTime=atBell?(this.bellTime??0)+dt*60:0;
    const poseTick=atBell?this.bellTime:m.tick;
    const house=atBell?{...m,tick:poseTick,atBell:true}:m;
    Object.assign(this.presentationFrame??={}, {tick:m.tick,poseTick,seed:m.options.seed,
      venue:m.options.venue,rules:m.version,phase:m.phase,showcase:m.showcase??null,
      replay:!!replayEvent});
    beginCinemaEvidence(this.cinemaEvidence,this.presentationFrame,this.angle);
    if(m.royalArrival!=null)this.arrival??=royalArrival(this.scene);
    this.arrival?.(this.actors,m.players,m.royalArrival,this.minimizeMotion.matches);
    timing?.mark("prepare");
    if (this.poseTick !== poseTick) {
      this.poseTick = poseTick;
      for(const actor of this.actors)actor.lightRig=this.quality==="performance" || this.minimizeMotion.matches;
      if(replayEvent?.frames && !this.minimizeMotion.matches)
        this.impactFX.primeReplay(m,this.actors,replayEvent.frames,frame=>this.poseOnDeck(frame));
      const q=this.poseOnDeck(m,house);
      timing?.mark("pose");
      if(q)for(const layer of this.deck)layer.morphTargetInfluences=q;
      for(const [i,actor] of this.actors.entries()){
        const f=m.players[i];
        const kit=actor.creation?0:wardrobe(m.options.seed,actor.id,i);
        for(const skin of actor.surfaces){
          skin.finish.value.set(studio.definition,studio.veins,kit,
            studio.ink && !actor.creation && kit && actor.id!=="holly_claw"?1:0);
        }
        actor.fibres?.(actor,this.actors[f?.target],poseTick,this.quality==="performance",this.minimizeMotion.matches);
      }
      shadeContact(this.actors,m);
      this.deflection=q;
    }else timing?.mark("pose");
    timing?.mark("gear");
    drawEquipment(this.decoration?.equipment,m,this.actors,this.minimizeMotion.matches);
    liveVenue(this, m);
    this.showLight(this,house,venues[this.venueId],tabletop);
    // Reflections remain presentation-only and leave historical replays unchanged.
    this.venueProbe(this.venueId,immersive && !tabletop && this.quality!=="performance" &&
      (this.quality==="cinema" || (!this.touchDisplay.matches && this.renderer.shadowMap.enabled)));
    if(!tabletop){
      this.renderer.toneMappingExposure*=studio.light;
      this.rim.intensity*=studio.rim;
    }
    if(this.venueId==="underground" && !this.minimizeMotion.matches){
      const rail=m.events.findLast(e=>e.type==="surface" && m.tick-e.t<36);
      if(rail)this.rim.intensity+=.95*Math.sin(Math.PI*(m.tick-rail.t)/36);
    }
    this.decoration?.equipment?.stains?.draw(m,this.blood,venues[this.venueId],this.deflection);
    timing?.mark("venue");
    crowdReaction(this.decoration,house,this.minimizeMotion.matches,this.actors,
      this.quality==="performance" || (!still && !this.renderer.shadowMap.enabled));
    timing?.mark("crowd");
    this.impactFX.draw(
      m,
      this.actors,
      !this.minimizeMotion.matches,
      this.blood,
      this.quality==="performance" || (!still && !this.renderer.shadowMap.enabled),
    );
    timing?.mark("impact");
    const live = m.players.filter((f) => !f.eliminated);
    const cx = live.reduce((n, f) => n + f.x, 0) / Math.max(1, live.length),
      cz = live.reduce((n, f) => n + f.z, 0) / Math.max(1, live.length);
    const spread = live.reduce(
      (n, f) => Math.max(n, Math.hypot(f.x - cx, f.z - cz)),
      1,
    );
    // Frame close exchanges by skeleton clearance. Scaling the entire dolly
    // by inverse aspect had made a phone portrait shot three times too wide.
    const phone = this.touchDisplay.matches && !this.spectator;
    const portrait = phone ? 1 : Math.max(1, 1.6 / this.camera.aspect),
      distance = phone ? 4.18 + 1.18*(spread-1) : (4.6 + 1.6 * spread) * portrait;
    const ref=this.decoration?.ref, count=countView(m);
    if(ref)followOfficial(ref,m,cx,cz,dt,this.snap,this.minimizeMotion.matches,count);
    this.toward.set(cx, 1.05, cz);
    this.camPos.set(cx + distance * 0.18, 2.0 + distance * 0.25, cz + distance);
    if (live.length === 2 && !m.showground && !this.minimizeMotion.matches && !replayEvent) {
      const [a,b] = live;
      const x = a.x - b.x, z = a.z - b.z;
      const carry=live.find(f=>f.rack && (f.mode==="carrier" || (f.mode==="throw" && f.age<=13)));
      const prior=this.snap?null:this.exchangeYaw;
      const angle=this.exchangeYaw=carry ? shoulderYaw(carry.angle,prior,dt) : exchangeYaw(x,z,prior,dt);
      const clinch = ["grip","held","throw","thrown","lock","trapped"].includes(a.mode);
      const ground=m.version>=21 && live.some(f=>f.mode==="mat" || f.mode==="grounded");
      const low = a.mode === "down" || b.mode === "down" || ground;
      // Move in continuously from the approach. Stay low through the whole
      // exchange, including the recovery between strikes.
      const range = Math.hypot(x,z);
      const tight = Math.max(0,Math.min(1,(3.15-range)/1.74));
      const dolly = distance * (clinch ? .76 : low ? .86 : 1-(phone ? .265 : .337)*tight);
      this.camPos.set(cx + dolly*Math.sin(angle), (low ? 2.48 : clinch ? 1.56 : 2-.95*tight) + dolly*.20,
        cz + dolly*Math.cos(angle));
      this.toward.y = carry ? 1.19 : low ? .76 : 1.05;
      if(ground){
        const rider=m.version>=31 && live.find(f=>f.mode==="mat" && f.action==="mount");
        // Hold the open shoulder through the whole burst. Avoid a cut on
        // each tap and leave room for the defender's counter on the HUD.
        const lean=rider?.matPlay?.landed && !rider.matPlay.bridge?
          Math.min(1,(rider.age-24)/18,(rider.duration-rider.age)/14):0;
        const bias=lean ? .35*lean*Math.sin(rider.angle-angle) : 0;
        groundFrame(this.actors,this.toward,this.camPos,this.camera.aspect,angle+bias);
        if(lean>0 && this.camera.aspect>1.15)this.camPos.lerp(this.toward,.22*lean);
      }
    }
    if (live.length>2 && !m.showground && !replayEvent) {
      // Make room above and below simultaneous exchanges. The projected
      // bounds pass still protects a thrown wrestler on the far side.
      this.camPos.y+=.9+.21*spread;
      this.toward.y=.96;
    }
    if (m.visitor && !this.minimizeMotion.matches && !replayEvent && !m.showground) {
      const g=m.visitor;
      const eject=g.outcome==="fan-out";
      const fade=g.outcome?Math.min(1,Math.max(0,1-(m.tick-g.end-(eject?51:0))/58)):1;
      const weight=Math.min(1,(m.tick-g.start)/27)*fade;
      this.camPos.y+=weight*1.26;
      this.camPos.z+=weight*1.35;
      this.toward.z+=Math.max(-1.25,Math.min(1.25,(g.z-cz)*.31))*weight;
      if(eject){
        // Cut across the line of flight so the guest never fills the lens.
        const front=g.toX===g.x, side=front?(cx>0?-1:1):1;
        if (m.tick-g.end<3) this.snap=true;
        const d=Math.max(6.7,distance)*Math.max(1,1.29/this.camera.aspect);
        this.camPos.lerp(this.targetPoint.set(cx+(front?side*.94:.16)*d,4.03,cz+(front?.34:.98)*d),fade);
        this.toward.lerp(this.targetPoint.set(cx+.34*(g.toX-cx),1.24,cz+.34*(g.toZ-cz)),fade);
      }
    }
    if(m.showcase!=null && !this.minimizeMotion.matches){
      const lead=m.players[m.showcase];
      const deck=lead.outside?-.67:0;
      this.toward.set(lead.x+(m.result&&this.camera.aspect>1.4?1.07:0),1.2+deck,lead.z);
      this.camPos.set(lead.x+1.5*Math.sin(m.tick*.012),1.28+deck,lead.z+4.65*Math.max(1,.9/this.camera.aspect));
    }
    if(m.royalArrival!=null && !this.minimizeMotion.matches){
      const u=m.royalArrival,span=Math.abs(live[0].x-live[1].x)+1.45;
      const stand=Math.max(4.95,span*1.86/this.camera.aspect);
      this.toward.set(cx,1.02,cz);
      this.camPos.set(cx+Math.sin((u-.5)*1.5)*1.3,1.12+.79*(1-u),cz+stand);
    }
    if (m.showground) {
      let d = 9.3 * Math.max(1, 0.95 / this.camera.aspect);
      if (m.arenaWalk) {
        // The walk's room is bounded: the gallery's home-end seats front
        // at v.z + 5.1, so the full standoff parks the lens over the
        // south crowd when the walker stands at the floor's south edge.
        // Keep the lens in front of the seats; nowhere else changes.
        const v = venues[this.venueId];
        if (v?.ring) d = Math.min(d, Math.max(2.5, v.z + 5.1 - cz));
      }
      this.toward.set(cx, 1.75, cz - 1.6);
      this.camPos.set(cx + 1.45, 3.85, cz + d);
    }
    const charging = live.find((p) => p.mode === "rush"),
      target = charging && m.players[charging.target];
    if (target && !this.minimizeMotion.matches && !replayEvent) {
      const progress = Math.min(1, charging.age / 24);
      this.toward.x += (target.x - cx) * 0.28 * progress;
      this.toward.z += (target.z - cz) * 0.28 * progress;
      this.camPos.y -= 0.26 * progress;
      this.camPos.x += Math.sign(target.x) * 0.37 * progress;
    }
    let pair,faces;
    if (replayEvent && !count?.path) {
      const subjects=this.presentation&&replayEvent.cameraPair;
      const a = m.players[subjects?.[0]??replayEvent.slot],
        b = m.players[subjects?.[1]??replayEvent.target];
      if (a && b) {
        const centerX = (a.x + b.x) / 2,
          centerZ = (a.z + b.z) / 2;
        const isThrow =
          [
            "throw",
            "break",
            "corner-hit",
            "pad-crash",
            "spill",
            "rope-save",
            "team-finish",
            "pin-save",
            "near-fall",
            "dive-hit",
            "chain-slam",
          ].includes(replayEvent.type) ||
          a.mode === "throw" ||
          b.mode === "thrown";
        const facial = replayEvent.zone === "head";
        const head = facial && this.actors[replayEvent.target]?.bones.head;
        const focusY = head
          ? head.getWorldPosition(this.toward).y - 0.26
          : (a.outside ? -0.67 : 0) + (isThrow ? 1.1 : 1.28);
        const flank =
          Math.cos(a.angle + 1.4) > Math.cos(a.angle - 1.4) ? 1 : -1;
        const orbit = this.minimizeMotion.matches || subjects
          ? 0
          : 0.15 * Math.max(-1, Math.min(1, (m.tick - replayEvent.t) / 55));
        const view=replayEvent.reviewAngle;
        const axis=(replayEvent.axis??a.angle)+(view ? (view===2?-1.57:1.57) : (facial?flank*1.4:1.22)+orbit);
        pair = [this.actors[a.slot], this.actors[b.slot]];
        const full = this.presentation?.fullPair || isThrow || [a, b].some(p =>
          ["down", "covered", "cover", "kickout", "peel", "carrier", "carried", "out"].includes(p.mode));
        if (full || !facial) {
          replayFrame(pair, this.toward, this.camPos, this.camera.aspect, axis, a.outside ? -0.67 : 0);
        } else {
          const dist = 2.45 * Math.max(1, 1.54 / this.camera.aspect);
          this.toward.set(centerX, focusY, centerZ);
          this.camPos.set(centerX + Math.sin(axis) * dist, focusY + 0.19, centerZ + Math.cos(axis) * dist);
          if(view!==4)faces=pair;
          pair = null;
        }
        if(view===3){
          const r=this.camPos.distanceTo(this.toward);
          this.camPos.copy(this.toward);
          this.camPos.x+=Math.sin(axis)*r*.64;
          this.camPos.z+=Math.cos(axis)*r*.64;
          this.camPos.y+=r*.86;
        }else if(view===4){
          const receiver=this.actors[b.slot],sender=this.actors[a.slot];
          const joint=facial || replayEvent.scene==="drag" ? "head":"pelvis";
          receiver.bones[joint].getWorldPosition(this.toward);
          sender.bones.chest.getWorldPosition(this.targetPoint);
          this.toward.lerp(this.targetPoint,facial?.32:.38);
          const r=(facial?1.68:2.31)*Math.max(1,1.19/this.camera.aspect);
          this.camPos.set(this.toward.x+Math.sin(axis)*r,this.toward.y+.23*r,this.toward.z+Math.cos(axis)*r);
          pair=null;
        }
        this.camPos.lerp(this.toward,1-1/studio.lens);
      }
    }
    const fixed = this.angle && this.angle !== "Auto" && !m.showground &&
      m.showcase == null && !replayEvent && !tabletop;
    if (fixed) frameAngle(this.angle, this.camPos, this.toward, live, cx, cz, distance);
    const closePin = !!(count?.path && live.length===2 && !tabletop && !m.showground &&
      m.showcase==null && !this.minimizeMotion.matches && count.entry>=.6*count.path.duration);
    if (closePin) pinFrame(m.players[count.defender],count.path.side,this.toward,this.camPos,fixed,this.camera.aspect,phone);
    // Cut only on a crossing. Lerping opposing views travels through the mat.
    if (closePin !== this.closePin && this.closePin != null &&
        this.targetPoint.subVectors(this.camPos,this.toward).dot(
          this.previousView.subVectors(this.cameraBase,this.target)) < 0) this.snap=true;
    this.closePin=closePin;
    const shot = !fixed && !replayEvent && !tabletop && !this.minimizeMotion.matches &&
      !(m.visitor?.outcome==="fan-out" && m.tick-m.visitor.end<72) && impactAngle(m,live,this.spectator);
    if (shot && (!shot.hold || this.lastShot?.slot===shot.slot)) {
      const name = shot.hold ? this.lastShot.name : shot.name;
      if (!this.lastShot || this.lastShot.name!==name || this.lastShot.slot!==shot.slot)
        this.snap = true;
      frameAngle(name,this.camPos,this.toward,live,cx,cz,distance);
      if (name==="Hoist") {
        const owner=m.players[shot.slot], receiver=m.players[owner.target];
        if (receiver && receiver.mode==="thrown") {
          if (this.snap || this.hoistAxis == null) {
            const axis=owner.angle-Math.PI/2;
            let sign=Math.cos(axis)<0 ? -1 : 1;
            if (ref?.referee.visible && Math.abs(Math.cos(axis))<.62) {
              const p=ref.referee.position;
              sign=(p.x-cx)*Math.sin(axis)+(p.z-cz)*Math.cos(axis)>0?-1:1;
            }
            // Look across the grip with a slight bias toward the crowd.
            const preferred=owner.rack && owner.action!=="suplex" ?
              shoulderYaw(owner.angle,this.exchangeYaw??null,.08) :
              Math.atan2(sign*Math.sin(axis),sign*Math.cos(axis)+.34);
            this.hoistAxis=ref?.referee.visible ?
              clearLiftYaw(preferred,ref.referee.position.x-cx,ref.referee.position.z-cz) : preferred;
          }
          const branch=owner.releaseMove;
          const orbit=branch?.at ? (branch.lane==="sling"?.46:-.17)*branch.side*
            Math.sin(Math.PI*Math.min(1,(owner.age-branch.at)/(owner.duration-branch.at))) : 0;
          const inverted=liftFrame(this.actors[owner.slot],this.actors[receiver.slot],
            this.toward,this.camPos,this.camera.aspect,this.hoistAxis+orbit,shot.phase??.68,m.version>=39);
          pair=(m.version>=39 || inverted) ? [this.actors[owner.slot],this.actors[receiver.slot]] : null;
        }
      }
      // Keep the open side through a lift and its landing. Cutting to
      // the apron directly behind the thrower can hide a table break.
      const releaseAxis=name==="Hoist" ? this.hoistAxis :
        this.lastShot?.slot===shot.slot && name!=="Flight" ? this.lastShot.releaseAxis : null;
      if (name!=="Hoist" && releaseAxis!=null) {
        this.camPos.set(cx+4.32*Math.sin(releaseAxis),2.44,cz+4.32*Math.cos(releaseAxis));
        this.toward.y=live.some(p=>p.outside) ? .31 : .96;
      }
      if (name==="Flight") {
        // Keep the initial side through takeoff, apex and landing.
        if (this.lastShot?.name!=="Flight" || this.lastShot.slot!==shot.slot)
          this.flightAxis=Math.atan2(this.camPos.x-cx,this.camPos.z-cz);
        this.camPos.x=cx+distance*.92*Math.sin(this.flightAxis);
        this.camPos.z=cz+distance*.92*Math.cos(this.flightAxis);
      }
      this.lastShot={slot:shot.slot,name,releaseAxis};
      stageAuthoredShot(this.cinemaEvidence,name,shot.slot);
    } else this.lastShot=null;
    if(m.version>=24 && !fixed && !tabletop && !replayEvent && !shot && !closePin &&
       !this.minimizeMotion.matches && !m.showground && m.showcase==null && live.length===2) {
      const defender=live.find(p=>p.mode==="held" || p.mode==="trapped");
      if(defender) {
        const focus=Math.min(1,(defender.age+2)/15);
        const ratio=Math.max(.45,Math.min(1,this.camera.aspect/1.35));
        this.toward.y+=focus*(1.18-(defender.outside?.67:0)-this.toward.y);
        this.camPos.lerp(this.toward,.20*focus*ratio);
      }
    }
    // Retain the exchange axis. An operator dips with a sweep and pushes
    // in over the shoulders on a headbutt, without slowing either fighter.
    let closeHands=0;
    if(m.version>=35 && !fixed && !replayEvent && !tabletop && !shot && !closePin &&
       !m.showground && !m.result && m.showcase==null && !this.minimizeMotion.matches)
      closeHands=followExchange(m,live,this.camPos,this.toward,phone);
    if(m.version>=31 && !fixed && !replayEvent && !tabletop && !shot && !closePin &&
       !m.showground && !m.result && m.showcase==null && !this.minimizeMotion.matches &&
       live.length===2 && !phone && this.camera.aspect>=1.2 &&
       live.every(f=>["attack","ready","taunt","stun"].includes(f.mode))) {
      const actor=live.find(f=>f.mode==="attack" && /headbutt|uppercut|wheel_kick|heel_drop|sweep|jumping_knee|_slap|crane_high|jade_side|halo_crescent|switch_high/.test(f.action));
      if(actor) {
        const arc=Math.sin(Math.PI*Math.min(1,actor.age/Math.max(1,actor.duration)));
        const distance=Math.hypot(live[0].x-live[1].x,live[0].z-live[1].z);
        const pressure=arc*Math.max(0,Math.min(1,(2.1-distance)/.84));
        const low=/sweep/.test(actor.action);
        closeHands=/headbutt|uppercut/.test(actor.action)?pressure:0;
        this.camPos.y-=(low?.61:.22)*pressure;
        this.camPos.lerp(this.toward,.17*pressure+.18*closeHands);
        this.toward.y+=.226*closeHands-(low?.18*pressure:0);
      }
    }
    // Keep clearance through the reply and immediate follow-up. Evaluate
    // after camera damping so a near span cannot flash over the contact.
    const rushLane=m.version>=39 && live.length===2 && !m.showground && !tabletop && !replayEvent &&
      (live.some(f=>f.flight || f.launch || f.returning || f.mode==="jump" || f.mode==="ready" && f.runTicks>=9 ||
        f.mode==="attack" && ["spear","rebound","jumping_knee","diving_forearm","running_uppercut"].includes(f.action)) ||
       m.events.some(e=>e.t<=m.tick && m.tick-e.t<=36 && (e.flight || e.counter || e.type==="parry")));
    if(m.version>=34 && live.length===2 && !fixed && !tabletop && !replayEvent && !m.showground &&
       !this.minimizeMotion.matches && !m.result && !closePin && (!shot || shot.name==="Flight")) {
      const flyer=live.find(f=>f.flight && launches[f.action]);
      if(flyer) {
        const arc=Math.sin(Math.PI*Math.min(1,flyer.age/Math.max(1,flyer.duration)));
        const low=flyer.action==="orbit_sweep";
        this.camPos.y-=(low?.68:.53)*arc;
        this.toward.y+=(low?-.12:.31)*arc;
        this.camPos.lerp(this.toward,(phone?.043:.118)*arc);
        // Track the lead shoulder on the established side of the ring.
        this.camPos.x+=Math.cos(flyer.angle)*flyer.flight.side*.31*arc;
        this.camPos.z-=Math.sin(flyer.angle)*flyer.flight.side*.31*arc;
      }
    }
    if(m.version>=33 && live.length===2 && !fixed && !shot && !tabletop &&
       !m.showground && !m.result && !replayEvent && !this.minimizeMotion.matches) {
      const striker=live.find(f=>f.mode==="grip" && f.inside);
      if(striker) {
        const beat=striker.inside;
        const focus=Math.min(1,Math.max(0,(striker.age-3)/12));
        const high=/headbutt|slap|palm|upper/.test(beat.id);
        const pressure=focus*(phone?.095:.19);
        this.camPos.lerp(this.toward,pressure);
        this.toward.y+=pressure*(high?1.55:.73);
        this.camPos.y-=pressure*.84;
        closeHands=focus;
      }
    }
    // Add continuous action-aware framing on the existing camera side.
    // Authored hoist, flight and pin cameras retain ownership of their shots.
    if(!fixed && !shot && !closePin && !replayEvent && !tabletop && !m.showground &&
       m.showcase==null && !this.minimizeMotion.matches){
      const cue=exchangeCinema(m,live,phone,venues[this.venueId]);
      if(cue){
        this.toward.x+=cue.trackX;this.toward.z+=cue.trackZ;
        this.camPos.x+=cue.trackX;this.camPos.z+=cue.trackZ;
        this.toward.y+=cue.focusY;this.camPos.y+=cue.eyeY;
        this.camPos.lerp(this.toward,cue.dolly);
        if(cue.stable)closeHands=0;
      }
      stageCinemaCue(this.cinemaEvidence,cue);
    }else stageCinemaCue(this.cinemaEvidence,null,fixed?'fixed-camera':shot?'authored-shot':
      closePin?'pin-camera':replayEvent?'replay':tabletop?'tabletop':m.showground?'showground':
      m.showcase!=null?'showcase':'reduced-motion');
    // Leave room over the top hand before clearance backs the camera
    // away. Keep the authored angle and the automatic director's damping.
    if(rushLane && !fixed && !shot && !closePin && !m.result && !this.minimizeMotion.matches){
      let rise=0;
      for(const f of live){
        if(f.mode==="jump")rise=Math.max(rise,.55*Math.sin(Math.PI*f.age/f.duration));
        if(!f.flight)continue;
        const kind=flightProfile(f.action);
        if(!kind || kind.sell==="trip" || kind.sell==="catch")continue;
        const arc=Math.sin(Math.PI*Math.min(1,f.age/f.duration));
        const start=f.flight.start??0;
        rise=Math.max(rise,Math.min(.61,.54*start)*(1-Math.min(1,f.age/kind.wind))+
          (start>0?(kind.sell==="crash"?.29:.66):.46*kind.lift)*arc);
      }
      this.toward.y+=rise;
    }
    if(m.version>=26 && !fixed && !m.showground && !this.minimizeMotion.matches && !m.result) {
      // Exterior floor exchanges can leave the receiver's head well away
      // from their boot origin. Keep the existing camera side and limits.
      const exterior=m.version>=39 && m.phase==="live" && !replayEvent && !tabletop &&
        !this.spectator && m.showcase==null && !m.pin && !m.lock && live.length===2 &&
        live[0].outside===live[1].outside &&
        (venues[this.venueId].ring===false || live[0].outside && live[1].outside);
      clearLens(m,this.camPos,this.toward,exterior?this.actors:null);
    }
    // Reserve the actual score and call band. Split the lost space above
    // and below the lens before dollying out so faces stay large at 540p.
    const hud=m.version>=28 && this.viewHeight && !this.spectator && !replayEvent &&
      !fixed && !tabletop && !m.showground && m.showcase==null && !m.result && pair!==null;
    const upper=hud?hudLimit(this.viewHeight,phone,live.length>2):.83;
    const short=this.viewHeight && this.viewHeight<=670 && !this.spectator && !tabletop;
    if(short && !m.result && !m.showground && m.showcase==null && !fixed){
      // Balance HUD and bottom controls on short windows. Keeping the aim
      // below the fighters raises their feet in the projected image.
      const offset=replayEvent?.046:phone?.014:.061;
      this.toward.y-=this.camPos.distanceTo(this.toward)*offset;
    }
    if(hud)this.toward.y+=Math.min(.34,(.83-upper)*.152*this.camPos.distanceTo(this.toward));
    if(!fixed && !replayEvent && !tabletop && !m.result && live.some(f=>f.outside)){
      const grounded=live.some(f=>f.outside && ["down","grounded","covered"].includes(f.mode));
      if(grounded)this.toward.y-=.25;
    }
    if(kinetic(m) && !m.pin && !m.result && !tabletop && !m.showground && m.showcase==null)
      clearApronView(this.camPos,this.toward,live,venues[this.venueId]);
    if(!m.result && !m.showground && !fixed && !tabletop){
      const height=Math.max(0,...live.map(f=>f.climb?riseAt(f):
        f.airFrom?.launchHeight?f.airFrom.launchHeight*Math.max(0,1-f.age/30):0));
      if(height){
        this.toward.y+=.46*height;
        this.camPos.y+=.52*height;
        this.camPos.lerp(this.toward,-.115*height);
      }
    }
    if(!fixed && !tabletop && !m.result && !m.showground && !shot && !replayEvent &&
       !this.minimizeMotion.matches)clearTowerView(this.camPos,this.toward,live);
    // Match-cinema override: while the host's presentation director is
    // running an intro or finish shot, blend the authored framing toward
    // the shot's camera language — a slow venue sweep, an over-the-shoulder
    // close framing, or the finish push-in. Presentation only: it reads
    // simulated positions, never writes them, and reduced motion opts out.
    if(this.cinemaShot && !this.minimizeMotion.matches && live.length>=2 &&
       (!m.result || this.cinemaShot.shot==="push")){
      const {shot:shotId,local=0}=this.cinemaShot;
      const v=this.cinemaVec??=new T.Vector3();
      if(shotId==="sweep"){
        const ang=Math.atan2(this.camPos.x-cx,this.camPos.z-cz)+.1*local;
        const r=this.camPos.distanceTo(this.toward)*1.12;
        v.set(cx+Math.sin(ang)*r,Math.max(this.camPos.y,2.6),cz+Math.cos(ang)*r);
        this.camPos.lerp(v,.5);
      }else if(shotId==="ots-a"||shotId==="ots-b"){
        const a=live[shotId==="ots-a"?0:1],b=live[shotId==="ots-a"?1:0];
        const f=otsFrame(a,b);
        v.set(f.position.x,f.position.y,f.position.z);
        this.camPos.lerp(v,.45+.4*local);
        this.toward.lerp(v.set(f.target.x,f.target.y,f.target.z),.45+.4*local);
      }else if(shotId==="push"){
        this.camPos.lerp(this.toward,.16*local);
      }
    }
    this.presentation?.direct(this,m,dt,{fixed,shot,closePin,replayEvent});
    const smooth = this.snap || replayEvent?.freeze ? 1 : 1 - Math.exp(-dt * (m.version>=35 && !fixed && !shot?8.8:5.8));
    const controlFrame=controlFrameState(this.controlFrame,{spectator:this.spectator,replay:!!replayEvent,
      tabletop:!!tabletop,result:!!m.result,snap:this.snap});
    if (this.snap) this.retreat = 0;
    this.snap = false;
    this.target.lerp(this.toward, smooth);
    // Expand quickly to catch the spill, ease back in after elimination.
    const closing=m.options.mode==="royale" && (!fixed || this.angle==="Hard cam") && !closePin && !shot && !replayEvent && !m.result &&
      !this.minimizeMotion.matches && this.cameraBase.distanceTo(this.target)>this.camPos.distanceTo(this.toward);
    this.cameraBase.lerp(this.camPos,closing && smooth<1?1-Math.exp(-dt*4):smooth);
    this.camera.position.copy(this.cameraBase);
    // A damped ringside camera response is sampled from event time, including on replays.
    const landing = m.events.findLast((e) =>
      [
        "throw",
        "break",
        "scenery-hit",
        "signature",
        "rope",
        "buckles",
        "corner-hit",
        "dive-hit",
        "dive-miss",
        "pad-crash",
      ].includes(e.type),
    );
    const victim =
      landing &&
      m.players[landing.type === "rope" ? landing.slot : landing.target];
    // Preserve the edge response through the final camera correction.
    // Grip breaks can move the eye across a rope plane in one tick.
    const showForeground=!phone && !fixed && !shot && !replayEvent &&
      !count && spread>1.58 && !live.some(f=>f.outside);
    const sampleRopeBone=createRopeSamples();
    const rebound=m.version>=39 && this.ropes?.length ? sampleRebounds(m) : null;
    for (const rope of this.ropes ?? []) {
      const edge=rope.position.x?"x":"z",plane=rope.position[edge];
      const catchEdge = live.some(f=>f.mode==="caught" && Math.abs(f[edge]-plane)<1.23);
      // Only the loaded edge must survive foreground occlusion culling.
      const contact=rebound?.(edge,plane);
      const loaded=!!contact || live.some(f=>f.ropeLine && (edge==="x"?f.ropeLine.nx:f.ropeLine.nz)===Math.sign(plane) &&
        (f.mode!=="spilling" || f.age<8));
      if(m.version>=39){
        rope.loadedEdge=loaded;
        rope.hideCatch=!rushLane && catchEdge;
      }else{
        const obstructs=(this.camera.position[edge]-plane)*(this.target[edge]-plane)<0;
        rope.visible=loaded || !catchEdge && (!obstructs || showForeground);
      }
      let response = 0;
      if (victim && !victim.outside && !this.minimizeMotion.matches) {
        const [x, z] = landing.edge ?? landing.deck ?? [victim.x, victim.z];
        const distance = Math.abs((edge === "x" ? x : z) - plane);
        const age = (m.tick - landing.t) / 60 - distance * 0.018;
        if (age > 0 && age < 0.8)
          response = Math.exp(-age * 6.8 - distance * 0.33) * Math.sin(age * (34 + rope.position.y * 3));
      }
      bowRope(rope,this.actors,m,this.minimizeMotion.matches,sampleRopeBone,contact);
      rope.morphTargetInfluences[0] = response;
      rope.morphTargetInfluences[1] = landing?.edge ? response * (rope.position.y < 0.6 ? 0.42 : 1) : 0;
    }
    if (landing && !this.minimizeMotion.matches) {
      const age = (m.tick - landing.t) / 60;
      if (age >= 0 && age < 0.46) {
        const amount =
          studio.shock*(landing.type === "break" ? 1.4 : landing.type === "rope" ? 0.35 : 1) *
          (m.version>=39 ? landingWeight(landing) : 1);
        this.camera.position.y -=
          amount * 0.13 * Math.exp(-age * 10) * Math.cos(age * 37);
        // Recoil along the lens axis, including when the camera reverses.
        this.targetPoint.subVectors(this.target,this.cameraBase).normalize();
        this.camera.position.addScaledVector(this.targetPoint,amount*.12*Math.exp(-age*8));
      }
    }
    if (!fixed && !tabletop && !this.minimizeMotion.matches) {
      const hit=m.events.findLast(e=>e.outcome==="hit" && e.zone && m.tick-e.t<=13);
      if (hit) {
        const age=m.tick-hit.t;
        const pulse=studio.shock*Math.sin(age*.39)*Math.exp(-age*.22)*(hit.impulse ?? .8);
        this.camera.position.lerp(this.target,.028*pulse);
        if(m.version>=31) {
          const axis=hit.axis??m.players[hit.attacker]?.angle??0;
          const roll=(hit.side??1)*(hit.zone==="head"?.037:.014)*pulse;
          this.camera.position.x+=.047*pulse*Math.sin(axis)+roll*Math.cos(axis);
          this.camera.position.z+=.047*pulse*Math.cos(axis)-roll*Math.sin(axis);
          this.camera.position.y+=pulse*(hit.zone==="leg"?-.045:hit.zone==="head"?.028:-.016);
        }else this.camera.position.x+=.037*pulse*Math.sin(hit.axis);
      }
    }
    // Older recordings placed the haze before the final framing pass.
    this.decoration?.climbs?.update(m,this.camera.position);
    const legacyDepth=m.version<39 && this.scene.fog?.isFog ? this.camera.position.distanceTo(this.target) : null;
    this.camera.lookAt(this.target);
    if(!fixed && !tabletop && !this.minimizeMotion.matches) {
      const hit=m.events.findLast(e=>e.slamPower && e.t<=m.tick && m.tick-e.t<=29);
      if(hit) {
        const t=(m.tick-hit.t)/60;
        const shock=studio.shock*hit.slamPower*Math.exp(-8.9*t);
        this.camera.translateY(-.064*shock*Math.cos(49*t));
        this.camera.translateX(.053*shock*Math.sin(57*t));
        this.camera.rotateZ(.022*shock*Math.sin(33*t));
      }
    }
    if(faces)frameFaces(this.camera,faces);
    if (!m.showground && m.showcase == null && pair !== null)
      this.retreat = clearance(this.camera, pair ?? this.actors, dt, this.retreat ?? 0, !!replayEvent, upper,closeHands,controlFrame);
    // A portrait view may back up several metres to fit a prone wrestler.
    // Start the haze beyond the ring action from the final eye position.
    if(this.scene.fog?.isFog) {
      const widest=m.players.reduce((r,p)=>p.eliminated?r:Math.max(r,
        Math.hypot(p.x-this.target.x,p.z-this.target.z)),0);
      this.scene.fog.near=(legacyDepth??this.camera.position.distanceTo(this.target))+widest+.25;
      this.scene.fog.far=this.scene.fog.near+(m.showground?29:this.venueId==="yard"?18:13);
    }
    if(m.version>=39)for(const rope of this.ropes??[]){
      const edge=rope.position.x?"x":"z",plane=rope.position[edge];
      const clear=(this.camera.position[edge]-plane)*(this.target[edge]-plane)>=0;
      rope.visible=rope.loadedEdge || !rope.hideCatch && (clear || !rushLane && showForeground);
    }
    // Resolve occlusion from the final camera, including reverse replays,
    // static broadcasts, recoil, dolly and corner clearance.
    timing?.mark("camera");
    if(this.decoration)arenaSightlines(this,m,tabletop);
    this.drawShadows(this.actors,m,venues[this.venueId],this.deflection,this.decoration);
    timing?.mark("visibility");
    this.renderPresentation(replayEvent,tabletop);
    timing?.mark("submit");
  }
  renderPresentation(replayEvent,tabletop) {
    // An external lab can pose the complete scene for asynchronous shader
    // compilation. This path never commits a presented-frame observation.
    if(this.presentation?.preparing)return;
    const before=this.presentation ? this.presentation.submissions() : this.renderer.info.render.frame;
    if(this.frameMetricsEnabled)this.frameMetrics??=createRenderMetrics(this.renderer);
    else this.resetFrameMetrics();
    const metrics=this.frameMetrics;
    metrics?.begin();
    let owner='arena';
    let completed=false;
    try{
      if (tabletop) {owner='tabletop';tabletop.present(this);}
      else if (this.spectator && this.actors[this.inspect]) {
        owner='portrait';
        this.portrait ??= new Portrait();
        this.portrait.render(this, this.actors[this.inspect], this.inspect ? -1 : 1);
      } else if(this.expose)this.expose(this,!!replayEvent);
      else this.renderer.render(this.scene, this.camera);
      completed=true;
    }finally{metrics?.end(completed);}
    const after=this.presentation ? this.presentation.submissions() : this.renderer.info.render.frame;
    commitCinemaEvidence(this.cinemaEvidence,before,after,owner);
  }
  resetFrameMetrics(){
    this.frameMetrics?.dispose();
    this.frameMetrics=null;
  }
}
