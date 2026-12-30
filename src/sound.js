// src/sound.js
import {impactProfile} from "./combat-expression.js";
import {groundEventFeedback} from "./ground-move-catalog.js";
import {offerCrowdReaction,selectCrowdReactions,crowdReactionBudget,playCrowdReaction} from "./crowd-life.js";
import {cueOutcome} from "./phase-maturity.js";
// All clients use the same cue clock. No timers or looping sources survive a mute.
const mixes = new WeakMap();
const impactLevels = new WeakMap();
const destinations = new WeakMap();
// A dedicated export context never routes to speakers or the microphone.
export function captureSoundDestination(ctx,destination){
  if(mixes.has(ctx))throw Error("Audio mix already started");
  if(!destination||destination.context!==ctx)throw Error("Invalid capture destination");
  destinations.set(ctx,destination);
}
export function setImpactVolume(ctx,level) {
  if(ctx && Number.isFinite(level))impactLevels.set(ctx,clamp(level,0,1.6));
}
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
// Deliberately small, authored reflections; no convolution, external IRs or timers.
const acoustics = {
  dome:        { floor:[3180, 590, 137], tail:[.048, 1560, .23, .345], crowd:[.087, .69, 1, 2400] },
  turkey_dome: { floor:[3180, 590, 137], tail:[.034, 1840, .19, .24],  crowd:[.070, .52, .88, 2800] },
  yard:        { floor:[1200, 280, 94],  tail:null,                    crowd:[.045, .27, .68, 3400] },
  backstage:   { floor:[3950, 820, 171], tail:[.023, 2400, .29, .26],  crowd:[.130, .32, .52, 1050] },
  underground: { floor:[1700, 460, 118], tail:[.031, 1170, .16, .21],  crowd:[.067, .45, .75, 1780] },
};
const profileFor = venue => Object.hasOwn(acoustics, venue) ? acoustics[venue] : acoustics.dome;
const floorProfiles={canvas:acoustics.dome.floor,concrete:acoustics.backstage.floor,
  yardTurf:acoustics.yard.floor,rubber:acoustics.underground.floor};
const contactFloor=(hit,venue)=>{
  const material=hit?.surfaceImpact?.material??hit?.surface;
  return Object.hasOwn(floorProfiles,material)?floorProfiles[material]:profileFor(venue).floor;
};
const crowdSamples = new WeakMap();
const crowdFile = "/audio/frwf-crowd.ef8d497c5c43.mp3";

function mix(ctx) {
  let bus = mixes.get(ctx);
  if (bus) return bus;
  // Soft-limit overlapping hits without compressor lookahead. Reserve headroom
  // for the separate music and house crowd tracks on both clients.
  const output = ctx.createWaveShaper?.() ?? ctx.createGain();
  if (ctx.createWaveShaper) {
    output.curve = Float32Array.from({length:1025}, (_, i) =>
      .72 * Math.tanh((i / 512 - 1) * 1.55));
  }
  output.connect(destinations.get(ctx)??ctx.destination);
  bus = {output, crowdBudget:crowdReactionBudget(), lastCheer:-Infinity, active:new Set()};
  mixes.set(ctx, bus);
  // Decode the existing house recording once for short, off-centre sections.
  // Never queue an old reaction if the download finishes after its cue.
  if (ctx.decodeAudioData && typeof fetch === "function") {
    let sample = crowdSamples.get(ctx);
    if (!sample) {
      sample = fetch(crowdFile).then(async response =>
        response.ok ? ctx.decodeAudioData(await response.arrayBuffer()) : undefined
      ).catch(() => undefined);
      crowdSamples.set(ctx, sample);
    }
    sample.then(crowd => { if (mixes.get(ctx) === bus) bus.crowd = crowd; });
  }
  return bus;
}

