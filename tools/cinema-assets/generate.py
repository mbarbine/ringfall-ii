#!/usr/bin/env python3
# tools/cinema-assets/generate.py
# Procedural cinema-asset pipeline for FRWF2 (Ringfall 0.8 "Cinema").
# Pure Python stdlib: every asset is a deterministic function of its recipe
# (seeded LCG), so the same recipe always produces the same bytes. Generated
# binaries are STAGED, never committed through the API (1 MB ceiling):
# run this in a full checkout, review the manifest, then copy the staged
# files into public/cinema/... and commit with git.
import json, math, os, struct, sys, wave, zlib, hashlib

SEED = 20261218

class Lcg:
    def __init__(self, seed): self.s = seed & 0xFFFFFFFF
    def next(self):
        self.s = (1664525 * self.s + 1013904223) & 0xFFFFFFFF
        return self.s / 4294967296.0

def png(path, w, h, rgba):
    # rgba: bytes of w*h*4
    raw = b""
    stride = w * 4
    for y in range(h):
        raw += b"\x00" + rgba[y * stride:(y + 1) * stride]
    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    blob = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) +
            chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))
    open(path, "wb").write(blob)
    return len(blob)

def gradient_plate(w, h, top, mid, low, glow=None, grain=0.05, seed=SEED):
    rng = Lcg(seed)
    px = bytearray(w * h * 4)
    for y in range(h):
        v = y / max(1, h - 1)
        c = [0, 0, 0]
        for i in range(3):
            c[i] = (top[i] * (1 - v) + mid[i] * v) if v < 0.55 else \
                   (mid[i] * (1 - (v - 0.55) / 0.45) + low[i] * ((v - 0.55) / 0.45))
        for x in range(w):
            g = 1.0
            if glow:
                gx, gy, gr, gc = glow
                d = math.hypot((x / w - gx), (y / h - gy) * 1.6)
                g = max(0.0, 1.0 - d / gr)
                boost = [gc[i] * g * g for i in range(3)]
            else:
                boost = [0, 0, 0]
            n = (rng.next() - 0.5) * grain
            o = (y * w + x) * 4
            for i in range(3):
                px[o + i] = max(0, min(255, int((c[i] + boost[i]) * (1 + n))))
            px[o + 3] = 255
    return bytes(px)

def vignette_plate(s=512):
    px = bytearray(s * s * 4)
    for y in range(s):
        for x in range(s):
            d = math.hypot(x / s - 0.5, y / s - 0.5) * 2
            a = max(0.0, min(1.0, (d - 0.55) / 0.75)) ** 1.6
            o = (y * s + x) * 4
            px[o:o + 4] = bytes((10, 8, 12, int(235 * a)))
    return bytes(px)

def dust_sheet(s=512, cells=4, seed=SEED + 7):
    rng = Lcg(seed)
    px = bytearray(s * s * 4)
    cell = s // cells
    for cy in range(cells):
        for cx in range(cells):
            cxp, cyp = cx * cell + cell // 2, cy * cell + cell // 2
            rad = cell * (0.18 + 0.2 * rng.next())
            peak = 90 + int(140 * rng.next())
            for y in range(cy * cell, (cy + 1) * cell):
                for x in range(cx * cell, (cx + 1) * cell):
                    d = math.hypot(x - cxp, y - cyp) / rad
                    if d < 1.5:
                        a = int(peak * max(0.0, 1 - d / 1.5) ** 2)
                        o = (y * s + x) * 4
                        if a > px[o + 3]:
                            px[o:o + 4] = bytes((235, 228, 210, a))
    return bytes(px)

def grime_texture(s=512, seed=SEED + 13):
    rng = Lcg(seed)
    grid = [[rng.next() for _ in range(33)] for _ in range(33)]
    px = bytearray(s * s * 4)
    for y in range(s):
        for x in range(s):
            gx, gy = x / s * 32, y / s * 32
            ix, iy = int(gx), int(gy)
            fx, fy = gx - ix, gy - iy
            sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
            v = (grid[iy][ix] * (1 - sx) * (1 - sy) + grid[iy][ix + 1] * sx * (1 - sy) +
                 grid[iy + 1][ix] * (1 - sx) * sy + grid[iy + 1][ix + 1] * sx * sy)
            streak = 0.92 + 0.08 * math.sin(x * 0.11 + v * 9.0)
            tone = int(255 * (0.25 + 0.75 * v) * streak)
            o = (y * s + x) * 4
            px[o:o + 4] = bytes((tone, tone, tone, 255))
    return bytes(px)

def wav(path, samples, rate=22050):
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes(b"".join(struct.pack("<h", max(-32767, min(32767, int(s * 32767)))) for s in samples))
    return os.path.getsize(path)

def sting_thump(seed=SEED):
    rng, out, rate = Lcg(seed + 1), [], 22050
    for i in range(int(rate * 0.35)):
        t = i / rate
        env = math.exp(-t * 16)
        out.append(env * (0.9 * math.sin(2 * math.pi * 55 * t) + 0.35 * math.sin(2 * math.pi * 110 * t)
                          + 0.3 * (rng.next() * 2 - 1) * math.exp(-t * 90)))
    return out

def sting_slap(seed=SEED):
    rng, out, rate = Lcg(seed + 2), [], 22050
    prev = 0.0
    for i in range(int(rate * 0.18)):
        t = i / rate
        white = rng.next() * 2 - 1
        hp = white - prev; prev = white
        out.append(hp * 0.8 * math.exp(-t * 42) + 0.25 * math.sin(2 * math.pi * 190 * t) * math.exp(-t * 30))
    return out

