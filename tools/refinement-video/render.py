# tools/refinement-video/render.py — Render the same candidate coordinates used by downstream exports.
"""Offline evidence viewer and silent source-to-candidate comparison video."""
from __future__ import annotations

import base64
import json
import math
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from integrity import contained, load_json, require_live, write_json
from video import decode_frames, probe

COLORS = [(88, 221, 223), (255, 191, 112)]
WIDTH, HEIGHT, VIDEO_FPS = 1280, 720, 30


def _font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    family = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    try:
        return ImageFont.truetype(family, size)
    except OSError:
        return ImageFont.load_default(size=size)


def _source_map(reference: Path) -> dict[str, str | None]:
    rows = {row["id"]: row for row in load_json(reference / "manifest.json")["clips"]}
    result = {}
    for key, item in rows.items():
        current, seen = item, set()
        while current.get("parent") and current["id"] not in seen:
            seen.add(current["id"])
            current = rows[current["parent"]]
        result[key] = current["id"] if item["kind"] != "synthetic_mirror" else None
    return result


def build_bundle(reference: Path, motion: Path, video: Path) -> dict:
    manifest = load_json(motion / "manifest.json")
    require_live(manifest["expires_at"])
    intake = load_json(video / "summary.json")
    original = load_json(reference / "manifest.json")
    deadlines = [manifest["expires_at"], intake["expires_at"], original["private_raw_reference_delete_no_later_than_utc"]]
    if len(set(deadlines)) != 1:
        raise ValueError("Review sources have different evidence lifetimes.")
    for deadline in deadlines:
        require_live(deadline)
    digests = [manifest["source_sha256"], intake["source_sha256"], original["source"]["sha256"]]
    if len(set(digests)) != 1:
        raise ValueError("Review sources refer to different input media.")
    intake["coverage"] = intake["pose_coverage"]
    for clip in intake["clips"].values():
        for camera in clip["cameras"].values():
            camera["embedded"] = "data:video/mp4;base64," + base64.b64encode(contained(video, camera["video"]).read_bytes()).decode()
    clips = [load_json(contained(motion, item["clip_path"])) for item in manifest["clips"]]
    return {"schema": "frwf2.motion-review.v2", "clips": clips, "video": intake,
            "baseline_revision": manifest["baseline_revision"], "source_map": _source_map(reference),
            "expires_at": manifest["expires_at"], "training_eligible": False,
            "source_fidelity_validated": False, "native_render_validated": False}


def _project(p: np.ndarray, center: np.ndarray, scale: float, yaw: float = -.44) -> tuple[float, float, float]:
    x, y, z = p - center
    rx = x * math.cos(yaw) - z * math.sin(yaw)
    rz = x * math.sin(yaw) + z * math.cos(yaw)
    return 895 + rx * scale, 455 - (y + .5) * math.cos(.35) * scale + rz * math.sin(.35) * scale, rz


def _bounds(clip: dict) -> tuple[np.ndarray, float]:
    xyz = np.array([[actor["xyz"] for actor in row["actors"]] for row in clip["frames"]])
    minimum, maximum = xyz.min(axis=(0, 1, 2)), xyz.max(axis=(0, 1, 2))
    center = (minimum + maximum) / 2
    center[1] = .9
    span = max(3.0, maximum[0] - minimum[0] + .7, maximum[2] - minimum[2] + .7)
    return center, min(185, 620 / span)