export function muteEffects(ctx) {
  const bus = mixes.get(ctx);
  if (!bus) return;
  // Retire the generation even when an interrupted context refuses to
  // disconnect. One stale source must never strand later scheduled tails.
  mixes.delete(ctx);
  try {bus.output.disconnect();}catch{}
  for (const voice of bus.active) {
    try {voice.stop(ctx.currentTime);}
    catch {try {voice.disconnect();}catch{}}
  }
  bus.active.clear();
}

function position(ctx, pan, impact=false) {
  let out = mix(ctx).output;
  const level=impact && impactLevels.get(ctx);
  if(impact && level!=null && level!==1){
    const volume=ctx.createGain();
    volume.gain.value=level;
    volume.connect(out);
    out=volume;
  }
  if (!ctx.createStereoPanner) return out;
  const panner = ctx.createStereoPanner();
  panner.pan.value = clamp(pan, -.82, .82);
  panner.connect(out);
  return panner;
}

function locationPan(hit) {
  const x = hit?.surfaceImpact?.x ?? hit?.x ?? hit?.edge?.[0] ?? hit?.deck?.[0];
  return Number.isFinite(x) ? clamp(x * .14, -.58, .58) : Math.sin(hit?.axis ?? 0) * .13;
}

function envelope(ctx, out, at, level, length, attack) {
  const gain = ctx.createGain();
  const param = gain.gain;
  param.setValueAtTime(.0001, at);
  param.exponentialRampToValueAtTime(level, at + attack);
  param.exponentialRampToValueAtTime(level * .32, at + attack + (length - attack) * .32);
  param.exponentialRampToValueAtTime(.0001, at + length);
  gain.connect(out);
  return gain;
}

// Disconnecting the bus silences the current graph; stopping its scheduled
// sources also cancels not-yet-started reflections/reactions on mute or seek.
function playSource(ctx, voice, at, end, offset) {
  const active = mix(ctx).active;
  voice.addEventListener?.("ended", () => active.delete(voice), {once:true});
  voice.start(at, offset);
  active.add(voice);
  try {voice.stop(end);}
  catch(error) {
    // An oscillator with a failed stop must not keep playing indefinitely.
    try {voice.disconnect();}catch{}
    try {voice.stop(ctx.currentTime);active.delete(voice);}catch{}
    throw error;
  }
}

function resonance(ctx, out, at, start, end, level, length, shape = "sine") {
  const voice = ctx.createOscillator();
  voice.type = shape;
  voice.frequency.setValueAtTime(start, at);
  voice.frequency.exponentialRampToValueAtTime(end, at + length * .36);
  voice.connect(envelope(ctx, out, at, level, length, .0025));
  playSource(ctx, voice, at, at + length);
}

export function toneAt(ctx, freq, len = .1, now = ctx.currentTime) {
  resonance(ctx, mix(ctx).output, now, freq, Math.max(35, freq * .35), .09, len);
}

function noiseBuffer(ctx) {
  const bus = mix(ctx);
  if (bus.noise) return bus.noise;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .85), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  // Vary the slice by event serial so rewinding reproduces the same contact.
  let seed = 32841;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 2147483648 - 1;
  }
  bus.noise = buffer;
  return buffer;
}

function burst(ctx, out, at, start, end, level, length, seed, attack = .002, band = false) {
  const noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
  noise.buffer = noiseBuffer(ctx);
  filter.type = band ? "bandpass" : "lowpass";
  filter.frequency.setValueAtTime(start, at);
  filter.frequency.exponentialRampToValueAtTime(end, at + length * .72);
  noise.connect(filter).connect(envelope(ctx, out, at, level, length, attack));
  playSource(ctx, noise, at, at + length, (Math.abs(seed * 19) % 79) * .004);
}

