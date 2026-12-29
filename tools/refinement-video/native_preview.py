# tools/refinement-video/native_preview.py — Present exact CPU skin samples with source and authorship telemetry.
"""Silent offline review video; software lighting is separate from native GPU qualification."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont


def digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def live(expires: str) -> None:
    if not isinstance(expires, str):
        raise ValueError("The private candidate deadline is invalid or expired.")
    parsed = datetime.fromisoformat(expires.replace("Z", "+00:00"))
    if parsed.tzinfo is None or parsed <= datetime.now(timezone.utc):
        raise ValueError("The private candidate deadline is invalid or expired.")


def font(size: int, bold: bool = False):
    root = Path("/usr/share/fonts/truetype/dejavu")
    path = root / ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")
    return ImageFont.truetype(str(path), size) if path.exists() else ImageFont.load_default(size=size)


def read_exact(stream, count: int) -> bytes:
    parts, remaining = [], count
    while remaining:
        chunk = stream.read(remaining)
        if not chunk:
            raise ValueError("Software rasterizer ended before the recorded frame inventory.")
        parts.append(chunk)
        remaining -= len(chunk)
    return b"".join(parts)


def validate_source_inset(upstream: dict, candidate: dict, source_sha256: str) -> None:
    motion = upstream.get("stages", {}).get("motion", {}).get("artifacts", {}).get(f"clips/{candidate.get('id')}.json", {})
    if not candidate.get("source_candidate_sha256") or motion.get("sha256") != candidate["source_candidate_sha256"]:
        raise ValueError("Native candidate does not descend from this upstream motion artifact.")
    if upstream.get("expires_at") != candidate["expires_at"] or source_sha256 != upstream.get("inputs", {}).get("source_sha256"):
        raise ValueError("Source inset video or lifetime does not match its upstream receipt.")


def source_frames(source: Path | None, job: Path | None, candidate: dict, folder: Path) -> dict[int, Path]:
    if source is None and job is None:
        return {}
    if source is None or job is None:
        raise ValueError("Source inset requires the original video and its verified upstream job.")
    from run import verify_job
    verify_job(job)
    upstream = json.loads((job / "job.json").read_text())
    validate_source_inset(upstream, candidate, digest(source))
    linked = [f["source_frame"] for f in candidate["frames"] if f["source_frame"] is not None]
    if not linked:
        return {}
    first, last = int(min(linked)), int(max(linked) + .999999)
    if last - first > 3600:
        raise ValueError("Source inset exceeds the bounded review window.")
    folder.mkdir()
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-threads", "2", "-i", str(source), "-an", "-filter_threads", "1", "-vf",
                    f"select=between(n\\,{first}\\,{last}),scale=288:162:force_original_aspect_ratio=decrease,pad=288:162:(ow-iw)/2:(oh-ih)/2:color=0x0c1420",
                    "-fps_mode", "passthrough", "-threads", "2", str(folder / "%06d.png")], check=True)
    files = sorted(folder.glob("*.png"))
    if len(files) != last - first + 1:
        raise ValueError("Decoded inset frame count differs from the requested original inventory.")
    return {first + i: path for i, path in enumerate(files)}


def render(geometry: Path, candidate_path: Path, out: Path, *, source: Path | None = None,
           upstream_job: Path | None = None, raster_source: Path | None = None, loops: int = 2) -> dict:
    metadata_path = Path(str(geometry) + ".json")
    metadata = json.loads(metadata_path.read_text())
    candidate = json.loads(candidate_path.read_text())
    live(candidate["expires_at"])
    if type(loops) is not int or not 1 <= loops <= 8:
        raise ValueError("Review repetitions must be a bounded integer from 1 to 8.")
    if metadata.get("schema") != "frwf2.native-cpu-preview-geometry.v1" or metadata["candidate_sha256"] != digest(candidate_path):
        raise ValueError("Geometry does not identify this exact candidate.")
    if metadata["binary_sha256"] != digest(geometry) or metadata["expires_at"] != candidate["expires_at"]:
        raise ValueError("CPU geometry bytes or original lifetime changed.")
    frames, fps = metadata["frames"], metadata["preview_fps"]
    if type(fps) is not int or fps <= 0 or 60 % fps or frames != list(range(0, candidate["frame_count"], 60 // fps)):
        raise ValueError("Preview sampling differs from the recorded candidate timeline.")
    if out.exists() and any(out.iterdir()):
        raise FileExistsError("Use a fresh private output directory.")
    out.mkdir(parents=True, exist_ok=True, mode=0o700)
    raster_source = raster_source or Path(__file__).with_name("native-raster.cpp")
    cycle = out / "native-motion-one-cycle.mp4"
    video = out / "native-motion-preview.mp4"
    title_font, small_font, body_font = font(30, True), font(14), font(17)
    selected = set(round((len(frames)-1)*v) for v in [0, .18, .29, .40, .63, .85])
    contact_frames = []
    with tempfile.TemporaryDirectory(prefix="native-preview-") as temp:
        scratch = Path(temp)
        executable = scratch / "native-raster"
        subprocess.run(["g++", "-std=c++17", "-O3", "-Wall", "-Wextra", str(raster_source), "-o", str(executable)], check=True)
        source_images = source_frames(source, upstream_job, candidate, scratch / "source-frames")
        raster = subprocess.Popen([str(executable), str(geometry), "1000", "560"], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        encoder = subprocess.Popen(["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "rawvideo", "-pixel_format", "rgb24",
                                    "-video_size", "1360x768", "-framerate", str(fps), "-i", "pipe:0", "-an", "-c:v", "libx264",
                                    "-preset", "medium", "-threads", "2", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(cycle)], stdin=subprocess.PIPE, stderr=subprocess.PIPE)
        try:
            for sample, index in enumerate(frames):
                live(candidate["expires_at"])
                frame = candidate["frames"][index]
                image = Image.new("RGB", (1360, 768), "#080f19")
                image.paste(Image.frombytes("RGB", (1000, 560), read_exact(raster.stdout, 1000*560*3)), (24, 116))
                draw = ImageDraw.Draw(image)
                draw.text((26, 22), "FRWF2  /  NATIVE MOTION", font=title_font, fill="#eff7ff")
                draw.text((28, 68), "Actual fitted meshes  ·  46-joint rigs  ·  fixed native proportions  ·  authored review candidate", font=body_font, fill="#a8bed1")
                draw.line((24, 103, 1336, 103), fill="#223548", width=2)
                draw.text((1048, 121), "SOURCE EVIDENCE", font=body_font, fill="#95b9d2")
                linked = frame["source_frame"] is not None
                if linked and source_images:
                    original = int(frame["source_frame"] + .5)
                    with Image.open(source_images[original]) as inset:
                        image.paste(inset.convert("RGB"), (1048, 151))
                    draw.text((1048, 322), f"Source frame {original}  /  {frame['source_time_s']:.3f}s", font=small_font, fill="#6ddfc2")
                    draw.text((1048, 345), "Nearest decoded original frame", font=small_font, fill="#a8bed1")
                else:
                    draw.rounded_rectangle((1048, 151, 1336, 313), radius=10, fill="#111f2e", outline="#2b4156")
                    draw.text((1064, 207), "GENERATED CONTINUATION" if not linked else "SOURCE-LINKED INTERVAL", font=small_font, fill="#efc27c")
                    draw.text((1064, 235), "No measured native rotations", font=small_font, fill="#a8bed1")
                    draw.text((1048, 322), "No source video assigned here" if not linked else "Video inset not included", font=small_font, fill="#a8bed1")
                phase = str(frame["phase"]).replace("_", " ")
                draw.text((1048, 391), "CURRENT PHASE", font=small_font, fill="#95b9d2")
                words = phase.split(); lines, line = [], ""
                for word in words:
                    if len(line + word) > 24: lines.append(line.strip()); line = ""
                    line += word + " "
                lines.append(line.strip())
                for k, text in enumerate(lines[:2]): draw.text((1048, 417+23*k), text, font=body_font, fill="#f1f6fb")
                draw.text((1048, 479), f"Clip {candidate['id']}   {index:03d} / {candidate['frame_count']-1:03d}", font=body_font, fill="#e0edf7")
                draw.text((1048, 509), f"{index/60:.2f}s   ·   60 Hz pose / {fps} fps video", font=small_font, fill="#a8bed1")
                draw.text((1048, 542), f"Mesh floor min: {metadata['minimum_skin_y_m_by_frame'][sample]*1000:+.2f} mm", font=small_font, fill="#6ddfc2" if metadata['minimum_skin_y_m_by_frame'][sample]>=-1e-5 else "#f3a278")
                counts=list(candidate["evaluation"].values())[0]
                draw.text((1048, 575), f"{counts['solved_orientation_joints']} inferred rotations / {counts['rest_orientation_joints']} rest", font=small_font, fill="#a8bed1")
                draw.text((1048, 599), "Per wrestler · none measured", font=small_font, fill="#a8bed1")
                draw.text((1048, 636), "CONTACT / LIVE REPLACEMENT", font=small_font, fill="#dba873")
                draw.text((1048, 659), "Not qualified", font=small_font, fill="#e4bd85")
                bar_x, bar_y, bar_w = 26, 699, 1310
                for j, item in enumerate(candidate["frames"]):
                    x0=bar_x+round(j/candidate['frame_count']*bar_w);x1=bar_x+round((j+1)/candidate['frame_count']*bar_w)
                    draw.rectangle((x0, bar_y, x1, bar_y+9), fill="#37b8a3" if item["source_frame"] is not None else "#715a3d")
                marker=bar_x+round(index/candidate['frame_count']*bar_w);draw.line((marker, bar_y-4, marker, bar_y+14), fill="#ffffff", width=2)
                draw.text((26, 728), "TEAL: source-linked proxy  /  AMBER: authored extension  ·  CPU geometry preview; native textures, GPU shaders and contact remain unverified", font=small_font, fill="#8fa5bb")
                encoder.stdin.write(image.tobytes())
                if sample in selected: contact_frames.append(image.copy())
            if raster.stdout.read(1): raise ValueError("Rasterizer emitted unrecorded frames.")
            encoder.stdin.close()
            raster_error=raster.stderr.read().decode();encoder_error=encoder.stderr.read().decode()
            if raster.wait()!=0: raise RuntimeError(raster_error)
            if encoder.wait()!=0: raise RuntimeError(encoder_error)
        finally:
            for process in [raster, encoder]:
                if process.poll() is None: process.kill();process.wait()
        sheet=Image.new("RGB", (1360, 1152), "#080f19")
        for i, image in enumerate(contact_frames): sheet.paste(image.resize((680,384),Image.Resampling.LANCZOS),((i%2)*680,(i//2)*384))
        sheet.save(out/"native-motion-contact-sheet.png")
    live(candidate["expires_at"])
    subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-stream_loop",str(loops-1),"-i",str(cycle),
                    "-map","0:v:0","-an","-c:v","copy","-movflags","+faststart",str(video)],check=True)
    probe=json.loads(subprocess.run(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(video)],capture_output=True,text=True,check=True).stdout)
    streams=probe["streams"]
    if len(streams)!=1 or streams[0]["codec_type"]!="video" or int(streams[0]["nb_frames"])!=len(frames)*loops: raise ValueError("Encoded media inventory or silent output contract failed.")
    result={"schema":"frwf2.native-cpu-preview.v1","candidate_sha256":digest(candidate_path),"geometry_sha256":digest(geometry),
            "processing":{"preview_script_sha256":digest(Path(__file__)),"raster_source_sha256":digest(raster_source),"geometry_export":metadata.get("processing"),
                          "compiler":subprocess.run(["g++","--version"],capture_output=True,text=True,check=True).stdout.splitlines()[0],
                          "ffmpeg":subprocess.run(["ffmpeg","-version"],capture_output=True,text=True,check=True).stdout.splitlines()[0]},
            "camera":{"projection":"orthographic","yaw_deg":32,"elevation_deg":16,"viewport_px":[1000,560],"grid_spacing_m":1,"bounds_m":metadata["bounds_m"]},
            "source_sha256":digest(source) if source else None,"upstream_job_sha256":digest(upstream_job/"job.json") if upstream_job else None,
            "source_frame_display":"nearest decoded original; generated intervals have no inset",
            "frames":len(frames)*loops,"unique_preview_frames":len(frames),"repetitions":loops,
            "repeat_basis":"repeated review playback of one take; repetitions add no source observations or new motion",
            "fps":fps,"width":1360,"height":768,"audio_streams":0,"expires_at":candidate["expires_at"],
            "native_cpu_skin_evaluated":True,"native_gpu_render_evaluated":False,"native_contact_validated":False,"replacement_eligible":False,
            "artifacts":{p.name:{"bytes":p.stat().st_size,"sha256":digest(p)} for p in sorted(out.iterdir()) if p.is_file()},
            "limitations":metadata["limitations"],"ffprobe":probe}
    live(candidate["expires_at"])
    (out/"preview-receipt.json").write_text(json.dumps(result,indent=2)+"\n")
    return result


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("geometry",type=Path);p.add_argument("candidate",type=Path);p.add_argument("out",type=Path)
    p.add_argument("--source",type=Path);p.add_argument("--upstream-job",type=Path)
    p.add_argument("--loops",type=int,default=2)
    a=p.parse_args();result=render(a.geometry,a.candidate,a.out,source=a.source,upstream_job=a.upstream_job,loops=a.loops)
    print(json.dumps({k:result[k] for k in ["frames","fps","audio_streams","expires_at"]}))


if __name__=="__main__":
    main()
