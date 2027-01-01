# tools/refinement-video/motion.py — Build roster-sized review motion without granting gameplay authority.
"""Deterministic 60 Hz motion fitting and forward-time loop export.

The source kit contains hand-digitized 2D observations and authored 3D proxies.
Fitting those proxies does not recover measured 3D motion. Every output retains
that distinction. Exact catalog stature, shoulder width and hip width are used;
the internal segment proportions are a documented reference-rig assumption.
"""
from __future__ import annotations

import base64
import csv
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import re
from typing import Any

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation, Slerp

FPS = 60
SMOOTHING_SIGMAS = (0., .65, 1.1, 1.8)
SOURCE_CHANGE_RMS_HEIGHT_FRACTION = .03
SOURCE_CHANGE_MAX_HEIGHT_FRACTION = .15
JOINTS = ["pelvis", "chest", "head", "near_shoulder", "near_elbow", "near_wrist",
          "far_shoulder", "far_elbow", "far_wrist", "near_hip", "near_knee",
          "near_ankle", "far_hip", "far_knee", "far_ankle"]
BONES = [(0, 1), (1, 2), (1, 3), (3, 4), (4, 5), (1, 6), (6, 7),
         (7, 8), (0, 9), (9, 10), (10, 11), (0, 12), (12, 13), (13, 14)]
LIMITATIONS = [
    "Source 3D is an authored proxy; no calibrated video-to-3D estimator ran.",
    "Full stature, shoulder and hip widths match catalog targets in the rest rig; segment proportions are authored, not fitted source-GLB measurements.",
    "Near/far branches are not verified anatomical left/right. Native bone mapping remains an explicit review step.",
    "Constant-length kinematic projection and a floor envelope are not contact IK, joint-limit qualification, balance, or collision simulation.",
    "Filtering is scored after support assumptions, with explicit source-change limits; numerical continuity does not establish anatomical or source fidelity.",
    "No hits, damage, forces, model training, or authoritative FRWF2 match outcomes are inferred.",
]


def _json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n")


def _finite(value: Any, shape: tuple[int, ...] | None = None) -> np.ndarray:
    result = np.asarray(value, dtype=np.float64)
    if not np.isfinite(result).all() or (shape is not None and result.shape != shape):
        raise ValueError(f"Expected finite coordinates with shape {shape}; got {result.shape}")
    return result


def _safe_id(value: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,63}", value):
        raise ValueError("Unsafe clip or actor identifier")
    return value


def assert_unexpired(expires_at: str, now: datetime | None = None) -> None:
    deadline = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
    if deadline.tzinfo is None:
        raise ValueError("Retention deadline must contain a timezone")
    if (now or datetime.now(timezone.utc)) >= deadline:
        raise ValueError("Source-derived motion has expired; the original deadline is not renewed")


def rest_rig(profile: dict[str, Any]) -> dict[str, Any]:
    """Create a reference rig with an exact catalog-sized standing envelope."""
    p = profile["physics"]
    height, shoulder, hip, reach = [float(p[k]) for k in
                                  ("standingHeightM", "shoulderWidthM", "hipWidthM", "reachM")]
    if not all(math.isfinite(x) and x > 0 for x in (height, shoulder, hip, reach)):
        raise ValueError("Catalog dimensions must be positive and finite")
    head_radius, foot_radius, hand_radius = height * .065, height * .03, height * .025
    arm = (reach - shoulder - 2 * hand_radius) / 2
    if arm <= 0 or shoulder >= height or hip >= height:
        raise ValueError("Inconsistent catalog proportions")
    upper, lower = arm * .52, arm * .48
    q = np.zeros((15, 3), dtype=float)
    q[0] = [0, .52 * height, 0]
    q[1] = [0, .785 * height, 0]
    q[2] = [0, .935 * height, 0]
    for shoulder_i, elbow_i, wrist_i, hip_i, knee_i, ankle_i, sign in (
            [(3, 4, 5, 9, 10, 11, -1), (6, 7, 8, 12, 13, 14, 1)]):
        q[shoulder_i] = [sign * shoulder / 2, .785 * height, 0]
        q[elbow_i] = [sign * (shoulder / 2 + upper), .785 * height, 0]
        q[wrist_i] = [sign * (shoulder / 2 + upper + lower), .785 * height, 0]
        q[hip_i] = [sign * hip / 2, .52 * height, 0]
        q[knee_i] = [sign * hip / 2, .275 * height, 0]
        q[ankle_i] = [sign * hip / 2, foot_radius, 0]
    lengths = np.array([np.linalg.norm(q[b] - q[a]) for a, b in BONES])
    radii = np.full(15, .012 * height)
    radii[2], radii[[5, 8]], radii[[11, 14]] = head_radius, hand_radius, foot_radius
    return {"profile_id": profile["id"], "standing_height_m": height,
            "shoulder_width_m": shoulder, "hip_width_m": hip, "reach_m": reach,
            "head_radius_m": head_radius, "joint_radii_m": radii.tolist(),
            "rest_xyz": q.tolist(), "bone_lengths_m": lengths.tolist(),
            "rest_visual_height_m": float(q[2, 1] + head_radius),
            "floor_m": 0, "units": "m", "axes": {"up": "+Y", "forward": "+Z"},
            "proportion_basis": "authored reference rig; exact catalog height/shoulder/hip/reach envelope, not fitted GLB segment measurements"}


def _unit(vector: np.ndarray, fallback: np.ndarray) -> np.ndarray:
    length = float(np.linalg.norm(vector))
    if length > 1e-9:
        return vector / length
    fallback_length = float(np.linalg.norm(fallback))
    return fallback / max(fallback_length, 1e-9)


def project_fixed(pose: np.ndarray, rig: dict[str, Any], floor: bool = True) -> tuple[np.ndarray, float]:
    """Project branch directions onto fixed lengths; preserve a complete floor envelope."""
    src = _finite(pose, (15, 3))
    rest = np.asarray(rig["rest_xyz"])
    lens = {(a, b): length for (a, b), length in zip(BONES, rig["bone_lengths_m"])}
    q = np.empty_like(src)
    q[0] = src[0]
    trunk = _unit(src[1] - src[0], rest[1] - rest[0])
    q[1] = q[0] + trunk * lens[0, 1]
    q[2] = q[1] + _unit(src[2] - src[1], trunk) * lens[1, 2]
    for near, far, center, width in [(3, 6, 1, rig["shoulder_width_m"]),
                                   (9, 12, 0, rig["hip_width_m"])]:
        axis = src[near] - src[far]
        axis -= np.dot(axis, trunk) * trunk
        fallback = np.cross(trunk, np.array([0., 0., 1.]))
        if np.linalg.norm(fallback) < 1e-8:
            fallback = np.cross(trunk, np.array([1., 0., 0.]))
        axis = _unit(axis, -fallback)
        q[near] = q[center] + axis * width / 2
        q[far] = q[center] - axis * width / 2
    for a, b in [(3, 4), (4, 5), (6, 7), (7, 8), (9, 10), (10, 11), (12, 13), (13, 14)]:
        q[b] = q[a] + _unit(src[b] - src[a], rest[b] - rest[a]) * lens[a, b]
    correction = max(0., float(np.max(np.asarray(rig["joint_radii_m"]) - q[:, 1]))) if floor else 0.
    q[:, 1] += correction
    return q, correction


def _project_series(array: np.ndarray, rigs: list[dict]) -> tuple[np.ndarray, np.ndarray]:
    result = np.empty_like(array)
    lifts = np.zeros(array.shape[:2])
    for f in range(len(array)):
        for a, rig in enumerate(rigs):
            result[f, a], lifts[f, a] = project_fixed(array[f, a], rig)
    return result, lifts