function hardware(ctx, out, at, prop, broken, seed) {
  const wood = prop === "table" || prop === "pallet";
  const base = prop === "bin" ? 222 : prop === "steps" ? 281 : 375;
  burst(ctx, out, at, wood ? 3400 : 5800, 660, broken ? .46 : .24, .138, seed);
  if (wood) {
    resonance(ctx, out, at + .009, 249, 151, .158, .138, "triangle");
  } else {
    // The inharmonic partial decays first, leaving the shell ringing.
    resonance(ctx, out, at, base, base * .945, .095, .39);
    resonance(ctx, out, at + .002, base * 2.71, base * 2.6, .05, .157);
  }
  if (!broken) return;
  for (const [i, delay] of [.039, .101, .173].entries()) {
    burst(ctx, out, at + delay, wood ? 2480 : 4320, 510, .31 / (i + 1), .082, seed + i + 1);
    resonance(ctx, out, at + delay, wood ? 161 : base, wood ? 93 : .79 * base, .083 / (i + 1), .116);
  }
}

// Fixture contacts are identified by authoritative events, not guessed from
// the fighters' poses. Keep them off the canvas sound used for a real fall.
const fixtureMaterials = Object.freeze({
  rail: {crack:4680, cutoff:930, base:359, partial:2.53, tail:.225, scatter:3950},
  steps: {crack:3930, cutoff:620, base:159, partial:2.74, tail:.35, scatter:2510},
  cabinet: {crack:2190, cutoff:390, base:131, partial:1.49, tail:.124, scatter:1590},
  lamp: {crack:6830, cutoff:1920, base:627, partial:2.31, tail:.164, scatter:5830},
});
function observedFixtureCrash(ctx, event, at) {
  const name=event.prop;
  const material=typeof name!=="string"?null:
    /^lamp(?:Left|Right)$/.test(name)?fixtureMaterials.lamp:
    /^speaker(?:Left|Right)$/.test(name)?fixtureMaterials.cabinet:
    (name==="rail"||name==="steps")?fixtureMaterials[name]:null;
  if(!material)return false;
  const out=position(ctx,locationPan(event),true);
  const {crack,cutoff,base,partial,tail,scatter}=material;
  const seed=event.n??0, power=clamp(event.impulse??1,.45,1.4) * (event.type==="break"?1:.75);
  burst(ctx,out,at,crack,cutoff,.32*power,.095,seed);
  resonance(ctx,out,at+.004,base,base*.86,.132*power,tail);
  resonance(ctx,out,at+.008,base*partial,base*partial*.95,.058*power,tail*.59);
  if(event.type==="break") {
    burst(ctx,out,at+.037,scatter,cutoff,.147*power,.109,seed+1);
    burst(ctx,out,at+.091,scatter*.82,cutoff*.82,.08*power,.079,seed+2);
  }
  return true;
}

