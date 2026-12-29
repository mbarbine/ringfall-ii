# tools/refinement-video/video.py — Preserve source timing and evidence while producing review cameras.
"""Measured video intake and annotation-guided, silent review clips.

This module does not estimate a human pose, recover calibrated 3D, infer contact,
or improve source resolution. All image measurements are explicitly pixel proxies.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import re
import subprocess
from datetime import datetime, timezone
from fractions import Fraction
from pathlib import Path
from typing import Any, Iterator

import numpy as np
from PIL import Image

ANALYSIS_SIZE = (256, 144)
OUTPUT_SIZE = (960, 540)
VISIBLE_STATUSES = {"manual_visible", "interpolated_visible"}


def _json(path: Path, data: Any) -> None:
    path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def _run(args: list[str]) -> bytes:
    result = subprocess.run(args, capture_output=True, check=False)
    if result.returncode:
        raise RuntimeError(result.stderr.decode("utf-8", errors="replace")[-2000:])
    return result.stdout


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def check_expiry(manifest: dict[str, Any]) -> str:
    deadline = manifest.get("private_raw_reference_delete_no_later_than_utc")
    if not isinstance(deadline, str):
        raise ValueError("The reference must carry its original nonrenewing expiry.")
    expiry = datetime.fromisoformat(deadline.replace("Z", "+00:00"))
    if expiry.tzinfo is None or datetime.now(timezone.utc) >= expiry:
        raise ValueError("Reference expired or has no UTC offset; processing is held.")
    return deadline


def probe(source: Path) -> dict[str, Any]:
    """Read stream metadata and every decoded-frame presentation timestamp."""
    info = json.loads(_run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(source)]))
    videos = [stream for stream in info["streams"] if stream.get("codec_type") == "video"]
    if not videos:
        raise ValueError("Input has no video stream.")
    stream = videos[0]
    frame_info = json.loads(_run([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_frames",
        "-show_entries", "frame=best_effort_timestamp,best_effort_timestamp_time,duration_time,pkt_duration_time,key_frame,pict_type",
        "-of", "json", str(source),
    ]))["frames"]
    if not frame_info:
        raise ValueError("Input decodes to zero frames.")
    pts = []
    for frame in frame_info:
        if "best_effort_timestamp_time" not in frame:
            raise ValueError("A decoded frame has no presentation timestamp.")
        pts.append(float(frame["best_effort_timestamp_time"]))
    deltas = np.diff(pts)
    if len(deltas) and np.any(deltas <= 0):
        raise ValueError("Nonmonotonic presentation timestamps require repair before clipping.")
    median_dt = float(np.median(deltas)) if len(deltas) else 0.0
    tolerance = max(0.00001, median_dt * 0.001)
    is_cfr = bool(median_dt > 0 and np.max(np.abs(deltas - median_dt), initial=0.0) <= tolerance)
    rotation = float(stream.get("tags", {}).get("rotate", 0))
    for side in stream.get("side_data_list", []):
        if "rotation" in side:
            rotation = float(side["rotation"])
    width, height = int(stream["width"]), int(stream["height"])
    normalized_rotation = rotation % 360
    if min(abs(normalized_rotation - value) for value in [0, 90, 180, 270, 360]) > 0.01:
        raise ValueError("Non-right-angle display rotation requires an explicit camera transform.")
    display_width, display_height = ((height, width) if round(normalized_rotation) % 180 else (width, height))
    audio = [{key: item.get(key) for key in ["codec_name", "sample_rate", "channels", "channel_layout", "duration"]}
             for item in info["streams"] if item.get("codec_type") == "audio"]
    fps_rational = stream.get("avg_frame_rate", "0/0")
    nominal_fps = float(Fraction(fps_rational)) if fps_rational not in ("0/0", "N/A") else None
    return {
        "schema": "frwf2.video-intake.metadata.v2", "source_file": source.name,
        "source_bytes": source.stat().st_size, "source_sha256": sha256(source),
        "video_codec": stream.get("codec_name"), "pixel_format": stream.get("pix_fmt"),
        "coded_width": width, "coded_height": height, "display_width": display_width,
        "display_height": display_height, "display_rotation_degrees": rotation,
        "sample_aspect_ratio": stream.get("sample_aspect_ratio", "1:1"),
        "color_space": stream.get("color_space"), "color_range": stream.get("color_range"),
        "color_primaries": stream.get("color_primaries"), "time_base": stream.get("time_base"),
        "avg_frame_rate": fps_rational, "nominal_fps": nominal_fps,
        "metadata_duration_s": float(stream.get("duration", info["format"].get("duration", 0))),
        "stream_start_time_s": float(stream.get("start_time", 0)),
        "decoded_timestamp_count": len(pts), "pts_origin_s": pts[0],
        "constant_frame_spacing_verified": is_cfr, "median_frame_interval_s": median_dt,
        "max_frame_interval_s": float(np.max(deltas)) if len(deltas) else None,
        "min_frame_interval_s": float(np.min(deltas)) if len(deltas) else None,
        "gap_candidate_frames": (np.flatnonzero(deltas > median_dt * 1.5) + 1).astype(int).tolist() if median_dt else [],
        "container_creation_time": info["format"].get("tags", {}).get("creation_time"),
        "audio_streams": audio, "audio_used_for_motion": False,
        "audio_preserved_in_review_outputs": False,
        "timing_basis": "ffprobe decoded best_effort_timestamp; original PTS retained alongside zero-based review time",
        "pts_s": pts,
    }


def decode_frames(source: Path, width: int, height: int, *, gray: bool = True,
                  start: int | None = None, end: int | None = None) -> Iterator[np.ndarray]:
    """Stream only; fail on short reads or decoder errors instead of dropping frames."""
    filters = []
    if start is not None:
        if end is None or start < 0 or end <= start:
            raise ValueError("Invalid half-open source frame range.")
        filters.append(f"select=between(n\\,{start}\\,{end - 1})")
    filters.append(f"scale={width}:{height}:flags=area")
    channels = 1 if gray else 3
    frame_bytes = width * height * channels
    process = subprocess.Popen([
        "ffmpeg", "-nostdin", "-v", "error", "-threads", "2", "-filter_threads", "2", "-i", str(source), "-map", "0:v:0", "-an",
        "-vf", ",".join(filters), "-fps_mode", "passthrough", "-f", "rawvideo",
        *(["-frames:v", str(end - start)] if start is not None and end is not None else []),
        "-pix_fmt", "gray" if gray else "rgb24", "pipe:1",
    ], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        assert process.stdout is not None
        while True:
            pieces, remaining = [], frame_bytes
            while remaining:
                chunk = process.stdout.read(remaining)
                if not chunk:
                    break
                pieces.append(chunk)
                remaining -= len(chunk)
            if not pieces:
                break
            if remaining:
                raise RuntimeError("Decoder returned a partial frame.")
            shape = (height, width) if gray else (height, width, 3)
            yield np.frombuffer(b"".join(pieces), dtype=np.uint8).reshape(shape)
        error = process.stderr.read() if process.stderr else b""
        if process.wait() != 0:
            raise RuntimeError(error.decode("utf-8", errors="replace")[-2000:])
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
        if process.stdout:
            process.stdout.close()
        if process.stderr:
            process.stderr.close()


def measure_frame(gray: np.ndarray, previous: np.ndarray | None) -> dict[str, Any]:
    pixels = gray.astype(np.float32)
    center = pixels[1:-1, 1:-1]
    laplacian = (-4 * center + pixels[:-2, 1:-1] + pixels[2:, 1:-1] + pixels[1:-1, :-2] + pixels[1:-1, 2:])
    hist = np.bincount((gray // 8).ravel(), minlength=32).astype(float)
    hist /= hist.sum()
    delta, histogram_distance = None, None
    if previous is not None:
        delta = float(np.mean(np.abs(pixels - previous.astype(np.float32))))
        old_hist = np.bincount((previous // 8).ravel(), minlength=32).astype(float)
        old_hist /= old_hist.sum()
        histogram_distance = float(math.sqrt(max(0.0, 1.0 - np.sqrt(hist * old_hist).sum())))
    return {
        "mean_gray_0_255": round(float(pixels.mean()), 6),
        "laplacian_variance_proxy": round(float(laplacian.var()), 6),
        "dark_pixel_fraction_le_8": round(float(np.mean(gray <= 8)), 6),
        "bright_pixel_fraction_ge_247": round(float(np.mean(gray >= 247)), 6),
        "mean_abs_frame_delta_0_255": round(delta, 6) if delta is not None else None,
        "histogram_bhattacharyya_distance": round(histogram_distance, 6) if histogram_distance is not None else None,
        "duplicate_downsample_candidate": bool(delta is not None and delta <= 0.15),
        "cut_candidate": bool(delta is not None and delta >= 22 and histogram_distance is not None and histogram_distance >= 0.22),
    }


def analyze(source: Path, metadata: dict[str, Any]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    records, previous = [], None
    pts = metadata["pts_s"]
    for index, gray in enumerate(decode_frames(source, *ANALYSIS_SIZE)):
        if index >= len(pts):
            raise RuntimeError("Pixel decoder produced more frames than the timestamp decoder.")
        row = {"source_frame": index, "pts_s": pts[index], "relative_time_s": round(pts[index] - pts[0], 9),
               "pts_delta_s": round(pts[index] - pts[index - 1], 9) if index else None,
               **measure_frame(gray, previous)}
        records.append(row)
        previous = gray
    if len(records) != len(pts):
        raise RuntimeError("Pixel and timestamp decoder frame counts disagree.")
    # Collapse adjacent flashes/cut candidates, without pretending they are verified edits.
    groups: list[list[dict[str, Any]]] = []
    for row in records:
        if row["cut_candidate"]:
            if groups and row["source_frame"] - groups[-1][-1]["source_frame"] <= 2:
                groups[-1].append(row)
            else:
                groups.append([row])
    cuts = []
    for group in groups:
        peak = max(group, key=lambda row: row["mean_abs_frame_delta_0_255"])
        cuts.append({"frame": peak["source_frame"], "pts_s": peak["pts_s"],
                     "first_candidate_frame": group[0]["source_frame"], "last_candidate_frame": group[-1]["source_frame"],
                     "status": "image_change_candidate_only", "mean_abs_frame_delta_0_255": peak["mean_abs_frame_delta_0_255"],
                     "histogram_bhattacharyya_distance": peak["histogram_bhattacharyya_distance"]})
    return records, cuts


def _write_csv(path: Path, rows: list[dict[str, Any]]) -> None:
    if not rows:
        path.write_text("", encoding="utf-8")
        return
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def annotation_coverage(reference: Path, manifest: dict[str, Any], metadata: dict[str, Any],
                        records: list[dict[str, Any]]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Account for every video frame, including every unsupported pose interval."""
    annotations: dict[int, tuple[str, dict[str, Any], dict[str, Any]]] = {}
    keypoints, spans, anchors, camera_guards = [], [], set(), []
    previous_model = None
    for entry in manifest["clips"]:
        if entry["kind"] != "source_guided":
            continue
        path = (reference / entry["clip_path"]).resolve()
        if not path.is_relative_to(reference.resolve()):
            raise ValueError("Reference clip path escapes its directory.")
        clip = json.loads(path.read_text(encoding="utf-8"))
        anchors.update(clip.get("anchor_frames", []))
        if previous_model is not None and clip.get("camera_model") != previous_model:
            camera_guards.append({"frame": clip["source_start_frame"], "basis": "annotated_camera_model_change_guard; not automated_cut_detection"})
        previous_model = clip.get("camera_model")
        spans.append({"clip_id": entry["id"], "start_frame": clip["source_start_frame"],
                      "end_frame_exclusive": clip["source_end_frame_exclusive"],
                      "pose_basis": "sparse_manual_2d_and_interpolation", "depth_basis": "authored_3d_proxy",
                      "complete_movement_established": False})
        for frame in clip["frames"]:
            frame_number = frame["source_frame"]
            if frame_number in annotations:
                raise ValueError("Overlapping source-guide annotations require explicit reconciliation.")
            annotations[frame_number] = (entry["id"], frame, clip)
            for actor in frame["actors"]:
                for joint_index, (xy, status) in enumerate(zip(actor["image_xy_455x256"], actor["image_status"], strict=True)):
                    visible = xy is not None and status in VISIBLE_STATUSES
                    keypoints.append({"source_frame": frame_number, "source_pts_s": metadata["pts_s"][frame_number],
                                      "clip_id": entry["id"], "actor": actor["actor"],
                                      "joint": clip.get("joint_order", [str(i) for i in range(len(actor["image_status"]))])[joint_index],
                                      "x_source_px": xy[0] * metadata["display_width"] / manifest["source"]["annotation_resolution"][0] if visible else None,
                                      "y_source_px": xy[1] * metadata["display_height"] / manifest["source"]["annotation_resolution"][1] if visible else None,
                                      "image_status": status, "is_direct_manual_anchor_observation": status == "manual_visible",
                                      "depth_status": actor.get("xyz_status", "not_supplied"), "anatomical_left_right_verified": False})
    for record in records:
        item = annotations.get(record["source_frame"])
        statuses = [status for actor in item[1]["actors"] for status in actor["image_status"]] if item else []
        manual = statuses.count("manual_visible")
        interpolated = statuses.count("interpolated_visible")
        record.update({"pose_reference_clip": item[0] if item else None,
                       "pose_coverage_status": ("manual_anchor_plus_occlusion_estimates" if manual else "interpolated_2d_plus_occlusion_estimates") if item else "unannotated_no_pose_claim",
                       "manual_visible_joint_count": manual, "interpolated_visible_joint_count": interpolated,
                       "occluded_unobserved_joint_count": statuses.count("estimated_occluded"),
                       "pose_actor_count": len(item[1]["actors"]) if item else 0,
                       "depth_is_measured": False, "complete_movement_established": False})
    gaps = []
    start = None
    for index in range(len(records) + 1):
        missing = index < len(records) and index not in annotations
        if missing and start is None:
            start = index
        elif not missing and start is not None:
            gaps.append({"start_frame": start, "end_frame_exclusive": index,
                         "frames": index - start, "status": "unannotated_no_pose_claim"})
            start = None
    coverage = {"schema": "frwf2.video-pose-coverage.v2", "full_video_frames": len(records),
                "measured_image_frames": len(records), "pose_reference_frames": len(annotations),
                "unannotated_frames": len(records) - len(annotations),
                "pose_reference_coverage_fraction": len(annotations) / len(records),
                "distinct_manual_anchor_frames": len(anchors),
                "manual_visible_landmark_observations": sum(row["manual_visible_joint_count"] for row in records),
                "interpolated_visible_landmark_samples": sum(row["interpolated_visible_joint_count"] for row in records),
                "source_support_spans": spans, "gaps": gaps, "camera_boundary_guards": camera_guards,
                "automatically_inferred_pose_frames": 0, "measured_3d_frames": 0,
                "complete_movements_established": 0, "training_eligible": False,
                "distinction": "Image measurement covers the whole video. Pose coverage is only the supplied sparse manual/interpolated reference, and all 3D remains authored."}
    return coverage, keypoints