def _estimated_stature(poses: np.ndarray) -> float:
    # Chain sum remains meaningful for crouches; posed bounding-box height does not.
    torso = np.linalg.norm(poses[:, 1] - poses[:, 0], axis=-1)
    neck = np.linalg.norm(poses[:, 2] - poses[:, 1], axis=-1)
    legs = []
    for hip, knee, foot in [(9, 10, 11), (12, 13, 14)]:
        legs.append(np.linalg.norm(poses[:, knee] - poses[:, hip], axis=-1) +
                    np.linalg.norm(poses[:, foot] - poses[:, knee], axis=-1))
    value = float(np.median(torso + neck + np.mean(legs, axis=0))) / .905
    if value < .05:
        raise ValueError("Cannot infer an authored source-rig scale from degenerate chains")
    return value


def _ease_source_times(nframes: int, fps: float, output_fps: int = FPS) -> np.ndarray:
    duration = (nframes - 1) / fps
    ticks = int(round(duration * output_fps)) + 1
    times = np.linspace(0, duration, ticks)
    margin = min(.16, duration / 4)
    if margin > 0:
        left = times < margin
        u = times[left] / margin
        times[left] = margin * (2 * u * u - u * u * u)
        right = times > duration - margin
        u = (duration - times[right]) / margin
        times[right] = duration - margin * (2 * u * u - u * u * u)
    return times


def resample_pts(source_times, array, times):
    """Shape-preserving interpolation shared with nonuniform image annotations."""
    return PchipInterpolator(source_times, array, axis=0)(np.clip(times, source_times[0], source_times[-1]))


def _resample(array: np.ndarray, times: np.ndarray, input_fps: float, method: str = "linear") -> np.ndarray:
    source_times = np.arange(len(array)) / input_fps
    if method == "pchip":
        return resample_pts(source_times, array, times)
    if method != "linear":
        raise ValueError("Unknown motion interpolation method")
    flat = array.reshape(len(array), -1)
    values = np.stack([np.interp(times, source_times, col) for col in flat.T], axis=-1)
    return values.reshape((len(times),) + array.shape[1:])


def _source_sample_mask(clip: dict, times: np.ndarray) -> np.ndarray:
    """Source linkage is a selection denominator, never a claim of observed 3D."""
    return np.array([not _source_lineage(clip, float(t))["synthetic"] for t in times], dtype=bool)


def _window_kinematics(poses: np.ndarray, sample_mask: np.ndarray) -> dict[str, Any]:
    """A derivative contributes only when all its samples belong to this scope."""
    result = {"frame_count": int(sample_mask.sum())}
    for order, name, unit in [(1, "speed", "m_s"), (2, "acceleration", "m_s2"), (3, "jerk", "m_s3")]:
        count = max(0, len(poses) - order)
        valid = np.ones(count, dtype=bool)
        for offset in range(order + 1):
            valid &= sample_mask[offset:offset + count]
        values = (np.diff(poses, n=order, axis=0) * FPS**order)[valid]
        result[f"{name}_window_count"] = int(valid.sum())
        result[f"joint_{name}_rms_{unit}"] = float(np.sqrt(np.mean(values * values))) if values.size else None
    return result


def _source_change(poses: np.ndarray, baseline: np.ndarray, source: np.ndarray,
                   sample_mask: np.ndarray, actors: list[str], rigs: list[dict]) -> tuple[dict, list[str]]:
    """Bound extra filtering change separately from required rig/support changes."""
    report, rejected = {}, []
    for a, actor in enumerate(actors):
        height = rigs[a]["standing_height_m"]
        delta = np.linalg.norm((poses - baseline)[sample_mask, a], axis=-1)
        total = np.linalg.norm((poses - source)[sample_mask, a], axis=-1)
        rms = float(np.sqrt(np.mean(delta * delta))) if delta.size else 0.
        maximum = float(delta.max()) if delta.size else 0.
        rms_limit = SOURCE_CHANGE_RMS_HEIGHT_FRACTION * height
        max_limit = SOURCE_CHANGE_MAX_HEIGHT_FRACTION * height
        passed = rms <= rms_limit + 1e-12 and maximum <= max_limit + 1e-12
        report[actor] = {"sampled_frames": int(sample_mask.sum()),
                         "additional_joint_displacement_rms_m": rms,
                         "additional_joint_displacement_max_m": maximum,
                         "additional_joint_displacement_rms_limit_m": rms_limit,
                         "additional_joint_displacement_max_limit_m": max_limit,
                         "total_proxy_joint_displacement_rms_m": float(np.sqrt(np.mean(total * total))) if total.size else None,
                         "total_proxy_joint_displacement_max_m": float(total.max()) if total.size else None,
                         "within_additional_change_limits": passed}
        if not passed:
            rejected.append(f"{actor}: additional source-proxy change exceeds review limit")
    return report, rejected


def kinematic_metrics(poses: np.ndarray, rigs: list[dict], fps: int = FPS) -> dict[str, Any]:
    lengths = np.stack([np.linalg.norm(poses[:, :, b] - poses[:, :, a], axis=-1) for a, b in BONES], axis=-1)
    target = np.array([r["bone_lengths_m"] for r in rigs])
    radii = np.array([r["joint_radii_m"] for r in rigs])
    clearance = poses[..., 1] - radii[None, :, :]
    velocity = np.diff(poses, axis=0) * fps
    acceleration = np.diff(velocity, axis=0) * fps
    jerk = np.diff(acceleration, axis=0) * fps
    rms = lambda x: float(np.sqrt(np.mean(x * x))) if x.size else 0.
    return {"max_bone_length_error_m": float(np.max(np.abs(lengths - target))),
            "bone_length_temporal_std_max_m": float(np.std(lengths, axis=0).max()),
            "min_joint_envelope_clearance_m": float(clearance.min()),
            "floor_penetrating_joint_samples": int(np.sum(clearance < -1e-7)),
            "joint_speed_rms_m_s": rms(velocity),
            "joint_speed_p95_m_s": float(np.percentile(np.linalg.norm(velocity,axis=-1),95)) if len(velocity) else 0.,
            "joint_acceleration_rms_m_s2": rms(acceleration),
            "joint_jerk_rms_m_s3": rms(jerk),
            "root_speed_max_m_s": float(np.linalg.norm(velocity[:, :, 0], axis=-1).max()) if len(velocity) else 0.,
            "measurement_basis": "computed from authored candidate positions; not measured performer physics"}


def loop_metrics(poses: np.ndarray, fps: int = FPS) -> dict[str, float | str | bool]:
    seam = poses[0] - poses[-1]
    before, after = poses[-1] - poses[-2], poses[1] - poses[0]
    normmax = lambda x: float(np.max(np.linalg.norm(x, axis=-1)))
    return {"position_gap_max_m": normmax(seam), "last_adjacent_step_max_m": normmax(before),
            "first_adjacent_step_max_m": normmax(after),
            "boundary_velocity_difference_max_m_s": normmax((after - before) * fps),
            "boundary_acceleration_max_m_s2": max(normmax((seam - before) * fps**2), normmax((after - seam) * fps**2)),
            "closing_frame_duplicated": bool(np.array_equal(poses[0], poses[-1])),
            "definition": "periodic final-to-first step plus neighboring steps; endpoint identity alone is not the gate"}