def render_frame(clip: dict, index: int, cycle: int, source_image: Image.Image | None,
                 source_info: dict | None, center: np.ndarray, scale: float) -> Image.Image:
    frame, evaluation = clip["frames"][index], clip["evaluation"]
    image = Image.new("RGB", (WIDTH, HEIGHT), (9, 16, 28))
    d = ImageDraw.Draw(image)
    d.text((30, 18), "FRWF2   /   MOTION LAB", fill=COLORS[0], font=_font(16, True))
    title = f"{clip['id']}  {clip['label'].replace('→', '/') }"
    d.text((30, 46), title[:90], fill=(238, 246, 255), font=_font(22, True))
    d.text((30, 80), "SOURCE VIDEO  >  FIXED WRESTLER RIG  >  COMPLETE MOTION CANDIDATE", fill=(151, 173, 199), font=_font(12))
    d.rounded_rectangle((22, 115, 494, 442), radius=12, fill=(17, 28, 44), outline=(43, 62, 85), width=1)
    d.text((40, 128), "SOURCE / ANNOTATION-GUIDED FOCUS", fill=(207, 222, 239), font=_font(13, True))
    observed = frame.get("source_frame") is not None and source_info is not None
    if source_image is not None:
        tile = source_image.resize((448, 252), Image.Resampling.LANCZOS)
        if not observed:
            tile = Image.blend(tile, Image.new("RGB", tile.size, (9, 15, 25)), .65)
        image.paste(tile, (34, 157))
    else:
        d.rectangle((34, 157, 482, 409), fill=(12, 20, 33))
    d.text((40, 416), (f"Source frame {frame['source_frame']} · {frame['source_time_s']:.3f} s" if observed else "No matching observed frame · generated motion"),
           fill=COLORS[0] if observed else (202, 179, 255), font=_font(12))
    d.text((40, 468), "WRESTLER SCALE / FIXED THROUGHOUT", fill=(179, 198, 219), font=_font(12, True))
    for a, (name, rig) in enumerate(clip["rigs"].items()):
        d.text((40, 497 + a * 25), f"{name} · {rig['profile_id'].upper()}   {rig['standing_height_m']:.4f} m", fill=COLORS[a % 2], font=_font(17, True))
    d.text((40, 566), "Sparse 2D source guides; authored depth and gap fill.", fill=(155, 174, 195), font=_font(12))
    d.text((40, 587), "Kinematic preview. Contact and live retargeting unqualified.", fill=(155, 174, 195), font=_font(12))
    d.rounded_rectangle((514, 115, 1258, 615), radius=12, fill=(16, 27, 43), outline=(43, 62, 85), width=1)
    # Clip drawing to a separate layer so a distant grid cannot cover the source panel.
    scene = Image.new("RGB", (744, 500), (16, 27, 43))
    sd = ImageDraw.Draw(scene)
    def project(p):
        x, y, z = _project(np.array(p, dtype=float), center, scale)
        return x - 514, y - 115, z
    def line(a, b, color, width=1):
        p, q = project(a), project(b)
        sd.line((p[0], p[1], q[0], q[1]), fill=color, width=width)
    for i in range(-8, 9):
        v = i * .5
        color = (42, 61, 82) if i % 2 == 0 else (29, 45, 63)
        line([v, 0, -4], [v, 0, 4], color)
        line([-4, 0, v], [4, 0, v], color)
    actor_order = sorted(enumerate(frame["actors"]), key=lambda a: project(a[1]["xyz"][0])[2], reverse=True)
    for actor_index, actor in actor_order:
        color, rig = COLORS[actor_index % 2], clip["rigs"][actor["actor"]]
        points = [project(p) for p in actor["xyz"]]
        root = project([actor["xyz"][0][0], 0, actor["xyz"][0][2]])
        sd.ellipse((root[0] - .34 * scale, root[1] - .08 * scale, root[0] + .34 * scale, root[1] + .08 * scale), fill=(6, 12, 21))
        torso = [(points[j][0], points[j][1]) for j in [3, 6, 12, 9]]
        sd.polygon(torso, fill=tuple(int(v * .33) for v in color))
        sd.line(torso + torso[:1], fill=color, width=2)
        bones = sorted(clip["bone_indices"], key=lambda b: (points[b[0]][2] + points[b[1]][2]) / 2, reverse=True)
        for u, v in bones:
            radius = .08 if (u, v) == (0, 1) else .05 if v in (10, 13) else .037
            x0, y0, _ = points[u]; x1, y1, _ = points[v]
            width = max(3, round(2 * radius * scale))
            sd.line((x0, y0, x1, y1), fill=(4, 9, 17), width=width + 4)
            sd.line((x0, y0, x1, y1), fill=color, width=width)
            sd.line((x0, y0, x1, y1), fill=tuple(min(255, int(c * .5 + 120)) for c in color), width=max(1, width // 5))
        for j, (x, y, _) in enumerate(points):
            r = max(2.5, rig["joint_radii_m"][j] * scale)
            sd.ellipse((x-r, y-r, x+r, y+r), fill=color if j == 2 else (220, 238, 246), outline=color, width=2)
        x, y, _ = points[0]
        sd.text((x - 15, y - 23), actor["actor"], fill=color, font=_font(12, True))
    sd.text((17, 14), "60 Hz poses · +Y up · metre grid", fill=(149, 170, 194), font=_font(12))
    sd.text((17, 469), frame["pose_basis"].replace("_", " ")[:65], fill=COLORS[0] if observed else (202, 179, 255), font=_font(12, True))
    image.paste(scene, (515, 116))
    telemetry = frame["telemetry"]
    d.text((535, 631), f"Pelvis {telemetry['pelvis_height_m'][0]:.3f} m   |   Speed {telemetry['pelvis_speed_m_s'][0]:.2f} m/s   |   Frame {index}/{len(clip['frames'])-1}   |   Loop {cycle+1}",
           fill=(221, 233, 247), font=_font(14))
    d.text((535, 659), f"Phase: {frame['phase'].replace('_', ' ')}"[:84], fill=(168, 187, 210), font=_font(12))
    x0, x1 = 30, 1250
    d.rounded_rectangle((x0, 695, x1, 702), radius=3, fill=(40, 55, 76))
    d.rounded_rectangle((x0, 695, max(x0+2, x0+(x1-x0)*index/max(1,len(clip['frames'])-1)), 702), radius=3, fill=COLORS[0])
    return image


def render_video(bundle: dict, video_dir: Path, output: Path, clip_ids: list[str], loops: int = 2) -> dict:
    require_live(bundle["expires_at"])
    lookup = {c["id"]: c for c in bundle["clips"]}
    if not clip_ids or any(c not in lookup for c in clip_ids) or not 1 <= loops <= 3:
        raise ValueError("Choose known clips and one to three review cycles.")
    process = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{WIDTH}x{HEIGHT}", "-framerate", str(VIDEO_FPS), "-i", "pipe:0", "-an", "-c:v", "libx264",
        "-preset", "fast", "-crf", "21", "-threads", "2", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output)],
        stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    count, cuts = 0, []
    try:
        for clip_id in clip_ids:
            clip = lookup[clip_id]
            source_id = bundle["source_map"].get(clip_id)
            source_info = bundle["video"]["clips"].get(source_id)
            images = []
            if source_info:
                path = contained(video_dir, source_info["cameras"]["focus"]["video"])
                images = [Image.fromarray(x) for x in decode_frames(path, 448, 252, gray=False)]
            center, scale = _bounds(clip)
            for cycle in range(loops):
                cuts.append({"clip_id": clip_id, "cycle": cycle, "start_video_frame": count})
                for index in range(0, len(clip["frames"]), 2):
                    source_frame = clip["frames"][index].get("source_frame")
                    source_index = int(round(source_frame-source_info["source_frame_start"])) if source_frame is not None and source_info else 0
                    source_image = images[max(0, min(len(images)-1, source_index))] if images else None
                    picture = render_frame(clip, index, cycle, source_image, source_info, center, scale)
                    assert process.stdin is not None
                    process.stdin.write(picture.tobytes())
                    if count == 0:
                        picture.save(output.with_suffix(".png"))
                    count += 1
        process.stdin.close()
        error = process.stderr.read()
        if process.wait() != 0:
            raise RuntimeError(error.decode(errors="replace")[-2000:])
    finally:
        if process.poll() is None:
            process.kill(); process.wait()
        if process.stderr:
            process.stderr.close()
    info = probe(output)
    if info["decoded_timestamp_count"] != count or info["audio_streams"]:
        raise RuntimeError("Rendered review video failed frame-count/audio validation.")
    return {"file": output.name, "width": WIDTH, "height": HEIGHT, "fps": VIDEO_FPS, "frames": count,
            "duration_s": count/VIDEO_FPS, "loop_count_each": loops, "cuts": cuts,
            "silent": True, "data_fps": 60, "presentation_sampling": "every second candidate frame; no new pose measurement"}