def _visible_points(frame: dict[str, Any], annotation_size: tuple[int, int], display_size: tuple[int, int],
                    mode: str) -> tuple[np.ndarray, int, int]:
    points = []
    manual = interpolated = 0
    for actor in frame["actors"]:
        for joint_index, (xy, status) in enumerate(zip(actor["image_xy_455x256"], actor["image_status"], strict=True)):
            if mode == "detail" and joint_index not in range(1, 9):
                continue
            if xy is not None and status in VISIBLE_STATUSES:
                if len(xy) != 2 or not np.isfinite(xy).all():
                    raise ValueError("Invalid visible image landmark.")
                points.append([xy[0] * display_size[0] / annotation_size[0], xy[1] * display_size[1] / annotation_size[1]])
                manual += int(status == "manual_visible")
                interpolated += int(status == "interpolated_visible")
    return np.array(points, dtype=float).reshape((-1, 2)), manual, interpolated


def camera_track(clip: dict[str, Any], annotation_size: tuple[int, int], display_size: tuple[int, int],
                 mode: str = "focus") -> list[dict[str, Any]]:
    """Smooth context/detail cameras; all coordinates remain measured-image pixels."""
    if mode not in {"wide", "focus", "detail"}:
        raise ValueError("Unknown camera mode.")
    width, height = display_size
    aspect = width / height
    rows, desired, points_per_frame = [], [], []
    frame_count = len(clip["frames"])
    for index, frame in enumerate(clip["frames"]):
        pts, manual, interpolated = _visible_points(frame, annotation_size, display_size, mode)
        if len(pts) >= 3 and mode != "wide":
            low, high = pts.min(axis=0), pts.max(axis=0)
            center = (low + high) / 2
            max_zoom = 2.5 if mode == "detail" else 1.8
            crop_height = min(height, max((high[1] - low[1]) * 1.24, (high[0] - low[0]) * 1.24 / aspect, height / max_zoom))
            # Ease outward at both boundaries so a repeated source review has a neutral camera seam.
            envelope = math.sin(math.pi * index / max(frame_count - 1, 1)) ** 2
            crop_height = height - (height - crop_height) * envelope
            center = np.array([width / 2, height / 2]) * (1 - envelope) + center * envelope
            fallback = False
        else:
            center, crop_height, fallback = np.array([width / 2, height / 2]), float(height), True
        desired.append([float(center[0]), float(center[1]), float(crop_height)])
        points_per_frame.append(pts)
        rows.append({"frame": index, "source_frame": frame["source_frame"], "camera_mode": mode,
                     "manual_visible_landmarks": manual, "interpolated_visible_landmarks": interpolated,
                     "full_view_fallback": fallback, "tracking_origin": "supplied_manual_or_interpolated_2d; no detector"})
    track = np.asarray(desired)
    if len(track) >= 3:
        padded = np.pad(track, ((2, 2), (0, 0)), mode="edge")
        track = sum(padded[offset:offset + len(track)] * weight for offset, weight in enumerate([1, 2, 3, 2, 1])) / 9
    for index, (row, (cx, cy, crop_height), pts) in enumerate(zip(rows, track, points_per_frame, strict=True)):
        if index in {0, len(rows) - 1} or mode == "wide" or row["full_view_fallback"]:
            cx, cy, crop_height = width / 2, height / 2, float(height)
        crop_height = min(float(height), max(2.0, crop_height))
        # Prevent camera smoothing from clipping visible tracked points.
        if len(pts):
            needed = max(2 * float(np.max(np.abs(pts[:, 1] - cy))), 2 * float(np.max(np.abs(pts[:, 0] - cx))) / aspect)
            crop_height = min(height, max(crop_height, needed * 1.02))
        crop_width = crop_height * aspect
        left = max(0.0, min(width - crop_width, cx - crop_width / 2))
        top = max(0.0, min(height - crop_height, cy - crop_height / 2))
        bounds = (left, top, left + crop_width, top + crop_height)
        inside = ((pts[:, 0] >= bounds[0]) & (pts[:, 0] <= bounds[2]) & (pts[:, 1] >= bounds[1]) & (pts[:, 1] <= bounds[3])) if len(pts) else []
        row.update({"crop_x_px": round(left, 6), "crop_y_px": round(top, 6), "crop_width_px": round(crop_width, 6),
                    "crop_height_px": round(crop_height, 6), "zoom_factor": round(height / crop_height, 6),
                    "tracked_visible_in_crop_fraction": round(float(np.mean(inside)), 6) if len(pts) else None,
                    "source_to_output_scale_x": OUTPUT_SIZE[0] / crop_width,
                    "source_to_output_scale_y": OUTPUT_SIZE[1] / crop_height,
                    "source_to_output_offset_x": -left * OUTPUT_SIZE[0] / crop_width,
                    "source_to_output_offset_y": -top * OUTPUT_SIZE[1] / crop_height,
                    "detail_excludes_lower_body_by_design": mode == "detail"})
    return rows