def load_clip(payload: dict[str, Any]) -> tuple[np.ndarray, list[str], float]:
    """Accept reference proxies or explicitly unit-labelled supplied 3D joint tracks."""
    schema = payload.get("schema")
    if schema not in {"frwf2.motion-reference.clip.v1", "frwf2.mocap.joint-tracks.v1"}:
        raise ValueError("Unsupported input clip schema")
    _safe_id(payload["id"])
    if payload.get("joint_order") != JOINTS:
        raise ValueError("Joint mapping must explicitly match the 15-joint reference order")
    fps = float(payload["fps"])
    if not math.isfinite(fps) or not 1 <= fps <= 240:
        raise ValueError("Invalid source sampling frequency")
    frames = payload["frames"]
    if not 3 <= len(frames) <= 60 * 60 * 10:
        raise ValueError("Clip requires 3–36000 samples")
    actors = [_safe_id(a["actor"]) for a in frames[0]["actors"]]
    if not 1 <= len(actors) <= 4 or len(set(actors)) != len(actors):
        raise ValueError("Stable unique actors are required")
    for index, f in enumerate(frames):
        if f.get("frame", index) != index or [a["actor"] for a in f["actors"]] != actors:
            raise ValueError("Non-contiguous frames or changing actor identity")
        if "time_s" in f and abs(float(f["time_s"]) - index / fps) > max(.00051, 1 / fps / 20):
            raise ValueError("Input tracks must have declared uniform timestamps")
    array = _finite([[a["xyz"] for a in f["actors"]] for f in frames], (len(frames), len(actors), 15, 3))
    if schema == "frwf2.mocap.joint-tracks.v1":
        units = payload.get("coordinate_system", {}).get("units")
        if units not in {"m", "cm", "mm"}:
            raise ValueError("Supplied 3D tracks require explicit m, cm, or mm units")
        coord = payload["coordinate_system"]
        if coord.get("up") != "+Y" or coord.get("handedness") != "right":
            raise ValueError("Convert supplied tracks explicitly to right-handed +Y up")
        array *= {"m": 1, "cm": .01, "mm": .001}[units]
    return array, actors, fps


def _source_lineage(clip: dict, source_t: float) -> dict[str, Any]:
    f = source_t * float(clip["fps"])
    lo = int(math.floor(f + 1e-10))
    hi = min(len(clip["frames"]) - 1, int(math.ceil(f - 1e-10)))
    lo = min(lo, len(clip["frames"]) - 1)
    a, b = clip["frames"][lo], clip["frames"][hi]
    af, bf = a.get("source_frame"), b.get("source_frame")
    source_frame = None if af is None or bf is None else float(af + (bf - af) * (f - lo))
    basis = ("normalized_authored_source_proxy" if source_frame is not None else
             "normalized_supplied_3d_tracks" if clip["schema"] == "frwf2.mocap.joint-tracks.v1" else "synthetic_inherited")
    motion_frame_a,motion_frame_b=a.get("source_motion_frame"),b.get("source_motion_frame")
    motion_frame=None if motion_frame_a is None or motion_frame_b is None else float(motion_frame_a+(motion_frame_b-motion_frame_a)*(f-lo))
    motion_time_a,motion_time_b=a.get("source_motion_time_s"),b.get("source_motion_time_s")
    motion_time=None if motion_time_a is None or motion_time_b is None else float(motion_time_a+(motion_time_b-motion_time_a)*(f-lo))
    return {"source_frame": source_frame,
            "source_time_s": source_frame / float(clip["fps"]) if source_frame is not None else None,
            "source_motion_frame":motion_frame,"source_motion_time_s":motion_time,
            "input_sample_span": [lo, hi], "input_time_s": source_t,
            "pose_basis": basis, "phase": a.get("telemetry", {}).get("phase", "supplied_motion"),
            "synthetic": source_frame is None and clip["schema"] != "frwf2.mocap.joint-tracks.v1"}


def _observations(clip: dict, lineage: dict, actor_index: int) -> dict[str, Any]:
    """Keep 2D visibility distinct from the always-authored depth in this kit."""
    span = lineage["input_sample_span"]
    if span is None or lineage["synthetic"]:
        return {"observed_2d_mask": [False] * 15, "observation_2d_status": ["not_source"] * 15,
                "observed_3d_mask": [False] * 15,
                "supplied_3d_mask": [False] * 15,
                "joint_fill_reason": [lineage["pose_basis"]] * 15}
    lo, hi = span
    a, b = [clip["frames"][f]["actors"][actor_index] for f in (lo, hi)]
    if clip["schema"] == "frwf2.mocap.joint-tracks.v1":
        calibrated = bool(clip.get("capture", {}).get("calibrated_3d", False))
        observed = [bool(x) for x in a.get("observed_mask", [False] * 15)]
        observed_b = b.get("observed_mask", [False] * 15)
        if len(observed) != 15 or len(observed_b) != 15:
            raise ValueError("Supplied capture visibility mask must contain 15 joints")
        return {"observed_2d_mask": [False] * 15, "observation_2d_status": ["not_supplied"] * 15,
                "observed_3d_mask": [calibrated and x and bool(y) for x,y in zip(observed,observed_b)],
                "supplied_3d_mask": [x and bool(y) for x,y in zip(observed,observed_b)],
                "calibration_basis":"declared in supplied capture metadata; not independently verified",
                "joint_fill_reason": ["retargeted_supplied_3d" if calibrated and x and bool(y) else "supplied_3d_unverified_or_missing" for x,y in zip(observed,observed_b)]}
    visible = {"manual_visible", "interpolated_visible"}
    sa, sb = a.get("image_status", ["not_source"]*15), b.get("image_status", ["not_source"]*15)
    observed = [x in visible and y in visible for x,y in zip(sa,sb)]
    statuses = ["manual_visible" if lo == hi and sa[j] == "manual_visible" else
                "interpolated_visible" if observed[j] else "estimated_occluded" for j in range(15)]
    return {"observed_2d_mask": observed, "observation_2d_status": statuses,
            "observed_3d_mask": [False] * 15,
            "supplied_3d_mask": [False] * 15,
            "joint_fill_reason": ["observed_2d_with_authored_depth_and_rig_fit" if x else "occluded_joint_authored_and_rig_fit" for x in observed]}


def _neutral_guard(rig: dict, position: np.ndarray, facing: np.ndarray) -> np.ndarray:
    """Author a neutral staging pose; it is never called an observed move endpoint."""
    height = rig["standing_height_m"]
    forward = _unit(np.array([facing[0],0,facing[2]]), np.array([0.,0.,1.]))
    near = -np.cross(np.array([0.,1.,0.]),forward)
    up = np.array([0.,1.,0.])
    q=np.array(rig["rest_xyz"])
    q[0]=np.array([position[0],.52*height,position[2]])
    q[1]=q[0]+up*.265*height;q[2]=q[1]+up*.15*height
    for sh,el,wr,hip,kn,ank,sign in [(3,4,5,9,10,11,1),(6,7,8,12,13,14,-1)]:
        q[sh]=q[1]+near*sign*rig["shoulder_width_m"]/2
        q[el]=q[sh]+forward*.10*height-up*.14*height
        q[wr]=q[el]+forward*.12*height+up*.13*height
        q[hip]=q[0]+near*sign*rig["hip_width_m"]/2
        q[kn]=q[hip]+forward*.045*height-up*.245*height
        q[ank]=q[hip]+near*sign*.03*height-up*.49*height
    q,_=project_fixed(q,rig)
    return q


def _slerp_vector(start: np.ndarray, end: np.ndarray, u: float) -> np.ndarray:
    a,b=_unit(start,np.array([0.,1.,0.])),_unit(end,np.array([0.,1.,0.]))
    dot=float(np.clip(np.dot(a,b),-1,1))
    if dot>.9995:
        return _unit((1-u)*a+u*b,a)
    # The cross product retains the authored bend plane even near a half turn.
    axis=np.cross(a,b)
    sine=float(np.linalg.norm(axis))
    if sine > 1e-12:
        tangent=np.cross(axis/sine,a)
        angle=math.atan2(sine,dot)
    else:
        # Exact antipodes have no unique plane; choose a sign-invariant tangent
        # so the same arc is traversed when the endpoint order is reversed.
        basis=np.eye(3)[int(np.argmin(np.abs(a)))]
        tangent=_unit(basis-np.dot(basis,a)*a,basis)
        angle=math.pi
    if u == 0:
        return a
    if u == 1:
        return b
    return _unit(a*math.cos(angle*u)+tangent*math.sin(angle*u),a)