def run_review(reference: Path, motion: Path, video: Path, out: Path, *, render_media: bool = True) -> dict:
    if out.exists() and any(out.iterdir()):
        raise FileExistsError("Review output must be empty.")
    out.mkdir(parents=True, exist_ok=True)
    bundle = build_bundle(reference, motion, video)
    encoded = json.dumps(bundle, separators=(",", ":"), allow_nan=False).replace("<", "\\u003c")
    template = (Path(__file__).parent / "viewer.html").read_text()
    if template.count("__BUNDLE_JSON__") != 1:
        raise ValueError("Review template must have one JSON payload slot.")
    (out / "FRWF2-Motion-Lab-v2.html").write_text(template.replace("__BUNDLE_JSON__", encoded))
    result = {"schema": "frwf2.motion-review.result.v2", "html": "FRWF2-Motion-Lab-v2.html", "offline": True,
              "video_embedded": True, "clips": len(bundle["clips"]), "expires_at": bundle["expires_at"],
              "browser_tested": False, "videos": []}
    if render_media:
        available = {c["id"] for c in bundle["clips"]}
        for ids, name in [(["E01"], "FRWF2-Combat-Loop-v2.mp4"), (["E02", "E03", "E04"], "FRWF2-Recovery-Sequences-v2.mp4")]:
            selected = [key for key in ids if key in available]
            if selected:
                result["videos"].append(render_video(bundle, video, out / name, selected, loops=2 if len(selected)==1 else 1))
    write_json(out / "summary.json", result)
    return result