def _encode_review(frames: list[np.ndarray], camera: list[dict[str, Any]], output: Path, fps: str) -> None:
    width, height = OUTPUT_SIZE
    process = subprocess.Popen([
        "ffmpeg", "-nostdin", "-v", "error", "-n", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{width}x{height}", "-framerate", fps, "-i", "pipe:0", "-an", "-c:v", "libx264",
        "-preset", "veryfast", "-threads", "2", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output),
    ], stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        assert process.stdin is not None
        for rgb, row in zip(frames, camera, strict=True):
            bounds = (row["crop_x_px"], row["crop_y_px"], row["crop_x_px"] + row["crop_width_px"], row["crop_y_px"] + row["crop_height_px"])
            image = Image.fromarray(rgb).resize(OUTPUT_SIZE, Image.Resampling.LANCZOS, box=bounds)
            process.stdin.write(image.tobytes())
        process.stdin.close()
        error = process.stderr.read() if process.stderr else b""
        if process.wait() != 0:
            raise RuntimeError(error.decode("utf-8", errors="replace")[-2000:])
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
        if process.stderr:
            process.stderr.close()


def make_clips(source: Path, reference: Path, manifest: dict[str, Any], metadata: dict[str, Any], out: Path,
               context_boundaries: list[int] | None = None) -> dict[str, Any]:
    folder = out / "clips"
    folder.mkdir()
    result = {}
    annotation_size = tuple(manifest["source"]["annotation_resolution"])
    display_size = (metadata["display_width"], metadata["display_height"])
    if list(display_size) != manifest["source"]["resolution"]:
        raise ValueError("Reference image dimensions do not match the decoded source orientation.")
    for entry in manifest["clips"]:
        if entry["kind"] != "source_guided":
            continue
        clip_id = entry["id"]
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", clip_id):
            raise ValueError("Unsafe clip identifier.")
        clip_path = (reference / entry["clip_path"]).resolve()
        if not clip_path.is_relative_to(reference.resolve()):
            raise ValueError("Reference clip path escapes its directory.")
        clip = json.loads(clip_path.read_text(encoding="utf-8"))
        start, end = clip["source_start_frame"], clip["source_end_frame_exclusive"]
        if not (isinstance(start, int) and isinstance(end, int) and 0 <= start < end <= len(metadata["pts_s"])):
            raise ValueError("Source range falls outside the decoded video.")
        if len(clip["frames"]) != end - start or any(frame.get("source_frame") != start + index for index, frame in enumerate(clip["frames"])):
            raise ValueError("Annotation/source frame identity mismatch.")
        pts = metadata["pts_s"][start:end]
        common = {"id": clip_id, "label": clip["label"], "source_frame_start": start, "source_frame_end_exclusive": end,
                  "source_pts_start_s": pts[0], "source_pts_last_s": pts[-1], "frame_count": end - start,
                  "source_sha256": metadata["source_sha256"], "training_eligible": False,
                  "source_frames_are_not_generated": True, "source_pts_s": pts,
                  "reference_duration_s": round(pts[-1] - pts[0] + metadata["median_frame_interval_s"], 9),
                  "expires_at": manifest["private_raw_reference_delete_no_later_than_utc"], "cameras": {}}
        if not metadata["constant_frame_spacing_verified"]:
            common["status"] = "held_vfr_camera_export_requires_explicit_timing_policy"
            result[clip_id] = common
            continue
        frames = list(decode_frames(source, *display_size, gray=False, start=start, end=end))
        if len(frames) != end - start:
            raise RuntimeError("Clip decoder did not return the exact requested frame count.")
        for mode in ("wide", "focus", "detail"):
            camera = camera_track(clip, annotation_size, display_size, mode)
            for row in camera:
                row["source_pts_s"] = metadata["pts_s"][row["source_frame"]]
            stem = f"{clip_id}-{mode}"
            _encode_review(frames, camera, folder / f"{stem}.mp4", metadata["avg_frame_rate"])
            _write_csv(folder / f"{stem}-camera.csv", camera)
            _json(folder / f"{stem}-camera.json", camera)
            output_probe = probe(folder / f"{stem}.mp4")
            if output_probe["decoded_timestamp_count"] != end - start or output_probe["audio_streams"]:
                raise RuntimeError("Review media frame/audio validation failed.")
            common["cameras"][mode] = {"video": f"clips/{stem}.mp4", "track": f"clips/{stem}-camera.json",
                                        "csv": f"clips/{stem}-camera.csv", "max_zoom": max(row["zoom_factor"] for row in camera),
                                        "min_tracked_visible_coverage": min((row["tracked_visible_in_crop_fraction"] for row in camera if row["tracked_visible_in_crop_fraction"] is not None), default=None),
                                        "output_width": OUTPUT_SIZE[0], "output_height": OUTPUT_SIZE[1],
                                        "validated_decoded_frames": output_probe["decoded_timestamp_count"],
                                        "resolution_gain_claimed": False}
        common["status"] = "exported_exact_source_frames_with_review_cameras"
        boundaries = sorted(set([0, *(context_boundaries or []), len(metadata["pts_s"])]))
        handle = max(1, round(float(metadata["nominal_fps"] or 30)))
        left_guard = max(value for value in boundaries if value <= start)
        right_guard = min(value for value in boundaries if value >= end)
        context_start, context_end = max(left_guard, start - handle), min(right_guard, end + handle)
        context_name = f"{clip_id}-context.mp4"
        _run(["ffmpeg", "-nostdin", "-v", "error", "-n", "-threads", "2", "-filter_threads", "2", "-i", str(source), "-map", "0:v:0", "-an",
              "-vf", f"select=between(n\\,{context_start}\\,{context_end - 1}),setpts=PTS-STARTPTS,scale=960:540:flags=lanczos",
              "-r", metadata["avg_frame_rate"], "-fps_mode", "cfr", "-frames:v", str(context_end - context_start),
              "-c:v", "libx264", "-preset", "veryfast", "-threads", "2", "-crf", "20", "-pix_fmt", "yuv420p",
              "-movflags", "+faststart", str(folder / context_name)])
        context_probe = probe(folder / context_name)
        if context_probe["decoded_timestamp_count"] != context_end - context_start:
            raise RuntimeError("Context clip frame count disagrees with its source range.")
        context_rows = [{"context_frame": index - context_start, "source_frame": index, "source_pts_s": metadata["pts_s"][index],
                         "reference_clip_frame": index - start if start <= index < end else None,
                         "pose_reference_available": start <= index < end,
                         "camera_mode": "wide", "zoom_factor": 1, "crop_x_px": 0, "crop_y_px": 0,
                         "crop_width_px": display_size[0], "crop_height_px": display_size[1],
                         "no_pose_fallback": not start <= index < end} for index in range(context_start, context_end)]
        _json(folder / f"{clip_id}-context-camera.json", context_rows)
        common["context"] = {"video": f"clips/{context_name}", "track": f"clips/{clip_id}-context-camera.json",
                              "source_frame_start": context_start, "source_frame_end_exclusive": context_end,
                              "frame_count": context_end - context_start, "reference_start_in_context": start - context_start,
                              "reference_end_in_context_exclusive": end - context_start,
                              "boundary_policy": "up to one-second handles, limited by automatic cut candidates and annotated camera-model boundary guards",
                              "full_movement_completeness": "not_established; context is visible footage without inferred missing pose",
                              "validated_decoded_frames": context_probe["decoded_timestamp_count"]}
        result[clip_id] = common
    return result