def _rig_frame(pose:np.ndarray)->np.ndarray:
    y=_unit(pose[1]-pose[0],np.array([0.,1.,0.]))
    x=pose[6]-pose[3];x=_unit(x-np.dot(x,y)*y,np.array([1.,0.,0.]))
    z=_unit(np.cross(x,y),np.array([0.,0.,1.]));x=np.cross(y,z)
    return np.column_stack([x,y,z])


def _transition(start: np.ndarray, end: np.ndarray, count: int, rigs: list[dict], include_start: bool,
                root_tangents: tuple[np.ndarray,np.ndarray] | None = None,
                angular_neighbors: tuple[np.ndarray | None,np.ndarray | None] | None = None) -> tuple[np.ndarray,np.ndarray]:
    values,lifts=[],[]
    frame_pairs=[(_rig_frame(start[a]),_rig_frame(end[a])) for a in range(len(rigs))]
    rotations=[]
    for first,last in frame_pairs:
        endpoints=Rotation.from_matrix(np.asarray((first,last)))
        quaternions=endpoints.as_quat()
        # Exact half-turns have two equally short arcs. Use a canonical endpoint
        # order at the numerical tie, so reverse playback follows the same arc.
        reverse=(abs(float(np.dot(quaternions[0],quaternions[1]))) <= 1e-12
                 and tuple(first.ravel()) > tuple(last.ravel()))
        rotations.append((Slerp([0,1],endpoints[::-1] if reverse else endpoints),reverse))
    articulated_bones=[(1,2),(3,4),(4,5),(6,7),(7,8),(9,10),(10,11),(12,13),(13,14)]
    # Blend directions in their endpoint torso frames so a rigid body turn does not articulate the limbs.
    local_directions=[{(b,c):(first.T@(start[a,c]-start[a,b]),last.T@(end[a,c]-end[a,b]))
                       for b,c in articulated_bones}
                      for a,(first,last) in enumerate(frame_pairs)]
    # Rig geometry and endpoint hip angles are invariant across output ticks.
    geometry=[({(b,c):length for (b,c),length in zip(BONES,rig["bone_lengths_m"])},
               rig["shoulder_width_m"]/2,rig["hip_width_m"]/2,np.asarray(rig["joint_radii_m"]))
              for rig in rigs]
    hip_arcs=[]
    for a,frames in enumerate(frame_pairs):
        angles=[]
        for pose,frame in zip((start[a],end[a]),frames):
            axis=_unit(pose[9]-pose[12],-frame[:,0])
            angles.append(math.atan2(np.dot(axis,frame[:,2]),np.dot(axis,frame[:,0])))
        difference=angles[1]-angles[0]
        # Preserve the signed half-turn convention when endpoints are reversed.
        hip_arcs.append((angles[0],math.atan2(math.sin(difference),math.cos(difference))))
    if root_tangents is not None:
        # Monotone quintic control points bound each axis to its anchor interval.
        delta=end[:,0]-start[:,0]
        direction=np.sign(delta)
        limit=2.5*np.abs(delta)
        first,last=(np.clip(tangent*count*direction,0,limit) for tangent in root_tangents)
        total=first+last
        factor=np.divide(limit,total,out=np.ones_like(limit),where=total>limit)
        first,last=first*factor*direction,last*factor*direction
    angular_start=np.zeros(len(rigs));angular_end=np.zeros(len(rigs))
    if angular_neighbors is not None:
        # Match only the component of neighboring angular motion along the chosen shortest torso arc.
        # The midpoint disambiguates which arc Slerp selected at a half turn.
        previous,following=angular_neighbors
        for a,(begin,finish) in enumerate(frame_pairs):
            rotation,_=rotations[a]
            arc=2*Rotation.from_matrix(begin.T@rotation([.5]).as_matrix()[0]).as_rotvec()
            angle=float(np.linalg.norm(arc))
            if angle<=1e-10:
                continue
            axis=arc/angle
            before=(-Rotation.from_matrix(begin.T@_rig_frame(previous[a])).as_rotvec()
                    if previous is not None else np.zeros(3))
            after=(Rotation.from_matrix(finish.T@_rig_frame(following[a])).as_rotvec()
                   if following is not None else np.zeros(3))
            # Monotone quintic control points prevent reversing or overshooting the endpoint orientation.
            v0,v1=np.clip(np.array([np.dot(before,axis),np.dot(after,axis)])*count/angle,0,2.5)
            scale=2.5/(v0+v1) if v0+v1>2.5 else 1.
            angular_start[a],angular_end[a]=v0*scale,v1*scale
    indices=range(count) if include_start else range(1,count)
    for j in indices:
        u=j/count;eased=6*u**5-15*u**4+10*u**3
        q=np.empty_like(start);lift=[]
        for a,(lengths,shoulder_half,hip_half,radii) in enumerate(geometry):
            q[a,0]=start[a,0]*(1-eased)+end[a,0]*eased
            if root_tangents is not None:
                q[a,0]+=first[a]*(u-6*u**3+8*u**4-3*u**5)+last[a]*(-4*u**3+7*u**4-3*u**5)
            rotation,reverse=rotations[a]
            phase=float(np.clip(eased+angular_start[a]*(u-6*u**3+8*u**4-3*u**5)+angular_end[a]*(-4*u**3+7*u**4-3*u**5),0.,1.))
            basis=rotation([1-phase if reverse else phase]).as_matrix()[0]
            q[a,1]=q[a,0]+basis[:,1]*lengths[0,1]
            q[a,2]=q[a,1]+(basis@_slerp_vector(*local_directions[a][1,2],eased))*lengths[1,2]
            q[a,3]=q[a,1]-basis[:,0]*shoulder_half
            q[a,6]=q[a,1]+basis[:,0]*shoulder_half
            angle=hip_arcs[a][0]+eased*hip_arcs[a][1]
            hipaxis=basis[:,0]*math.cos(angle)+basis[:,2]*math.sin(angle)
            q[a,9]=q[a,0]+hipaxis*hip_half
            q[a,12]=q[a,0]-hipaxis*hip_half
            for b,c in [(3,4),(4,5),(6,7),(7,8),(9,10),(10,11),(12,13),(13,14)]:
                q[a,c]=q[a,b]+(basis@_slerp_vector(*local_directions[a][b,c],eased))*lengths[b,c]
            correction=max(0.,float(np.max(radii-q[a,:,1])))
            q[a,:,1]+=correction;lift.append(correction)
        values.append(q);lifts.append(lift)
    return np.asarray(values),np.asarray(lifts)


def _refit_synthetic_phases(poses: np.ndarray, lifts: np.ndarray, times: np.ndarray, clip: dict, rigs: list[dict]) -> tuple[np.ndarray, np.ndarray, list[dict]]:
    """Refit only generated interiors between preserved source and authored anchors."""
    mask=np.array([_source_lineage(clip,float(t))["synthetic"] for t in times])
    result=poses.copy();result_lifts=lifts.copy();spans=[];i=0
    while i<len(mask):
        if not mask[i]:
            i+=1;continue
        start=i
        while i+1<len(mask) and mask[i+1]:
            i+=1
        end=i
        first=max(0,start-1)
        last=min(len(mask)-1,end+1)
        anchors={first,last}
        for event in clip.get("events",[]):
            event_time=float(event["frame"])/float(clip["fps"])
            index=int(np.argmin(np.abs(times-event_time)))
            if first<index<last:
                anchors.add(index)
        anchors=sorted(anchors)
        for a,b in zip(anchors,anchors[1:]):
            if b>a+1:
                # Both boundary poses and their original floor receipts are immutable.
                # Use only adjacent source-linked output ticks; authored events retain their existing timing.
                previous=poses[a-1] if a>0 and not mask[a] and not mask[a-1] else None
                following=poses[b+1] if b+1<len(mask) and not mask[b] and not mask[b+1] else None
                incoming=(poses[a,:,0]-previous[:,0] if previous is not None else np.zeros_like(poses[a,:,0]))
                outgoing=(following[:,0]-poses[b,:,0] if following is not None else np.zeros_like(poses[b,:,0]))
                values,corrections=_transition(poses[a],poses[b],b-a,rigs,False,(incoming,outgoing),(previous,following))
                result[a+1:b]=values
                result_lifts[a+1:b]=corrections
        spans.append({"start_body_frame":start,"end_body_frame_exclusive":end+1,"phase_anchor_body_frames":anchors,
                      "basis":"spherical interpolation with bounded source-adjacent root and torso-arc tangents between preserved anchors; generated interiors only"})
        i+=1
    return result,result_lifts,spans