export function impactAt(ctx, throughTable, strike = null, hit = null, now = ctx.currentTime, venue) {
  const pan = locationPan(hit), out = position(ctx, pan,true);
  const seed = hit?.n ?? 0;
  const force = clamp(hit?.surfaceImpact?.force ?? hit?.impulse ?? 1, .29, 1.6);
  const pitch = (hit?.zone === "body" ? .81 : hit?.zone === "head" ? 1.12 : 1)
    * (.965 + seed % 8 * .01);
  if (throughTable || hit?.prop) hardware(ctx, out, now, hit?.prop ?? "table", throughTable, seed);
  // Fracture and final weight transfer are separate simulation events. The
  // board can give way several ticks before the actual landing.
  if (hit?.type === "break" || hit?.type === "gear-break") return;
  if (strike === "block") {
    burst(ctx, out, now, 1600, 410, .22 * force, .092, seed);
    resonance(ctx, out, now, 275, 154, .13 * force, .082, "triangle");
    return;
  }
  if (strike) {
    const kick = strike === "kick", palm = /slap|smack|palm/.test(hit?.move??"");
    const power = (.32 + .68 * force) * (kick ? 1.16 : 1);
    const body = hit?.zone === "body";
    const grounded=hit?.mat===true;
    const timbre=impactProfile(hit??{});
    // The family profile subsumes the earlier palm multiplier.
    const palmColor=palm && timbre.crack===1?1.13:1;
    burst(ctx, out, now, (palm ? 5300 : kick ? 2640 : 3360) * pitch*palmColor*timbre.crack, grounded?430:520,
      (palm ? .55 : .37) * power, (kick ? .127 : .088)*timbre.tail, seed);
    burst(ctx, out, now + .004, 370 * pitch, 139, .84 * power*timbre.low, (body ? .186 : .123)*timbre.tail, seed + 4, .005, true);
    resonance(ctx, out, now + .001, (kick ? 211 : 305) * pitch,
      body ? 65 : kick ? 81 : 99, (palm ? .157 : .245) * power, kick || body ? .163 : .102, "triangle");
    if (hit?.zone === "leg") burst(ctx, out, now + .023, 1120, 390, .23, .115, seed + 8, .008, true);
    // A grounded strike transfers a short, quiet response into the receiving surface.
    if(grounded){
      const [attack,,fundamental]=contactFloor(hit,venue);
      resonance(ctx,out,now+.014,fundamental,Math.max(42,fundamental*.57),.082*power,.105,"triangle");
      burst(ctx,out,now+.019,attack*.56,370,.078*power,.069,seed+11,.008,true);
    }
    return;
  }
  const drive = hit?.branch === "drive";
  const weight = clamp(hit?.surfaceImpact?.force ?? hit?.slamPower ?? hit?.deck?.[2] ?? force, .45, 1.75);
  const power = .42 + weight * .48;
  const profile = profileFor(venue);
  const [attack, body, fundamental] = contactFloor(hit,venue);
  // Make the landing recognizable even without the camera. Pitch stays in
  // the effects mix: no retiming the match or playing slowed crowd samples.
  const signature = hit?.type==="signature" || hit?.type==="team-finish";
  const aerial = hit?.type==="dive-hit" || hit?.type==="corner-hit";
  const weightColor = drive ? .88 : aerial ? 1.13 : signature ? .94 : 1;
  const ground=groundEventFeedback(hit),crack=ground?.crack??1,low=ground?.low??1,tail=ground?.tail??1;
  // Surface crack and torso transients carry the hit on small speakers. The
  // deck and frame settle later and lower as landing weight increases.
  burst(ctx, out, now, attack*weightColor*crack, 340, .53 * power, .165*tail, seed);
  resonance(ctx, out, now, 242, 118, .227 * power, .166, "triangle");
  burst(ctx, out, now + .006, body*weightColor, 129, .99 * power*low, .32*tail, seed + 3, .006, true);
  resonance(ctx, out, now + .007, drive ? fundamental * (115 / 137) : fundamental, 78 - 17 * weight,
    .392 * power, .245 + .103 * weight);
  // A single additional accent at most. A drive settles into the deck;
  // aerials have a short cloth slap; a signature gets a second body weight.
  // These are quieter than the primary contact and keep the volume bus.
  if(drive)resonance(ctx,out,now+.033,fundamental*.68,48,.15*power,.22);
  else if(aerial)burst(ctx,out,now+.018,attack*1.22,520,.15*power,.077,seed+15);
  else if(signature)resonance(ctx,out,now+.039,fundamental*.84,57,.12*power,.18,"triangle");
  if ((hit?.deck || drive) && fundamental === 137) {
    resonance(ctx, out, now + .049, 101, 71, .156 * power, .318, "triangle");
    burst(ctx, out, now + .091, 1340, 311, .239 * power, .138, seed + 9);
  }
  // A quieter far-side reflection widens the tail without delaying contact.
  if (profile.tail) {
    const [delay, cutoff, level, duration] = profile.tail;
    burst(ctx, position(ctx, pan > 0 ? -.57 : .57, true), now + delay,
      cutoff, 251, level * power, duration, seed + 13, .015);
  }
}