def run_video(source: Path, reference: Path, out: Path) -> dict[str, Any]:
    source, reference, out = Path(source), Path(reference), Path(out)
    if not source.is_file() or not reference.is_dir():
        raise ValueError("Source file or reference directory missing.")
    manifest = json.loads((reference / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("schema") != "frwf2.motion-reference.bundle.v1":
        raise ValueError("Unsupported reference schema.")
    deadline = check_expiry(manifest)
    metadata = probe(source)
    if metadata["source_sha256"] != manifest["source"]["sha256"]:
        raise ValueError("Source digest does not match the reference annotations.")
    if out.exists() and any(out.iterdir()):
        raise FileExistsError("Output directory must be empty; previous evidence is not overwritten.")
    out.mkdir(parents=True, exist_ok=True)
    metadata.update({"expires_at": deadline, "training_eligible": False, "analysis_resolution": list(ANALYSIS_SIZE),
                     "image_metric_basis": "decoded luma resized to 256x144 with area resampling; relative pixel proxies",
                     "cut_detection_rule": "mean absolute gray delta >=22 AND 32-bin histogram Bhattacharyya distance >=0.22; merge candidate gaps <=2 frames",
                     "limitations": ["Sharpness and exposure proxies are not calibrated capture-quality scores.",
                                     "A cut/duplicate/gap candidate is not a verified scene edit, repeated original frame, or dropped frame.",
                                     "Crop interpolation/upscaling does not recover new image detail.",
                                     "No pose model, actor detector, camera calibration or audio transcription ran."]})
    records, cuts = analyze(source, metadata)
    coverage, keypoints = annotation_coverage(reference, manifest, metadata, records)
    _json(out / "metadata.json", metadata)
    _write_csv(out / "frames.csv", records)
    _json(out / "coverage.json", coverage)
    _write_csv(out / "keypoints.csv", keypoints)
    boundaries = sorted(set([0, *(cut["frame"] for cut in cuts), len(records)]))
    shots = []
    for index, (start, end) in enumerate(zip(boundaries, boundaries[1:])):
        subset = records[start:end]
        shots.append({"shot_id": f"S{index + 1:03d}", "start_frame": start, "end_frame_exclusive": end,
                      "start_pts_s": metadata["pts_s"][start], "end_pts_s": metadata["pts_s"][end] if end < len(records) else metadata["pts_s"][-1] + metadata["median_frame_interval_s"],
                      "frame_count": end - start, "boundary_status": "automatic_cut_candidate_not_semantically_verified",
                      "mean_sharpness_proxy": float(np.mean([row["laplacian_variance_proxy"] for row in subset])),
                      "mean_brightness_0_255": float(np.mean([row["mean_gray_0_255"] for row in subset]))})
    _json(out / "shots.json", {"schema": "frwf2.video-shots.v2", "cuts": cuts, "shots": shots, "semantic_combat_labels_inferred": False})
    _write_csv(out / "edl.csv", shots)
    clips = make_clips(source, reference, manifest, metadata, out,
                       [*(cut["frame"] for cut in cuts), *(guard["frame"] for guard in coverage["camera_boundary_guards"])])
    summary = {
        "schema": "frwf2.video-intake.result.v2", "source_sha256": metadata["source_sha256"],
        "source_resolution": [metadata["display_width"], metadata["display_height"]],
        "decoded_frames_measured": len(records), "duration_s": metadata["metadata_duration_s"],
        "constant_frame_spacing_verified": metadata["constant_frame_spacing_verified"],
        "scene_cut_candidates": len(cuts), "automatic_shot_partitions": len(shots),
        "duplicate_downsample_candidates": sum(row["duplicate_downsample_candidate"] for row in records),
        "timestamp_gap_candidates": len(metadata["gap_candidate_frames"]),
        "source_clips": len(clips), "unique_source_frames_in_motion_reference": len(set(frame for clip in clips.values() for frame in range(clip["source_frame_start"], clip["source_frame_end_exclusive"]))),
        "generated_camera_media": sum(len(clip["cameras"]) for clip in clips.values()),
        "generated_context_media": sum("context" in clip for clip in clips.values()),
        "pose_coverage": coverage,
        "clips": clips, "files": {"metadata": "metadata.json", "measurements": "frames.csv", "shots": "shots.json", "edl": "edl.csv",
                                   "coverage": "coverage.json", "keypoints": "keypoints.csv"},
        "expires_at": deadline, "training_eligible": False, "source_media_copied_unedited": False,
        "processing": {"pose_estimator": None, "audio_transcription": None, "media_interpolation": None,
                       "camera_guidance": "existing manual/interpolated visible 2D annotations"},
    }
    _json(out / "summary.json", summary)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("reference", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    result = run_video(args.source, args.reference, args.out)
    print(json.dumps({key: value for key, value in result.items() if key != "clips"}, indent=2))
