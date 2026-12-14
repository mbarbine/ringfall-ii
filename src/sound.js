// src/sound.js
// Schedule the same transients in local, online and spectator views.
export function toneAt(audioCtx, freq, len = .1, now = audioCtx.currentTime) {
  const o = audioCtx.createOscillator(),
    g = audioCtx.createGain();
  o.frequency.setValueAtTime(freq, now);
  o.frequency.exponentialRampToValueAtTime(
    Math.max(35, freq * 0.35),
    now + len,
  );
  g.gain.setValueAtTime(0.09, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + len);
  o.connect(g).connect(audioCtx.destination);
  o.start(now);
  o.stop(now + len);
}
const sources = new WeakMap();
export function impactAt(audioCtx, throughTable, strike = null, hit = null, now = audioCtx.currentTime) {
  let impactNoise = sources.get(audioCtx);
  if (!impactNoise) {
    impactNoise = audioCtx.createBuffer(
      1,
      Math.ceil(audioCtx.sampleRate * 0.42),
      audioCtx.sampleRate,
    );
    sources.set(audioCtx,impactNoise);
    const samples = impactNoise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const noise = audioCtx.createBufferSource(),
    filter = audioCtx.createBiquadFilter();
  const gain = audioCtx.createGain();
  noise.buffer = impactNoise;
  filter.type = "lowpass";
  const color =
    strike === "block"
      ? 880
      : strike === "punch"
        ? 3150
        : strike === "kick"
          ? 2050
          : throughTable
            ? 4400
            : 1700;
  const length =
    strike === "punch"
      ? 0.105
      : strike === "block"
        ? 0.08
        : strike === "kick"
          ? 0.17
          : 0.38;
  const force = Math.max(0.55, Math.min(1.18, hit?.impulse ?? 1));
  const pitch = hit?.zone === "body" ? 0.74 : hit?.zone === "head" ? 1.16 : 1;
  const timber = ["table", "pallet"].includes(hit?.prop),
    steel = hit?.prop && !timber;
  filter.frequency.setValueAtTime(
    (timber ? 2600 : steel ? 3600 : color) * pitch,
    now,
  );
  if (steel) {
    const clang = audioCtx.createOscillator(),
      ring = audioCtx.createGain();
    clang.type = "triangle";
    clang.frequency.setValueAtTime(hit.prop === "bin" ? 226 : 365, now);
    clang.frequency.exponentialRampToValueAtTime(158, now + 0.16);
    ring.gain.setValueAtTime(0.07, now);
    ring.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    clang.connect(ring).connect(audioCtx.destination);
    clang.start(now);
    clang.stop(now + 0.26);
  }
  filter.frequency.exponentialRampToValueAtTime(180, now + 0.27);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(
    force *
      (strike === "block"
        ? 0.13
        : strike === "punch"
          ? 0.23
          : throughTable
            ? 0.56
            : 0.32),
    now + 0.003,
  );
  gain.gain.exponentialRampToValueAtTime(0.001, now + length);
  noise.connect(filter).connect(gain).connect(audioCtx.destination);
  noise.start(now, ((hit?.n ?? 0) % 13) * 0.0018);
  noise.stop(now + length + 0.01);
  if (strike) {
    const body = audioCtx.createBufferSource(),
      thud = audioCtx.createBiquadFilter(),
      level = audioCtx.createGain();
    body.buffer = impactNoise;
    thud.type = "bandpass";
    thud.frequency.value =
      (strike === "block" ? 295 : hit?.zone === "body" ? 118 : 174) * pitch;
    thud.Q.value = 1.5;
    level.gain.setValueAtTime(0.001, now);
    level.gain.exponentialRampToValueAtTime(0.68 * force, now + 0.008);
    level.gain.exponentialRampToValueAtTime(0.001, now + length);
    body.connect(thud).connect(level).connect(audioCtx.destination);
    body.start(now);
    body.stop(now + length);
    // A fast downward pitch transient separates solid contact from the
    // shorter brush against a raised guard, even on small phone speakers.
    if (strike === "kick" || strike === "punch") {
      const snap = audioCtx.createOscillator(), pressure = audioCtx.createGain();
      const kick = strike === "kick";
      const tail = kick ? .126 : .082;
      snap.type = "triangle";
      snap.frequency.setValueAtTime((kick ? 205 : 327)*pitch,now);
      snap.frequency.exponentialRampToValueAtTime(kick ? 55 : 88, now + tail*.46);
      pressure.gain.setValueAtTime(.001,now);
      pressure.gain.exponentialRampToValueAtTime(force*(kick ? .21 : .154),now+.004);
      pressure.gain.exponentialRampToValueAtTime(.001,now+tail);
      snap.connect(pressure).connect(audioCtx.destination);
      snap.start(now);
      snap.stop(now+tail);
    }
  } else toneAt(audioCtx, throughTable ? 113 : 91, .27, now);
}

// A missed swing has a short airy tail, with no impact transient or bass.
function airAt(ctx, now) {
  const noise = ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
  const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.13),ctx.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
  noise.buffer=buffer;
  filter.type="bandpass";
  filter.frequency.setValueAtTime(1800,now);
  filter.frequency.exponentialRampToValueAtTime(390,now+.115);
  gain.gain.setValueAtTime(.001,now);
  gain.gain.exponentialRampToValueAtTime(.108,now+.026);
  gain.gain.exponentialRampToValueAtTime(.001,now+.126);
  noise.connect(filter).connect(gain).connect(ctx.destination);
  noise.start(now);
}