def _two_bone(start:np.ndarray,target:np.ndarray,first:float,second:float,bend_hint:np.ndarray)->tuple[np.ndarray,np.ndarray]:
    direction=_unit(target-start,np.array([0.,-1.,0.]))
    distance=float(np.linalg.norm(target-start))
    distance=min(first+second-1e-8,max(abs(first-second)+1e-8,distance))
    end=start+direction*distance
    along=(first*first-second*second+distance*distance)/(2*distance)
    radius=math.sqrt(max(0.,first*first-along*along))
    bend=bend_hint-start; bend-=np.dot(bend,direction)*direction
    if np.linalg.norm(bend)<1e-8:
        bend=np.cross(direction,np.eye(3)[int(np.argmin(abs(direction)))])
    middle=start+along*direction+radius*_unit(bend,np.array([1.,0.,0.]))
    return middle,end


def _low_support_pose(pose:np.ndarray,rig:dict,forward_vector:list[float])->np.ndarray:
    """Author a hands-and-one-knee pose when an explicit review hint requests it."""
    h=rig["standing_height_m"];r=np.array(rig["joint_radii_m"])
    forward=_finite(forward_vector,(3,));forward[1]=0
    if np.linalg.norm(forward)<1e-8:
        raise ValueError("An authored support pose needs an explicit horizontal forward direction")
    forward=_unit(forward,np.array([0.,0.,1.]));up=np.array([0.,1.,0.]);near=-np.cross(up,forward)
    lengths={(a,b):v for (a,b),v in zip(BONES,rig["bone_lengths_m"])}
    q=np.empty((15,3));q[0]=[pose[0,0],.25*h,pose[0,2]]
    trunk=forward*math.sin(math.radians(70))+up*math.cos(math.radians(70))
    q[1]=q[0]+trunk*lengths[0,1]
    q[2]=q[1]+_unit(forward*.5+up*.86,up)*lengths[1,2]
    for sh,el,wr,hip,kn,ank,sign in [(3,4,5,9,10,11,1),(6,7,8,12,13,14,-1)]:
        q[sh]=q[1]+near*sign*rig["shoulder_width_m"]/2
        target=q[sh]+forward*.08*h;target[1]=r[wr]
        q[el],q[wr]=_two_bone(q[sh],target,lengths[sh,el],lengths[el,wr],pose[el])
        q[hip]=q[0]+near*sign*rig["hip_width_m"]/2
        if sign==1:
            drop=q[hip,1]-r[kn]
            run=math.sqrt(max(0.,lengths[hip,kn]**2-drop**2))
            q[kn]=q[hip]+forward*run-up*drop
            rise=r[ank]-q[kn,1]
            run=math.sqrt(max(0.,lengths[kn,ank]**2-rise**2))
            q[ank]=q[kn]-forward*run+up*rise
        else:
            target=q[hip]+forward*.32*h+near*sign*.05*h;target[1]=r[ank]
            q[kn],q[ank]=_two_bone(q[hip],target,lengths[hip,kn],lengths[kn,ank],q[hip]+forward*.2*h-up*.18*h)
    q[:,1]+=max(0.,float(np.max(r-q[:,1])))
    return q


def apply_support_hints(poses:np.ndarray,times:np.ndarray,input_fps:float,actors:list[str],rigs:list[dict],hints:dict|None)->tuple[np.ndarray,list[list[dict]]]:
    """Opt-in support assumptions; absent hints preserve airborne and supplied root trajectories."""
    result=poses.copy();records=[[{"mode":"unconstrained","assumed":False,"contact_verified":False,"root_adjustment_m":0.} for _ in actors] for _ in poses]
    if not hints:
        return result,records
    if hints.get("basis")!="authored_visual_review_assumption":
        raise ValueError("Support hints must explicitly declare their authored assumption basis")
    grounded=hints.get("grounded_actors",[])
    if any(a not in actors for a in grounded):
        raise ValueError("Unknown grounded actor")
    for f,source_t in enumerate(times):
        for a,actor in enumerate(actors):
            q=result[f,a];before=q[0].copy();mode="unconstrained";weight=0.
            for hint in hints.get("postures",[]):
                if hint.get("actor")!=actor:
                    continue
                start,hold,end=[float(hint[k]) for k in ("start_input_frame","hold_until_input_frame","end_input_frame")]
                if not 0<=start<=hold<end:
                    raise ValueError("Support posture bounds must be ordered source-sample indices")
                sample=source_t*input_fps
                if start<=sample<end:
                    if hint.get("mode")!="low_hands_and_knee":
                        raise ValueError("Unsupported authored support posture")
                    weight=1. if sample<=hold else 1.-(3*((sample-hold)/(end-hold))**2-2*((sample-hold)/(end-hold))**3)
                    target=_low_support_pose(q,rigs[a],hint["forward"])
                    q,_=project_fixed(q*(1-weight)+target*weight,rigs[a])
                    mode="authored_low_hands_and_knee"
            if actor in grounded:
                clearance=float(np.min(q[:,1]-np.asarray(rigs[a]["joint_radii_m"])))
                q[:,1]-=clearance
                if mode=="unconstrained":mode="authored_nearest_envelope_grounding"
            result[f,a]=q
            records[f][a]={"mode":mode,"assumed":mode!="unconstrained","contact_verified":False,
                           "pose_weight":weight,"root_adjustment_m":float(q[0,1]-before[1]),
                           "hand_envelope_clearance_m":[float(q[j,1]-rigs[a]["joint_radii_m"][j]) for j in (5,8)],
                           "near_knee_envelope_clearance_m":float(q[10,1]-rigs[a]["joint_radii_m"][10]),
                           "basis":"authored support-plane assumption; not observed 3D contact"}
    return result,records