// A missed swing has an airy tail, with no impact transient or bass.
function airAt(ctx, now, event) {
  burst(ctx, position(ctx, locationPan(event)), now, 1800, 390, .137, .126, event?.n ?? 0, .026, true);
}

// An unaided miss has a solo canvas thud, not a completed slam or cheer.
function missedLandingAt(ctx, event, at, venue) {
  airAt(ctx, at, event);
  const out = position(ctx, locationPan(event), true);
  const [attack, , fundamental] = profileFor(venue).floor;
  burst(ctx, out, at + .012, attack * (1230 / 3180), 290, .19, .13, event.n ?? 0);
  resonance(ctx, out, at + .014, fundamental * (142 / 137), 62, .18, .19, "triangle");
}

function ropeAt(ctx, event, at) {
  const out = position(ctx, locationPan(event));
  burst(ctx, out, at, 1430, 440, .23, .113, event.n ?? 0);
  resonance(ctx, out, at + .006, event.type === "whip" ? 92 : 138, 86, .093, .29, "triangle");
  resonance(ctx, out, at + .027, 256, 224, .046, .182);
}

// The local cinematic host supplies camera-relative cues from a presented
// frame. These share the same cancellation bus as impacts and crowd voices.
export function arenaCue(ctx,cue,venue){
  if(!["step","exhale","finish"].includes(cue.type)||
    ![cue.pan,cue.level,cue.seed].every(Number.isFinite)||cue.level<=0||
    cue.type==="step"&&!(Number.isFinite(cue.speed)&&cue.speed>0))return;
  const at=ctx.currentTime,out=position(ctx,cue.pan),gain=clamp(cue.level,.02,1);
  const variation=.96+Math.abs(cue.seed%9)*.01;
  if(cue.type==="step"){
    const [high,low,fundamental]=contactFloor(cue,venue);
    const load=clamp(cue.speed/4,.24,1)*gain;
    burst(ctx,out,at,high*.78*variation,low,.064*load,.066,cue.seed);
    resonance(ctx,out,at+.005,fundamental*variation,fundamental*.53,.043*load,.094);
  }else if(cue.type==="exhale"){
    burst(ctx,out,at,1140*variation,510,.075*gain,.195,cue.seed,.034,true);
    burst(ctx,out,at+.037,2140,1060*variation,.035*gain,.138,cue.seed+3,.027,true);
  }else{
    for(const offset of [0,.19,.39]){
      burst(ctx,out,at+offset,4240,830,.084*gain,.038,cue.seed+offset*100);
      resonance(ctx,out,at+offset,784,780,.117*gain,.62);
      resonance(ctx,out,at+offset,2091,2086,.041*gain,.37);
    }
  }
}

function reportSources(context,onCue,event,at,before){
  const count=(mixes.get(context)?.active.size??0)-before;
  if(count>0)onCue(event.n,at,count);
}