export function soundEvents(context, fresh, at = context.currentTime) {
  let cheer = false;
  for (const event of fresh) {
    const { type } = event;
    if(type==="release" || type==="slip") {
      airAt(context,at);
      if(type==="release") {
        if(event.branch==="sling")airAt(context,at+.115);
        else toneAt(context,103,.095,at+.023);
      }
    } else if(event.breakfall) {
      impactAt(context,false,"block",{impulse:.48},at);
      impactAt(context,false,"block",{impulse:.29},at+.071);
      cheer=true;
    } else if(type==="clash" || type==="gear-stop") {
      impactAt(context,false,"block",{impulse:.62},at);
      if(type==="gear-stop")toneAt(context,event.prop==="bin"?273:402,.14,at+.027);
    } else if(type==="takeoff" && event.arc) {
      airAt(context,at);
      if(event.arc==="turn")airAt(context,at+.126);
    } else if(type==="gear-throw") {
      airAt(context,at);
    } else if(type==="lift" && (event.pursued || event.aerialCatch)) {
      // Save the heavy impact and cheer until the lift survives a reversal.
      toneAt(context,96,.087,at);
      airAt(context,at+.018);
    } else if(type==="surface"){
      const pitch=event.surface==="yard"?121:event.surface==="underground"?237:84;
      toneAt(context,pitch,.124,at);
      toneAt(context,pitch*.78,.169,at+.053);
    }
    else if (event.type==="miss" || (event.mat && type==="takeoff")) airAt(context,at);
    else if (event.mat && event.outcome==="hit") {
      impactAt(context,false,type==="punch"?"punch":null,event,at);
      if(event.mountFinish) {
        toneAt(context,event.zone==="head"?92:65,.13,at+.018);
        toneAt(context,49,.17,at+.076);
      }
      cheer=true;
    }
    else if (event.move && event.outcome==="hit" && fresh.some(e=>e!==event && e.type==="dive-hit" && e.t===event.t)) continue;
    else if (["fan-ko","fan-out","break","scenery-hit","gear-break","throw","signature","corner-hit","pad-crash","dive-hit"].includes(type)) {
      impactAt(context, type === "break", null, event, at);
      if(event.slamPower) {
        toneAt(context,64,.34,at);
        toneAt(context,43,.42,at+.046);
        toneAt(context,191,.075,at+.087);
      }
      if(type==="throw") {
        // Canvas drop, then the frame resonating below the mat.
        if(event.branch==="drive") {
          toneAt(context,43,.31,at+.011);
          impactAt(context,false,"punch",{impulse:.58},at+.045);
        } else if(event.branch==="sling") {
          airAt(context,at+.039);
          toneAt(context,128,.12,at+.098);
        }
        toneAt(context,77,.19,at+.012);
        toneAt(context,51,.24,at+.094);
        toneAt(context,172,.065,at+.133);
      }
      if(event.prop && type==="break") {
        // The body lands first. Loose hardware and boards chatter after it.
        const wood=event.prop==="table" || event.prop==="pallet";
        toneAt(context,wood?87:316,.09,at+.073);
        toneAt(context,wood?54:172,.13,at+.146);
      }
      cheer = true;
    } else if (type==="parry") {
      impactAt(context,false,"block",event,at);
      airAt(context,at+.025);
      impactAt(context,false,"block",{impulse:.31},at+.068);
    } else if (["punch","kick","block","gear-hit"].includes(type)) {
      impactAt(context, false, type, event, at);
      if(event.outcome==="hit" && event.flight) {
        toneAt(context,event.flight==="trip"?91:event.flight==="crash"?61:109,.143,at+.018);
        if(event.move==="split_boot_kick")impactAt(context,false,"kick",{impulse:.54},at+.046);
        cheer=true;
      } else if(event.outcome==="hit" && event.move?.endsWith("_slap")) {
        const clip=context.createBufferSource(), band=context.createBiquadFilter(), env=context.createGain();
        clip.buffer=sources.get(context);
        band.type="bandpass";
        band.frequency.setValueAtTime(4100,at);
        band.frequency.exponentialRampToValueAtTime(1280,at+.044);
        env.gain.setValueAtTime(.33,at);
        env.gain.exponentialRampToValueAtTime(.001,at+.071);
        clip.connect(band).connect(env).connect(context.destination);
        clip.start(at);clip.stop(at+.08);
      } else if(event.outcome==="hit" && event.move?.endsWith("headbutt")) {
        toneAt(context,162,.089,at+.009);
        toneAt(context,83,.19,at+.042);
        cheer=true;
      } else if(event.outcome==="hit" && /heel_drop|wheel_kick|spinning|jumping_knee/.test(event.move)) {
        airAt(context,at+.013);
        toneAt(context,event.zone==="head"?124:76,.148,at+.037);
      }
      if(event.flurry) {
        toneAt(context,event.zone==="head"?131:71,.14,at+.006);
        toneAt(context,47,.186,at+.041);
        cheer=true;
      }
      if(event.riposte) {
        toneAt(context,event.zone==="head"?185:98,.082,at+.018);
        cheer=true;
      } else if(event.pressure===3) {
        toneAt(context,62,.13,at+.022);
        cheer=true;
      }
    } else if (type === "round") {
      toneAt(context, 780, .45, at);
      toneAt(context, 1040, .25, at + .14);
      cheer = true;
    } else if (type === "count") {
      impactAt(context, false, "block", { impulse:.68 }, at);
      toneAt(context, 188, .085, at);
    } else if(type==="rally") {
      airAt(context,at);
      toneAt(context,147,.12,at+.027);
    } else if (type === "rope" || type === "whip") {
      toneAt(context, type === "rope" ? 132 : 79, .2, at);
      toneAt(context, 239, .11, at + .03);
    } else if (["fan-in","fan-aid","near-fall","elimination","escape","reversal","submission"].includes(type)) cheer = true;
  }
  return cheer;
}