def fit_clip(clip: dict, profiles: dict[str, dict], expires_at: str, bridge_seconds: float = 3., support_hints:dict|None=None) -> tuple[dict, dict]:
    assert_unexpired(expires_at)
    is_mocap=clip.get("schema")=="frwf2.mocap.joint-tracks.v1"
    raw, actors, fps = load_clip(clip)
    rigs = [rest_rig(profiles[a]) for a in actors]
    scales = [r["standing_height_m"] / _estimated_stature(raw[:, a]) for a, r in enumerate(rigs)]
    # Pair spacing is scene-level; per-actor proportions are fitted around each pelvis.
    scene_scale = float(np.median(scales))
    initial_center = raw[0, :, 0, :].mean(axis=0)
    initial_center[1] = 0
    scaled = raw.copy()
    for a, scale in enumerate(scales):
        root = (raw[:, a, 0] - initial_center) * scene_scale
        scaled[:, a] = root[:, None, :] + (raw[:, a] - raw[:, a, :1]) * scale
    uniform_times = np.arange(int(round((len(raw) - 1) / fps * FPS)) + 1) / FPS
    input0 = _resample(scaled, uniform_times, fps)
    fixed1, _ = _project_series(input0, rigs)
    times = _ease_source_times(len(raw), fps)
    source_mask = _source_sample_mask(clip, times)
    selection_mask = source_mask if source_mask.any() else np.ones(len(times), dtype=bool)
    selection_basis = "source_linked_action_windows" if source_mask.any() else "authored_body_without_source_linkage"
    source_proxy = _resample(scaled, times, fps)
    smoothing_trials, candidates = [], []
    baseline_supported = None
    objective_key = None
    for sigma in SMOOTHING_SIGMAS:
        smooth = gaussian_filter1d(scaled, sigma=sigma, axis=0, mode="nearest") if sigma else scaled
        for interpolation in ("linear", "pchip"):
            input2 = _resample(smooth, times, fps, interpolation)
            fitted, lift = _project_series(input2, rigs)
            fitted, lift, synthetic_spans = _refit_synthetic_phases(fitted, lift, times, clip, rigs)
            before_support = kinematic_metrics(fitted, rigs)
            fitted, support_records = apply_support_hints(fitted, times, fps, actors, rigs, support_hints)
            metrics = kinematic_metrics(fitted, rigs)
            window_metrics = _window_kinematics(fitted, selection_mask)
            if baseline_supported is None:
                baseline_supported = fitted.copy()
                # Short source islands may support acceleration or speed, but not jerk.
                objective_key = next((key for key in ("joint_jerk_rms_m_s3", "joint_acceleration_rms_m_s2", "joint_speed_rms_m_s")
                                      if window_metrics[key] is not None), None)
            change, rejected = _source_change(fitted, baseline_supported, source_proxy, selection_mask, actors, rigs)
            if metrics["floor_penetrating_joint_samples"] or metrics["max_bone_length_error_m"] > 1e-7:
                rejected.append("joint-envelope or fixed-segment invariant failed")
            if objective_key is None and (sigma or interpolation != "linear"):
                rejected.append("insufficient contiguous source samples to rank a filter")
            smoothing_trials.append({"sigma_input_frames": sigma, "sigma_seconds": sigma / fps,
                                     "interpolation": interpolation,
                                     "body_jerk_before_support_rms_m_s3": before_support["joint_jerk_rms_m_s3"],
                                     "body_jerk_rms_m_s3": metrics["joint_jerk_rms_m_s3"],
                                     "body_acceleration_rms_m_s2": metrics["joint_acceleration_rms_m_s2"],
                                     "min_joint_envelope_clearance_m": metrics["min_joint_envelope_clearance_m"],
                                     "floor_penetrating_joint_samples": metrics["floor_penetrating_joint_samples"],
                                     "selection_window_metrics": window_metrics,
                                     "selection_objective_value": window_metrics[objective_key] if objective_key else 0.,
                                     "source_change": change, "eligible": not rejected, "rejection_reasons": rejected})
            candidates.append((fitted, lift, synthetic_spans, support_records))
    eligible = [i for i, trial in enumerate(smoothing_trials) if trial["eligible"]]
    if not eligible:
        raise ValueError("No motion candidate satisfies fixed-rig, envelope and source-change gates")
    chosen = min(eligible, key=lambda i: (smoothing_trials[i]["selection_objective_value"],
                                         smoothing_trials[i]["body_jerk_rms_m_s3"], i))
    fixed2, lifts, synthetic_spans, support_records = candidates[chosen]
    body_count = len(fixed2)
    # Generated entry and exit create a complete candidate timeline around partial observations.
    guard=[]
    for a,rig in enumerate(rigs):
        facing=fixed2[-1,1-a,0]-fixed2[-1,a,0] if len(actors)==2 else np.array([0.,0.,1.])
        guard.append(_neutral_guard(rig,fixed2[-1,a,0],facing))
    guard=np.asarray(guard)
    entry_count=90
    entry,entry_lifts=_transition(guard,fixed2[0],entry_count,rigs,True)
    # Independent authored pose-space exit: no source samples are played backwards.
    bridge_count = max(60, int(round(bridge_seconds * FPS)))
    bridge,bridge_lifts=_transition(fixed2[-1],guard,bridge_count,rigs,False)
    poses = np.concatenate([entry,fixed2,bridge])
    all_lifts = np.concatenate([entry_lifts,lifts,bridge_lifts])
    rows = []
    previous = poses[-1]
    for i, q in enumerate(poses):
        if entry_count <= i < entry_count+body_count:
            lineage=_source_lineage(clip,float(times[i-entry_count]))
            if lineage["pose_basis"]=="synthetic_inherited":
                lineage["pose_basis"]="synthetic_phase_refit"
        else:
            lineage=(
                   {"source_frame": None, "source_time_s": None, "input_sample_span": None,
                    "source_motion_frame":None,"source_motion_time_s":None,
                    "input_time_s": None, "pose_basis": "synthetic_entry" if i<entry_count else "synthetic_loop_reset",
                    "phase": "authored_entry" if i<entry_count else "authored_exit_and_reset", "synthetic": True})
        speeds = np.linalg.norm((q[:, 0] - previous[:, 0]) * FPS, axis=-1)
        radii = np.array([r["joint_radii_m"] for r in rigs])
        lengths = np.array([[np.linalg.norm(q[a, c] - q[a, b]) for b, c in BONES] for a in range(len(actors))])
        target = np.array([r["bone_lengths_m"] for r in rigs])
        separation = float(np.linalg.norm(q[0, 0] - q[1, 0])) if len(actors) >= 2 else None
        frame = {"frame": i, "time_s": i / FPS, **lineage,
                 "actors": [{"actor": a, "profile_id": rigs[n]["profile_id"],
                             "xyz": q[n].round(7).tolist(), "xyz_status": lineage["pose_basis"],
                             "standing_height_m": rigs[n]["standing_height_m"],
                             "bone_swing_quaternions_world_xyzw":[_quaternion_y(q[n,c]-q[n,b]).round(7).tolist() for b,c in BONES],
                             "rotation_basis":"world swing of +Y to bone direction; axial twist unknown, not native local joint rotations",
                             "support_assumption":support_records[i-entry_count][n] if entry_count<=i<entry_count+body_count else {"mode":"authored_transition","assumed":True,"contact_verified":False},
                             **_observations(clip,lineage,n)} for n, a in enumerate(actors)],
                 "telemetry": {"basis": "kinematic_candidate", "phase": lineage["phase"],
                               "pelvis_height_m": q[:, 0, 1].tolist(), "pelvis_speed_m_s": speeds.tolist(),
                               "pelvis_separation_m": separation,
                               "minimum_joint_envelope_clearance_m": float(np.min(q[..., 1] - radii)),
                               "max_bone_length_error_m": float(np.max(np.abs(lengths - target))),
                               "floor_projection_m": all_lifts[i].tolist(), "contact_verified": False,
                               "floor_projection_basis":"upward correction in the last geometric projection pass; not cumulative displacement or ground contact",
                               "collision_event": None, "training_eligible": False}}
        rows.append(frame); previous = q
    coverage={}
    for a,actor in enumerate(actors):
        source_actor_samples=[f["actors"][a] for f in clip["frames"]]
        supplied_joint_samples=sum(sum(bool(x) for x in x.get("observed_mask",[])) for x in source_actor_samples)
        manually_marked=sum(sum(s=="manual_visible" for s in x.get("image_status",[])) for x in source_actor_samples)
        interpolated=sum(sum(s=="interpolated_visible" for s in x.get("image_status",[])) for x in source_actor_samples)
        source_2d_slots=sum(15 for f in clip["frames"] if f.get("source_frame") is not None)
        coverage[actor]={"manually_marked_2d_joint_samples":manually_marked,"interpolated_2d_joint_samples":interpolated,
                         "source_linked_2d_joint_slots":source_2d_slots,
                         "visible_or_interpolated_2d_fraction":(manually_marked+interpolated)/source_2d_slots if source_2d_slots else None,
                         "supplied_3d_joint_samples":supplied_joint_samples,
                         "calibrated_3d_independently_verified":False,
                         "denominator_note":"clip samples; derivatives may duplicate the same original observations"}
    iterations = {"iteration_0_scaled_proxy": kinematic_metrics(input0, rigs),
                  "iteration_1_fixed_lengths_and_floor": kinematic_metrics(fixed1, rigs),
                  "iteration_2_smoothed_body": kinematic_metrics(fixed2, rigs),
                  "iteration_2_loop_including_reset": kinematic_metrics(poses, rigs)}
    errors = fixed2 - _resample(scaled, times, fps)
    rms_fit = float(np.sqrt(np.mean(np.square(errors))))
    evaluation = {"clip_id": clip["id"], "iterations": iterations,
                  "loop": loop_metrics(poses), "body_frames": body_count,
                  "synthetic_entry_frames": entry_count,
                  "synthetic_reset_frames": len(bridge),
                  "source_proxy_displacement_rms_m": rms_fit,
                  "source_proxy_displacement_denominator": "all body coordinates, including inherited generated frames; source-only joint distances are reported separately",
                  "source_proxy_displacement_basis": "change from baseline-scaled supplied 3D tracks; not independent ground-truth error" if is_mocap else "change from uniformly scaled authored 3D proxy; not ground-truth error",
                  "source_scale_estimates": dict(zip(actors, scales)), "scene_scale_estimate": scene_scale,
                  "source_scale_basis": "declared input units converted to meters, then median-chain stature fit to roster" if is_mocap else "median chain-length estimate; camera meters are uncalibrated",
                  "floor_projection_max_m": float(all_lifts.max()),
                  "smoothing_trials":smoothing_trials,"selected_smoothing":smoothing_trials[chosen],
                  "smoothing_selection_objective": "lowest final supported derivative RMS over contiguous source-linked windows, within additional source-change limits; generated-only bodies are explicitly separate",
                  "selection_scope": {"basis": selection_basis, "objective_metric": objective_key,
                                      "source_linked_body_frames": int(source_mask.sum()),
                                      "excluded_generated_body_frames": int((~source_mask).sum()) if source_mask.any() else 0,
                                      "entry_and_reset_excluded": True,
                                      "measurement_basis": "authored or supplied track kinematics; source linkage does not validate 3D accuracy"},
                  "source_change_limits": {"basis": "additional filtering/interpolation change from an unsmoothed fixed-rig candidate with the same support assumptions; engineering review caps, not validated fidelity tolerances",
                                           "distance_definition": "Euclidean distance per joint; RMS across selected frames and joints, separately per actor",
                                           "rms_height_fraction": SOURCE_CHANGE_RMS_HEIGHT_FRACTION,
                                           "maximum_height_fraction": SOURCE_CHANGE_MAX_HEIGHT_FRACTION,
                                           "scope": selection_basis,
                                           "selected": smoothing_trials[chosen]["source_change"]},
                  "source_window_metrics": {"scaled_proxy": _window_kinematics(input0, _source_sample_mask(clip, uniform_times)),
                                            "unsmoothed_fixed_supported": _window_kinematics(baseline_supported, source_mask),
                                            "selected_supported": _window_kinematics(fixed2, source_mask)},
                  "body_jerk_change_from_scaled_proxy_percent": 100 * (iterations["iteration_2_smoothed_body"]["joint_jerk_rms_m_s3"] / iterations["iteration_0_scaled_proxy"]["joint_jerk_rms_m_s3"] - 1) if iterations["iteration_0_scaled_proxy"]["joint_jerk_rms_m_s3"] else None,
                  "source_tracking_coverage":coverage,
                  "synthetic_phase_refits":synthetic_spans,
                  "support_hints_applied":support_hints,
                  "support_root_adjustment_max_abs_m":max(abs(x["root_adjustment_m"]) for row in support_records for x in row),
                  "accepted_for": "local kinematic review only",
                  "native_game_validated": False, "training_eligible": False}
    result = {"schema": "frwf2.motion-candidate.clip.v2", "id": clip["id"], "label": clip["label"],
              "parent_schema": clip["schema"], "fps": FPS, "frame_count": len(rows),
              "duration_s": len(rows) / FPS, "body_frames": body_count,
              "entry_frames":entry_count,"action_start_frame":entry_count,"action_end_frame_exclusive":entry_count+body_count,
              "bridge_start_frame": entry_count+body_count, "loop": True,
              "loop_method": "forward-time authored entry/exit with quintic time easing, spherical bone directions and rig frames; no reversed source playback",
              "coordinate_system": {"units": "m", "up": "+Y", "handedness": "right", "forward": "+Z"},
              "joint_order": JOINTS, "bone_indices": BONES, "rigs": dict(zip(actors, rigs)),
              "frames": rows, "evaluation": evaluation,
              "input_capture":clip.get("capture"),"input_conversion":clip.get("conversion"),
              "sequence_completeness":{"timeline_complete":True,"observed_complete_movement":False,
                                       "entry":"authored","action":"supplied 3D sample range; actual complete movement unverified" if clip["schema"]=="frwf2.mocap.joint-tracks.v1" else "partial observed 2D plus authored 3D and inherited extensions",
                                       "recovery_exit":"authored","loop_return":"authored","missing_real_movement_retained_as_gap":True},
              "gap_ledger":[{"start_frame":0,"end_frame_exclusive":entry_count,"reason":"entry absent from selected source section","fill":"authored neutral-to-action transition"},
                            {"start_frame":entry_count,"end_frame_exclusive":entry_count+body_count,"reason":"supplied channels do not verify capture calibration or complete action boundaries" if is_mocap else "depth uncalibrated and some source joints occluded","fill":"per-joint mask and fill reason retained; rig projection"},
                            {"start_frame":entry_count+body_count,"end_frame_exclusive":len(rows),"reason":"complete recovery/exit/reset not observed","fill":"authored forward return to neutral"}],
              "expires_at": expires_at, "training_eligible": False,
              "native_game_validated": False, "source_fidelity_validated": False,
              "limitations": (["Supplied 3D channels were converted and retargeted; capture calibration and movement completeness are unverified."]+LIMITATIONS[1:]) if clip["schema"]=="frwf2.mocap.joint-tracks.v1" else LIMITATIONS}
    return result, evaluation