def sting_crowd(seed=SEED):
    rng, out, rate = Lcg(seed + 3), [], 22050
    lp = 0.0
    for i in range(int(rate * 1.8)):
        t = i / rate
        arc = math.sin(math.pi * min(1.0, t / 1.8)) ** 1.5
        lp += 0.08 * ((rng.next() * 2 - 1) - lp)
        out.append(lp * 1.9 * arc)
    return out

def sting_twang(seed=SEED):
    out, rate = [], 22050
    for i in range(int(rate * 0.5)):
        t = i / rate
        env = math.exp(-t * 7)
        wob = 1 + 0.004 * math.sin(2 * math.pi * 26 * t) * env
        out.append(env * (0.55 * math.sin(2 * math.pi * 196 * t * wob) +
                          0.3 * math.sin(2 * math.pi * 392 * t * wob) +
                          0.15 * math.sin(2 * math.pi * 588 * t * wob)))
    return out

RECIPES = [
    ("plates/venue-yard-dusk.png", "Venue lighting plate — backyard yard at dusk; warm horizon under indigo. Backdrop/grade reference for the yard venue.",
     "public/cinema/plates/venue-yard-dusk.png", 200_000,
     lambda p: png(p, 640, 360, gradient_plate(640, 360, (38, 32, 64), (196, 102, 44), (24, 18, 20), glow=(0.5, 0.62, 0.55, (70, 36, 8))))),
    ("plates/venue-underground-sodium.png", "Venue lighting plate — underground warehouse under sodium lamps; teal-brown gloom, hot centre glow.",
     "public/cinema/plates/venue-underground-sodium.png", 200_000,
     lambda p: png(p, 640, 360, gradient_plate(640, 360, (16, 22, 22), (74, 58, 34), (10, 10, 10), glow=(0.5, 0.45, 0.5, (120, 74, 16)), seed=SEED + 21))),
    ("plates/venue-dome-neutral.png", "Venue lighting plate — dome broadcast neutral; cool grey-blue reference for hard-cam grading.",
     "public/cinema/plates/venue-dome-neutral.png", 200_000,
     lambda p: png(p, 640, 360, gradient_plate(640, 360, (52, 62, 84), (96, 108, 128), (30, 34, 44), seed=SEED + 22))),
    ("plates/portrait-vignette.png", "RGBA vignette plate for portrait/close-up framing and highlight cards; transparent centre, grungy dark falloff.",
     "public/cinema/plates/portrait-vignette.png", 120_000,
     lambda p: png(p, 512, 512, vignette_plate())),
    ("sprites/crowd-dust-sheet.png", "4x4 soft-particle sprite sheet (dust motes / crowd atmosphere) for instanced atmosphere in venue air.",
     "public/cinema/sprites/crowd-dust-sheet.png", 160_000,
     lambda p: png(p, 512, 512, dust_sheet())),
    ("textures/mat-grime.png", "Tiling value-noise grime/scuff texture (greyscale, use as roughness/overlay) — backyard mat wear, sweat-darkened canvas.",
     "public/cinema/textures/mat-grime.png", 300_000,
     lambda p: png(p, 512, 512, grime_texture())),
    ("audio/sting-impact-thump.wav", "Impact stinger — low thump (55 Hz body + noise click) for heavy slams; layer under existing impact audio.",
     "public/cinema/audio/sting-impact-thump.wav", 60_000, lambda p: wav(p, sting_thump())),
    ("audio/sting-impact-slap.wav", "Impact stinger — sharp slap transient for clean strikes.",
     "public/cinema/audio/sting-impact-slap.wav", 40_000, lambda p: wav(p, sting_slap())),
    ("audio/sting-crowd-swell.wav", "Crowd swell bed (1.8 s filtered-noise arc) for finishes and near-falls; loop/crossfade under crowd track.",
     "public/cinema/audio/sting-crowd-swell.wav", 120_000, lambda p: wav(p, sting_crowd())),
    ("audio/sting-rope-twang.wav", "Rope twang (decaying 196 Hz harmonic stack with pitch wobble) for rope rebounds and Irish-whip returns.",
     "public/cinema/audio/sting-rope-twang.wav", 60_000, lambda p: wav(p, sting_twang())),
]

def main(outdir):
    os.makedirs(outdir, exist_ok=True)
    manifest = []
    for rel, purpose, target, budget, make in RECIPES:
        dest = os.path.join(outdir, rel)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        size = make(dest)
        digest = hashlib.sha256(open(dest, "rb").read()).hexdigest()
        manifest.append({"name": os.path.basename(rel), "staged": rel, "target": target,
                         "purpose": purpose, "bytes": size, "budget_bytes": budget,
                         "within_budget": size <= budget, "sha256": digest,
                         "recipe": "tools/cinema-assets/generate.py (seeded, deterministic)"})
        print(f"{rel}: {size} bytes (budget {budget}) {'OK' if size <= budget else 'OVER'}")
    with open(os.path.join(outdir, "ASSET-MANIFEST.json"), "w") as f:
        json.dump({"generated_by": "tools/cinema-assets/generate.py", "seed": SEED,
                   "note": "Staged binaries: copy into the target paths in a full checkout and commit with git. Do not push through the API (1 MB ceiling).",
                   "assets": manifest}, f, indent=1)
    print("manifest written:", len(manifest), "assets")

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "assets")