export function soundEvents(context, fresh, at = context.currentTime, venue, onCue) {
  let cheer = false;
  const reactions=[];
  let firstTick=Infinity;
  for(const event of fresh)if(Number.isSafeInteger(event.t))firstTick=Math.min(firstTick,event.t);
  for (const event of fresh) {
    const { type } = event;
    // An ownership repair is administrative, not a wrestling move.
    if(event.pairRecovery)continue;
    // Count voices actually admitted to the graph, before audience mixing.
    // An event or caption alone is not evidence that a cue was scheduled.
    const before=onCue?(mixes.get(context)?.active.size??0):0;
    // When a frame catches up, don't collapse a prop fracture, release and
    // landing into one sound. Cap the spacing to avoid a queued audio lag.
    const cueAt=Number.isSafeInteger(event.t)?at+Math.min(.034,(event.t-firstTick)*.008):at;
    if (event.outcome === "miss" && type !== "dive-miss" && type !== "miss") {
      airAt(context, cueAt, event);
      if(onCue)reportSources(context,onCue,event,cueAt,before);
      continue;
    }
    // Prevent an aerial's paired hit from doubling its landing. Other pairs
    // can still connect on the same tick in a tag or four-way match.
    if (event.move && event.outcome === "hit" && fresh.some(e =>
      e !== event && e.type === "dive-hit" && e.t === event.t &&
      e.slot === event.slot && e.target === event.target)) continue;
    const outcome=cueOutcome(event)??cueOutcome(event.contact??{});
    const response = outcome==="miss" || outcome==="block" && type!=="parry" ? 0 : ["signature", "dive-hit", "near-fall", "submission", "team-finish"].includes(type)
      ? 1 : type === "throw" || type === "break" ? .84 : event.riposte || event.flurry ||
        type === "reversal" || type === "rope-save" ? .68 : type === "count" ? .38 :
          event.outcome === "hit" ? clamp((event.impulse ?? .6) * .52, .17, .63) : 0;
    offerCrowdReaction(reactions,event,cueAt,response);
    if(type==="release" || type==="slip") {
      airAt(context,cueAt,event);
      if(type==="release") {
        if(event.branch==="sling")airAt(context,cueAt+.115,event);
        else toneAt(context,103,.095,cueAt+.023);
      }
    } else if(event.breakfall) {
      impactAt(context,false,"block",{impulse:.48},cueAt);
      impactAt(context,false,"block",{impulse:.29},cueAt+.071);
      cheer=true;
    } else if(type==="clash" || type==="grip-contest" || type==="gear-stop") {
      impactAt(context,false,"block",{...event,impulse:.62},cueAt);
    } else if(type==="ledge-counter" || type==="ledge-check"){
      impactAt(context,false,"block",{...event,impulse:type==="ledge-counter"?.79:.63},cueAt);
      cheer=true;
    } else if(type==="land-support" || type==="land-floor"){
      const out=position(context,locationPan(event));
      if(type==="land-floor" || event.prop==="wall")resonance(context,out,cueAt,112,62,.094,.135);
      else hardware(context,out,cueAt,event.prop==="tree"?"pallet":event.prop,false,event.n??0);
    } else if(type==="takeoff" || type==="transfer") {
      airAt(context,cueAt,event);
      if(event.arc==="turn")airAt(context,cueAt+.126,event);
    } else if(type==="gear-throw") {
      airAt(context,cueAt,event);
    } else if(type==="lift" && (event.pursued || event.aerialCatch)) {
      // Save the heavy impact and cheer until the lift survives a reversal.
      toneAt(context,96,.087,cueAt);
      airAt(context,cueAt+.018,event);
    } else if(type==="surface"){
      if (event.surface === "yard" || event.surface === "underground") {
        const out = position(context, locationPan(event));
        hardware(context, out, cueAt, event.surface === "yard" ? "pallet" : "rail", false, event.n ?? 0);
      } else ropeAt(context, event, cueAt);
    }
    else if (type==="miss") airAt(context,cueAt,event);
    else if (type==="dive-miss") missedLandingAt(context,event,cueAt,venue);
    else if(type==="fall-land") impactAt(context,false,null,event,cueAt,venue);
    else if(type==="gear-clang" || type==="gear-set" || type==="gear-drop") {
      impactAt(context,false,"block",{...event,impulse:type==="gear-clang"?.67:.27},cueAt);
    }
    else if (event.mat && event.outcome==="hit") {
      impactAt(context,false,["punch","kick"].includes(type)?type:null,event,cueAt,venue);
      if(event.mountFinish) {
        toneAt(context,event.zone==="head"?92:65,.13,cueAt+.018);
        toneAt(context,49,.17,cueAt+.076);
      }
      cheer=true;
    }
    else if (["fan-ko","fan-out","break","scenery-hit","gear-break","throw","signature","corner-hit","pad-crash","dive-hit"].includes(type)) {
      const breaking = type === "break" || type === "gear-break";
      const fixture = (type==="scenery-hit" || type==="break") && observedFixtureCrash(context,event,cueAt);
      if(!fixture)impactAt(context, breaking, null, type === "gear-break" && !event.prop ?
        {...event, prop:"chair"} : event, cueAt, venue);
      if (event.branch === "sling") airAt(context, cueAt + .039, event);
      cheer = true;
    } else if (type==="parry") {
      impactAt(context,false,"block",event,cueAt);
      airAt(context,cueAt+.025,event);
      impactAt(context,false,"block",{impulse:.31},cueAt+.068);
    } else if (type==="reversal") {
      // A control change gets a short cloth/grip cue, not a fake impact.
      const out=position(context,locationPan(event));
      burst(context,out,cueAt,2420,740,.19,.108,event.n??0,.006,true);
      resonance(context,out,cueAt+.012,136,183,.084,.109,"triangle");
      burst(context,out,cueAt+.039,1280,530,.086,.074,(event.n??0)+3,.007,true);
    } else if (["punch","kick","block","gear-hit"].includes(type)) {
      impactAt(context,false,event.outcome==="block"?"block":type,event,cueAt,venue);
      if(event.outcome==="hit" && event.flight) {
        toneAt(context,event.flight==="trip"?91:event.flight==="crash"?61:109,.143,cueAt+.018);
        if(event.move==="split_boot_kick")impactAt(context,false,"kick",{impulse:.54},cueAt+.046);
        cheer=true;
      } else if(event.outcome==="hit" && event.move?.endsWith("headbutt")) {
        toneAt(context,162,.089,cueAt+.009);
        toneAt(context,83,.19,cueAt+.042);
        cheer=true;
      } else if(event.outcome==="hit" && /heel_drop|wheel_kick|spinning|jumping_knee/.test(event.move)) {
        airAt(context,cueAt+.013,event);
        toneAt(context,event.zone==="head"?124:76,.148,cueAt+.037);
      }
      if(event.flurry && event.outcome==="hit") {
        toneAt(context,event.zone==="head"?131:71,.14,cueAt+.006);
        toneAt(context,47,.186,cueAt+.041);
        cheer=true;
      }
      if(event.riposte) {
        toneAt(context,event.zone==="head"?185:98,.082,cueAt+.018);
        cheer=true;
      } else if(event.pressure===3) {
        toneAt(context,62,.13,cueAt+.022);
        cheer=true;
      }
    } else if (type === "round") {
      const out = mix(context).output;
      resonance(context, out, cueAt, 780, 775, .128, .69, "triangle");
      resonance(context, out, cueAt + .14, 1040, 1032, .084, .45);
      cheer = true;
    } else if (type === "count") {
      const out = position(context, locationPan(event));
      burst(context, out, cueAt, 3950, 710, .44, .081, event.n ?? 0);
      resonance(context, out, cueAt + .002, 202, 94, .143, .124, "triangle");
    } else if(type==="rally") {
      airAt(context,cueAt,event);
      toneAt(context,147,.12,cueAt+.027);
    } else if (type === "rope" || type === "whip") {
      ropeAt(context, event, cueAt);
    } else if (["fan-in","fan-aid","near-fall","elimination","escape","reversal","submission","rope-save","pin-save"].includes(type)) cheer = true;
    if(onCue)reportSources(context,onCue,event,cueAt,before);
  }
  for(const row of selectCrowdReactions(reactions))
    playCrowdReaction(context,mix(context),row,profileFor(venue).crowd,{position,envelope,playSource});
  // A pair of contacts can arrive in consecutive updates. Let the house
  // recording breathe instead of seeking back to its fade-in on every hit.
  if (!cheer) return false;
  const bus = mix(context);
  if (at >= bus.lastCheer && at - bus.lastCheer < .62) return false;
  bus.lastCheer = at;
  return true;
}