def _quaternion_y(vector: np.ndarray) -> np.ndarray:
    v = _unit(vector, np.array([0., 1., 0.]))
    dot = float(v[1])
    if dot < -1 + 1e-8:
        return np.array([1., 0., 0., 0.])
    cross = np.array([v[2], 0., -v[0]])
    q = np.r_[cross, 1 + dot]
    return q / max(np.linalg.norm(q), 1e-12)


def export_gltf(clip: dict, path: Path) -> None:
    """Export animated joint geometry in meters; no skinning/native-rig claim."""
    assert_unexpired(clip["expires_at"])
    nodes, meshes, views, accessors, chunks = [], [], [], [], []
    byte_length = 0
    def accessor(array: np.ndarray, kind: str) -> int:
        nonlocal byte_length
        a = np.asarray(array, dtype="<f4")
        padding = (-byte_length) % 4
        if padding:
            chunks.append(b"\0" * padding); byte_length += padding
        data = a.tobytes()
        view_index = len(views)
        views.append({"buffer": 0, "byteOffset": byte_length, "byteLength": len(data)})
        chunks.append(data); byte_length += len(data)
        d = {"bufferView": view_index, "componentType": 5126, "count": len(a), "type": kind}
        if kind in {"SCALAR", "VEC3"}:
            aa = a.reshape(len(a), -1)
            d["min"], d["max"] = aa.min(0).tolist(), aa.max(0).tolist()
        accessors.append(d)
        return len(accessors) - 1
    # An octahedron provides compact geometry with an exact radius envelope.
    v = np.array([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]], dtype=float)
    faces = [(0,2,4),(4,2,1),(1,2,5),(5,2,0),(4,3,0),(1,3,4),(5,3,1),(0,3,5)]
    tri = np.array([v[i] for face in faces for i in face])
    unit_mesh = accessor(tri, "VEC3")
    unit_line = accessor(np.array([[0.,0.,0.],[0.,1.,0.]]), "VEC3")
    colors = [[.13,.76,.96,1],[1,.52,.18,1],[.6,.75,.3,1],[.75,.45,.9,1]]
    actors = list(clip["rigs"])
    poses = np.array([[a["xyz"] for a in f["actors"]] for f in clip["frames"]])
    samplers, channels = [], []
    times = np.arange(len(poses) + 1, dtype=float) / FPS
    time_acc = accessor(times, "SCALAR")
    def animate(node: int, prop: str, values: np.ndarray, kind: str) -> None:
        closing=values[:1].copy()
        if prop=="rotation" and np.dot(values[-1],closing[0])<0:
            closing*=-1
        values = np.concatenate([values, closing])
        out = accessor(values, kind)
        index = len(samplers)
        samplers.append({"input": time_acc, "output": out, "interpolation": "LINEAR"})
        channels.append({"sampler": index, "target": {"node": node, "path": prop}})
    for a, actor in enumerate(actors):
        mesh = len(meshes)
        meshes.append({"primitives": [{"attributes": {"POSITION": unit_mesh}, "material": a}]})
        line_mesh = len(meshes)
        meshes.append({"primitives": [{"attributes": {"POSITION": unit_line}, "material": a, "mode": 1}]})
        radii = clip["rigs"][actor]["joint_radii_m"]
        for j, name in enumerate(JOINTS):
            node = len(nodes)
            nodes.append({"name": f"{actor}.{name}", "mesh": mesh,
                          "translation": poses[0,a,j].tolist(), "scale": [radii[j]]*3})
            animate(node, "translation", poses[:,a,j], "VEC3")
        for begin, end in BONES:
            vec = poses[:,a,end] - poses[:,a,begin]
            quat = np.array([_quaternion_y(x) for x in vec])
            for k in range(1,len(quat)):
                if np.dot(quat[k-1],quat[k]) < 0:
                    quat[k] *= -1
            scale = np.ones((len(poses),3)); scale[:,1] = np.linalg.norm(vec,axis=-1)
            node = len(nodes)
            nodes.append({"name": f"{actor}.{JOINTS[begin]}-{JOINTS[end]}", "mesh": line_mesh})
            animate(node,"translation",poses[:,a,begin],"VEC3")
            animate(node,"rotation",quat,"VEC4")
            animate(node,"scale",scale,"VEC3")
    document = {"asset": {"version": "2.0", "generator": "FRWF2 roster-sized reference pipeline v2"},
                "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes,
                "meshes": meshes, "materials": [{"name": a, "pbrMetallicRoughness": {"baseColorFactor": colors[i], "metallicFactor": 0, "roughnessFactor": 1}, "extensions":{"KHR_materials_unlit":{}}} for i,a in enumerate(actors)],
                "extensionsUsed":["KHR_materials_unlit"], "buffers":[{"byteLength":byte_length,"uri":"data:application/octet-stream;base64,"+base64.b64encode(b"".join(chunks)).decode()}],
                "bufferViews":views,"accessors":accessors,"animations":[{"name":clip["id"]+"_forward_loop","samplers":samplers,"channels":channels}],
                "extras":{"units":"m","schema":clip["schema"],"training_eligible":False,"native_game_validated":False,
                          "expires_at":clip["expires_at"],"representation":"animated joint/bone scene; not a skinned native FRWF2 rig"}}
    _json(path, document)


def run_motion(reference: Path, baseline: Path, out: Path, profile_ids: list[str] | None = None, support_hints:dict|None=None) -> dict[str, Any]:
    reference, baseline, out = Path(reference), Path(baseline), Path(out)
    manifest = json.loads((reference / "manifest.json").read_text())
    expires_at = manifest["private_raw_reference_delete_no_later_than_utc"]
    assert_unexpired(expires_at)
    base = json.loads(baseline.read_text())
    roster = {x["id"]: x for x in base["roster"]}
    profile_ids = profile_ids or base["default_pair"]
    if not profile_ids or any(x not in roster for x in profile_ids):
        raise ValueError("Unknown roster baseline")
    if out.exists() and any(out.iterdir()):
        raise FileExistsError("Motion output must be a new or empty directory")
    out.mkdir(parents=True, exist_ok=True)
    all_clips, evaluations, csv_rows = [], [], []
    for item in manifest["clips"]:
        clip_id = _safe_id(item["id"])
        clip_path = (reference / item["clip_path"]).resolve()
        if not clip_path.is_relative_to(reference.resolve()):
            raise ValueError("Clip path escapes reference bundle")
        source = json.loads(clip_path.read_text())
        actors = [a["actor"] for a in source["frames"][0]["actors"]]
        profiles = {a: roster[profile_ids[i % len(profile_ids)]] for i,a in enumerate(actors)}
        candidate, evaluation = fit_clip(source, profiles, expires_at,support_hints=(support_hints or {}).get("clips",{}).get(clip_id))
        candidate["baseline_revision"] = base["revision"]
        candidate["source_clip_sha256"] = hashlib.sha256(clip_path.read_bytes()).hexdigest()
        _json(out / "clips" / f"{clip_id}.json", candidate)
        export_gltf(candidate, out / "gltf" / f"{clip_id}.gltf")
        evaluations.append(evaluation)
        all_clips.append({"id":clip_id,"label":candidate["label"],"frames":candidate["frame_count"],
                          "duration_s":candidate["duration_s"],"actor_count":len(actors),"body_frames":candidate["body_frames"],
                          "entry_frames":candidate["entry_frames"],"action_start_frame":candidate["action_start_frame"],
                          "bridge_start_frame":candidate["bridge_start_frame"],"clip_path":f"clips/{clip_id}.json",
                          "gltf_path":f"gltf/{clip_id}.gltf","profiles":{a:p["id"] for a,p in profiles.items()},
                          "loop":evaluation["loop"]})
        for f in candidate["frames"]:
            for i,a in enumerate(f["actors"]):
                t = f["telemetry"]
                csv_rows.append({"clip":clip_id,"frame":f["frame"],"time_s":f["time_s"],"actor":a["actor"],
                                 "profile":a["profile_id"],"pose_basis":f["pose_basis"],"phase":f["phase"],
                                 "source_frame":f["source_frame"],"source_time_s":f["source_time_s"],
                                 "pelvis_height_m":t["pelvis_height_m"][i],"pelvis_speed_m_s":t["pelvis_speed_m_s"][i],
                                 "floor_projection_m":t["floor_projection_m"][i],
                                 "min_envelope_clearance_m":t["minimum_joint_envelope_clearance_m"],
                                 "bone_error_m":t["max_bone_length_error_m"],"contact_verified":False,"training_eligible":False})
    with (out / "telemetry.csv").open("w",newline="") as f:
        writer=csv.DictWriter(f, fieldnames=list(csv_rows[0]));writer.writeheader();writer.writerows(csv_rows)
    _json(out/"optimization.json",{"schema":"frwf2.motion-iteration-report.v2","baseline_revision":base["revision"],
                                      "clips":evaluations,"limitations":LIMITATIONS})
    _json(out/"baseline-rest.json",{"schema":"frwf2.reference-rig-baselines.v2","revision":base["revision"],
                                   "joint_order":JOINTS,"bone_indices":BONES,"roster":[rest_rig(x) for x in base["roster"]]})
    result={"schema":"frwf2.motion-candidate.bundle.v2","fps":FPS,"units":"m","axes":{"up":"+Y","forward":"+Z"},
            "baseline_revision":base["revision"],"source_sha256":manifest["source"]["sha256"],
            "expires_at":expires_at,"clips":all_clips,"total_frames":sum(x["frames"] for x in all_clips),
            "telemetry_rows":len(csv_rows),"training_eligible":False,"native_game_validated":False,
            "limitations":LIMITATIONS}
    _json(out/"manifest.json",result)
    return result


if __name__ == "__main__":
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference",type=Path);parser.add_argument("baseline",type=Path);parser.add_argument("output",type=Path)
    parser.add_argument("--profiles",nargs="+")
    parser.add_argument("--support-hints",type=Path)
    args=parser.parse_args()
    print(json.dumps(run_motion(args.reference,args.baseline,args.output,args.profiles,json.loads(args.support_hints.read_text()) if args.support_hints else None),indent=2))
