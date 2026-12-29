# tools/refinement-video/retarget.py — Retarget review motion onto an explicitly fitted native hierarchy.
"""Offline local-rotation candidate export; never registers an authoritative game action.

Native offsets and scales remain fixed. Fifteen source proxy points do not become
46 measured joint tracks: abdomen, axial twist and distal rest choices stay explicit.
"""
from __future__ import annotations

import argparse
import copy
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
from typing import Any

import numpy as np
from scipy.spatial.transform import Rotation, Slerp

CANONICAL = ("pelvis", "chest", "head", "near_shoulder", "near_elbow", "near_wrist",
             "far_shoulder", "far_elbow", "far_wrist", "near_hip", "near_knee",
             "near_ankle", "far_hip", "far_knee", "far_ankle")
LIMBS = (("near_shoulder", "near_elbow"), ("near_elbow", "near_wrist"),
         ("far_shoulder", "far_elbow"), ("far_elbow", "far_wrist"),
         ("near_hip", "near_knee"), ("near_knee", "near_ankle"),
         ("far_hip", "far_knee"), ("far_knee", "far_ankle"))
MAX_FRAMES, MAX_JOINTS, MAX_ACTORS = 36_000, 256, 8
MAX_JOINT_SAMPLES = 500_000


class RetargetError(ValueError):
    """A missing transform or source identity cannot be silently reconstructed."""


def _finite(value: Any, shape: tuple[int, ...]) -> np.ndarray:
    array = np.asarray(value, dtype=float)
    if array.shape != shape or not np.isfinite(array).all():
        raise RetargetError(f"Expected finite coordinates with shape {shape}")
    return array


def _matrix(value: Any) -> np.ndarray:
    matrix = _finite(value, (16,)).reshape((4, 4), order="F")
    if not np.allclose(matrix[3], [0, 0, 0, 1], atol=1e-9, rtol=0):
        raise RetargetError("Transforms must be affine column-major matrices")
    return matrix


def _rotation(matrix: np.ndarray) -> np.ndarray:
    """Reject scale/shear that would make fixed local offsets change world lengths."""
    linear = matrix[:3, :3]
    scales = np.linalg.svd(linear, compute_uv=False)
    if scales.min() <= 1e-10 or np.linalg.det(linear) <= 0 or not np.allclose(scales, scales.mean(), rtol=1e-6, atol=1e-9):
        raise RetargetError("Retargeting requires positive uniform scales without shear or reflection")
    result = linear / scales.mean()
    if not np.allclose(result.T @ result, np.eye(3), atol=1e-6, rtol=0):
        raise RetargetError("Parent transform does not contain a proper rotation")
    return result


def _trs(translation: np.ndarray, quaternion: np.ndarray, scale: np.ndarray) -> np.ndarray:
    result = np.eye(4)
    result[:3, :3] = Rotation.from_quat(quaternion).as_matrix() @ np.diag(scale)
    result[:3, 3] = translation
    return result


def _unit(vector: np.ndarray) -> np.ndarray:
    length = float(np.linalg.norm(vector))
    if length < 1e-9:
        raise RetargetError("A zero-length direction cannot define a native rotation")
    return vector / length


def _body_frame(left: np.ndarray, right: np.ndarray, up: np.ndarray) -> np.ndarray:
    x = _unit(right - left)
    y = _unit(up - np.dot(up, x) * x)
    return np.column_stack((x, y, _unit(np.cross(x, y))))


def _swing(start: np.ndarray, end: np.ndarray, hint: np.ndarray) -> np.ndarray:
    a, b = _unit(start), _unit(end)
    cosine = float(np.clip(np.dot(a, b), -1, 1))
    if cosine > 1 - 1e-12:
        return np.eye(3)
    if cosine < -1 + 1e-10:
        axis = hint - np.dot(hint, a) * a
        if np.linalg.norm(axis) < 1e-8:
            axis = np.eye(3)[int(np.argmin(np.abs(a)))]
            axis -= np.dot(axis, a) * a
        return Rotation.from_rotvec(_unit(axis) * math.pi).as_matrix()
    quaternion = np.r_[np.cross(a, b), 1 + cosine]
    return Rotation.from_quat(quaternion / np.linalg.norm(quaternion)).as_matrix()


def _continuous_quaternion(rotation: np.ndarray, previous: np.ndarray | None) -> np.ndarray:
    quaternion = Rotation.from_matrix(rotation).as_quat()
    if previous is not None and np.dot(quaternion, previous) < 0:
        quaternion = -quaternion
    return quaternion


def forward_kinematics(rig: dict, rotations: np.ndarray | None = None,
                       root_positions: dict[int, np.ndarray] | None = None) -> np.ndarray:
    rotations = rig["rotations"] if rotations is None else _finite(rotations, (rig["count"], 4))
    worlds = np.empty((rig["count"], 4, 4))
    for j in rig["order"]:
        parent = rig["parents"][j]
        parent_world = rig["bridges"][j] if parent is None else worlds[parent] @ rig["bridges"][j]
        translation = (root_positions or {}).get(j, rig["translations"][j])
        worlds[j] = parent_world @ _trs(translation, rotations[j], rig["scales"][j])
    return worlds


def load_rig(receipt: dict) -> dict:
    if receipt.get("schema") != "frwf2.native-fitted-rig.v1" or not receipt.get("fitted_runtime_actor_evaluated"):
        raise RetargetError("A fitted runtime rig receipt is required; raw GLB inspection is insufficient")
    coordinates = receipt.get("coordinate_system", {})
    if any(coordinates.get(key) != value for key, value in {"units": "m", "up": "+Y", "forward": "+Z", "handedness": "right", "matrix_layout": "column-major"}.items()):
        raise RetargetError("Fitted rig axes, units and matrix layout must be explicit")
    joints = receipt.get("joints", [])
    if not 1 <= len(joints) <= MAX_JOINTS:
        raise RetargetError("Joint count exceeds the bounded retarget contract")
    if sorted(j.get("index", -1) for j in joints) != list(range(len(joints))):
        raise RetargetError("Joint indices must be unique and contiguous")
    joints = sorted(joints, key=lambda j: j["index"])
    names = [j["name"] for j in joints]
    if len(set(names)) != len(names) or any(not isinstance(n, str) or not n for n in names):
        raise RetargetError("Joint names must be unique nonempty strings")
    translations, rotations, scales, bridges, parents, declared = [], [], [], [], [], []
    for joint in joints:
        local = joint["rest_local"]
        translations.append(_finite(local["translation"], (3,)))
        quaternion = _finite(local["rotation_xyzw"], (4,))
        if not math.isclose(float(np.linalg.norm(quaternion)), 1., abs_tol=1e-6):
            raise RetargetError("Rest quaternions must be normalized")
        rotations.append(quaternion)
        scales.append(_finite(local["scale"], (3,)))
        _rotation(_trs(translations[-1], quaternion, scales[-1]))
        bridge = _matrix(joint["parent_bridge_matrix"])
        _rotation(bridge)
        bridges.append(bridge)
        parent = joint.get("parent_joint_index")
        if parent is not None and (type(parent) is not int or not 0 <= parent < len(joints)):
            raise RetargetError("Invalid parent joint index")
        parents.append(parent)
        declared.append(_matrix(joint["rest_world_matrix"]))
    order, visiting, visited = [], set(), set()
    def visit(index):
        if index in visiting:
            raise RetargetError("Native hierarchy contains a cycle")
        if index in visited:
            return
        visiting.add(index)
        if parents[index] is not None:
            visit(parents[index])
        visiting.remove(index); visited.add(index); order.append(index)
    for index in range(len(joints)):
        visit(index)
    mapping = receipt.get("canonical_to_native", {})
    if any(name not in mapping or mapping[name] not in names for name in CANONICAL):
        raise RetargetError("All canonical points need explicit native joint names")
    if len(set(mapping[name] for name in CANONICAL)) != len(CANONICAL):
        raise RetargetError("Canonical joints cannot share a native target")
    if receipt.get("near_side") not in ("left", "right"):
        raise RetargetError("An explicit near-side anatomical assumption is required")
    rig = {"receipt": receipt, "count": len(joints), "names": names, "parents": parents,
           "translations": np.asarray(translations), "rotations": np.asarray(rotations),
           "scales": np.asarray(scales), "bridges": np.asarray(bridges), "order": order,
           "mapping": {key: names.index(mapping[key]) for key in CANONICAL}}
    worlds = forward_kinematics(rig)
    mismatch = float(np.max(np.abs(worlds - np.asarray(declared))))
    if mismatch > 1e-6:
        raise RetargetError(f"Rest local/parent transforms disagree with measured fitted worlds: {mismatch:g}")
    for world in worlds:
        _rotation(world)
    pelvis = rig["mapping"]["pelvis"]
    if parents[pelvis] is not None:
        raise RetargetError("Pelvis must be a native skeleton root for this root-motion adapter")
    if "abdomen" not in names:
        raise RetargetError("This adapter requires an explicit native abdomen joint")
    abdomen, chest = names.index("abdomen"), rig["mapping"]["chest"]
    if parents[abdomen] != pelvis or parents[chest] != abdomen or sum(p is None for p in parents) != 1:
        raise RetargetError("The native spine must be a connected pelvis-abdomen-chest hierarchy")
    rig["worlds"] = worlds
    rig["rest_validation_max_matrix_error"] = mismatch
    return rig


def _transport_track(directions: np.ndarray, rest_world: np.ndarray, axis_local: np.ndarray,
                     reset_start: int | None) -> tuple[np.ndarray, dict]:
    rotation = _rotation(rest_world)
    perpendicular = _unit(np.cross(axis_local, np.eye(3)[int(np.argmin(np.abs(axis_local)))]))
    result = []
    for direction in directions:
        rotation = _swing(rotation @ axis_local, direction, rotation @ perpendicular) @ rotation
        result.append(rotation.copy())
    result = np.asarray(result)
    aligned_last = _swing(directions[-1], directions[0], result[-1] @ perpendicular) @ result[-1]
    a, b, axis = aligned_last @ perpendicular, result[0] @ perpendicular, _unit(directions[0])
    closure = math.atan2(float(np.dot(axis, np.cross(a, b))), float(np.clip(np.dot(a, b), -1, 1)))
    corrected = reset_start is not None and len(result) - reset_start >= 4
    if corrected:
        for i in range(reset_start, len(result)):
            u = (i - reset_start) / (len(result) - 1 - reset_start)
            weight = 6*u**5 - 15*u**4 + 10*u**3
            result[i] = Rotation.from_rotvec(_unit(directions[i]) * closure * weight).as_matrix() @ result[i]
    return result, {"policy": "minimal temporal swing from fitted rest; axial twist is an authored assumption",
                    "residual_twist_degrees": math.degrees(closure),
                    "synthetic_reset_twist_closure_applied": corrected,
                    "synthetic_reset_start_frame": reset_start if corrected else None}


def _orientation_tracks(points: np.ndarray, rig: dict, reset_start: int | None) -> tuple[dict, dict, dict]:
    mapping = rig["mapping"]
    source = {name: points[:, i] for i, name in enumerate(CANONICAL)}
    rest = {name: rig["worlds"][index, :3, 3] for name, index in mapping.items()}
    near, far = ("near", "far") if rig["receipt"]["near_side"] == "left" else ("far", "near")
    def frame(p, upper):
        up = p["head"] - p["chest"] if upper else p["chest"] - p["pelvis"]
        anchor = "shoulder" if upper else "hip"
        return _body_frame(p[f"{near}_{anchor}"], p[f"{far}_{anchor}"], up)
    rest_hip, rest_chest = frame(rest, False), frame(rest, True)
    hip_delta, chest_delta = [], []
    for i in range(len(points)):
        values = {name: value[i] for name, value in source.items()}
        hip_delta.append(frame(values, False) @ rest_hip.T)
        chest_delta.append(frame(values, True) @ rest_chest.T)
    hip_delta, chest_delta = np.asarray(hip_delta), np.asarray(chest_delta)
    abdomen = rig["names"].index("abdomen")
    pelvis, chest = mapping["pelvis"], mapping["chest"]
    first = np.linalg.norm(rig["worlds"][abdomen, :3, 3] - rig["worlds"][pelvis, :3, 3])
    second = np.linalg.norm(rig["worlds"][chest, :3, 3] - rig["worlds"][abdomen, :3, 3])
    fraction = float(first / (first + second))
    abdomen_delta = np.asarray([Slerp([0, 1], Rotation.from_matrix(np.asarray([a, b])))(fraction).as_matrix()
                                for a, b in zip(hip_delta, chest_delta)])
    tracks = {pelvis: hip_delta @ _rotation(rig["worlds"][pelvis]),
              abdomen: abdomen_delta @ _rotation(rig["worlds"][abdomen]),
              chest: chest_delta @ _rotation(rig["worlds"][chest])}
    provenance = {pelvis: {"rotation_basis": "authored_hip_frame_from_proxy", "source_joints": ["pelvis", "chest", f"{near}_hip", f"{far}_hip"]},
                  abdomen: {"rotation_basis": "authored_abdomen_partition", "source_joints": ["pelvis", "chest", "head", f"{near}_shoulder", f"{far}_shoulder", f"{near}_hip", f"{far}_hip"]},
                  chest: {"rotation_basis": "authored_chest_frame_from_proxy", "source_joints": ["chest", "head", f"{near}_shoulder", f"{far}_shoulder"]}}
    twist = {}
    for start, end in LIMBS:
        joint, child = mapping[start], mapping[end]
        if rig["parents"][child] != joint:
            raise RetargetError("Mapped limb endpoints must be direct fitted native parent/child joints")
        relative = np.linalg.inv(rig["worlds"][joint]) @ rig["worlds"][child]
        axis_local = _unit(relative[:3, 3])
        tracks[joint], twist[rig["names"][joint]] = _transport_track(source[end] - source[start], rig["worlds"][joint], axis_local, reset_start)
        provenance[joint] = {"rotation_basis": "authored_transport_swing_from_proxy_direction", "source_joints": [start, end]}
    for joint, name in enumerate(rig["names"]):
        if joint not in provenance:
            provenance[joint] = {"rotation_basis": "fitted_local_rest_orientation_unobserved", "source_joints": []}
        provenance[joint]["native_joint"] = name
        provenance[joint]["mapped_source_point"] = next((key for key, value in mapping.items() if value == joint), None)
        provenance[joint]["position_basis"] = "source_proxy_root_transformed_to_native_parent" if joint == pelvis else "native_forward_kinematics_with_fixed_fitted_offsets"
        provenance[joint]["native_position_measured"] = False
        provenance[joint]["native_rotation_measured"] = False
    assumptions = {"abdomen_partition_fraction": fraction,
                   "abdomen_partition_basis": "fitted pelvis-abdomen and abdomen-chest rest distances; interpolated orientation is authored",
                   "twist": twist,
                   "distal_policy": "head, hands, feet and unmatched finger joints retain fitted local rest orientation; orientations were not captured",
                   "near_side": rig["receipt"]["near_side"], "side_assignment_verified_from_video": False}
    return tracks, provenance, assumptions


def _assert_unexpired(value: str, now: datetime | None = None) -> None:
    try:
        deadline = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (TypeError, ValueError) as error:
        raise RetargetError("Source expiry is required") from error
    if deadline.tzinfo is None or (now or datetime.now(timezone.utc)) >= deadline:
        raise RetargetError("Source-derived motion has expired; retargeting cannot renew it")


def retarget_clip(candidate: dict, receipts: dict[str, dict]) -> dict:
    if candidate.get("schema") != "frwf2.motion-candidate.clip.v2" or tuple(candidate.get("joint_order", [])) != CANONICAL:
        raise RetargetError("Expected the explicit 15-joint motion candidate contract")
    _assert_unexpired(candidate.get("expires_at"))
    frames = candidate.get("frames", [])
    if not 2 <= len(frames) <= MAX_FRAMES or candidate.get("frame_count") != len(frames) or candidate.get("fps") != 60:
        raise RetargetError("Retargeting requires a bounded, complete 60 Hz candidate")
    if candidate.get("coordinate_system") != {"units": "m", "up": "+Y", "handedness": "right", "forward": "+Z"}:
        raise RetargetError("Source coordinates must explicitly use metres, +Y up, +Z forward")
    actors = [a["actor"] for a in frames[0]["actors"]]
    if not 1 <= len(actors) <= MAX_ACTORS or len(set(actors)) != len(actors):
        raise RetargetError("Actor identities must be unique and bounded")
    for i, frame in enumerate(frames):
        if frame.get("frame") != i or not math.isclose(float(frame.get("time_s", -1)), i / 60, abs_tol=1e-10):
            raise RetargetError("Retargeting must preserve exact candidate frame identities and ticks")
        if [a["actor"] for a in frame["actors"]] != actors:
            raise RetargetError("Actor identities or ordering changed within the take")
    reset_start = candidate.get("bridge_start_frame")
    if not candidate.get("loop") or type(reset_start) is not int or not 0 <= reset_start < len(frames) or not all(f.get("pose_basis") == "synthetic_loop_reset" and f.get("synthetic") for f in frames[reset_start:]):
        reset_start = None
    output_frames = [{**copy.deepcopy({k: v for k, v in f.items() if k not in ("actors", "telemetry")}),
                      "source_telemetry": copy.deepcopy(f.get("telemetry")), "actors": []} for f in frames]
    rig_exports, evaluations, total_joint_samples = {}, {}, 0
    for actor_index, actor in enumerate(actors):
        profile = frames[0]["actors"][actor_index]["profile_id"]
        if profile not in receipts or receipts[profile].get("profile_id") != profile:
            raise RetargetError(f"Missing exact fitted rig for profile {profile}")
        if any(f["actors"][actor_index].get("profile_id") != profile for f in frames):
            raise RetargetError("Actor profile changed during the take")
        rig = load_rig(receipts[profile])
        total_joint_samples += len(frames) * rig["count"]
        if total_joint_samples > MAX_JOINT_SAMPLES:
            raise RetargetError("Complete native joint tracks exceed the bounded export size")
        for frame in frames:
            for name in ("observed_2d_mask", "observed_3d_mask", "supplied_3d_mask"):
                mask = frame["actors"][actor_index].get(name)
                if not isinstance(mask, list) or len(mask) != 15 or any(type(value) is not bool for value in mask):
                    raise RetargetError("Every source observation mask must retain 15 explicit booleans")
        points = _finite([f["actors"][actor_index]["xyz"] for f in frames], (len(frames), 15, 3))
        if float(np.abs(points).max()) > 1000:
            raise RetargetError("Source coordinates exceed the bounded offline scene")
        tracks, joint_provenance, assumptions = _orientation_tracks(points, rig, reset_start)
        pelvis = rig["mapping"]["pelvis"]
        all_positions, all_rotations, residuals = [], [], []
        previous = None
        for i, frame in enumerate(frames):
            world = np.empty((rig["count"], 4, 4))
            local_rotations = rig["rotations"].copy()
            root_translation = None
            for joint in rig["order"]:
                parent = rig["parents"][joint]
                parent_world = rig["bridges"][joint] if parent is None else world[parent] @ rig["bridges"][joint]
                translation = rig["translations"][joint]
                if joint == pelvis:
                    root_translation = (np.linalg.inv(parent_world) @ np.r_[points[i, 0], 1])[:3]
                    translation = root_translation
                if joint in tracks:
                    local_rotation = _rotation(parent_world).T @ tracks[joint][i]
                    local_rotations[joint] = _continuous_quaternion(local_rotation, previous[joint] if previous is not None else rig["rotations"][joint])
                world[joint] = parent_world @ _trs(translation, local_rotations[joint], rig["scales"][joint])
            positions = world[:, :3, 3]
            mapped = np.asarray([positions[rig["mapping"][name]] for name in CANONICAL])
            residual = np.linalg.norm(mapped - points[i], axis=-1)
            all_positions.append(positions); all_rotations.append(local_rotations); residuals.append(residual)
            source_actor = frame["actors"][actor_index]
            evidence = copy.deepcopy({k: v for k, v in source_actor.items() if k not in ("xyz", "bone_swing_quaternions_world_xyzw")})
            per_joint = []
            for joint in range(rig["count"]):
                meta = joint_provenance[joint]
                indices = [CANONICAL.index(name) for name in meta["source_joints"]]
                point_index = CANONICAL.index(meta["mapped_source_point"]) if meta["mapped_source_point"] is not None else None
                per_joint.append({"native_position_measured": False, "native_rotation_measured": False,
                                  "position_basis": meta["position_basis"],
                                  "rotation_basis": meta["rotation_basis"],
                                  "mapped_input_point_observed_2d": point_index is not None and source_actor["observed_2d_mask"][point_index],
                                  "mapped_input_point_observed_3d": point_index is not None and source_actor["observed_3d_mask"][point_index],
                                  "mapped_input_point_supplied_3d": point_index is not None and source_actor["supplied_3d_mask"][point_index],
                                  "input_observed_2d_support": bool(indices) and all(source_actor["observed_2d_mask"][j] for j in indices),
                                  "input_observed_3d_support": bool(indices) and all(source_actor["observed_3d_mask"][j] for j in indices),
                                  "input_supplied_3d_support": bool(indices) and all(source_actor["supplied_3d_mask"][j] for j in indices),
                                  "synthetic_frame": bool(frame["synthetic"])})
            output_frames[i]["actors"].append({"actor": actor, "profile_id": profile,
                "root_joint_index": pelvis, "root_local_translation_m": root_translation.round(10).tolist(),
                "local_rotations_xyzw": local_rotations.round(10).tolist(), "world_xyz_m": positions.round(10).tolist(),
                "canonical_target_xyz_m": points[i].tolist(), "joint_provenance": per_joint,
                "source_actor_evidence": evidence,
                "telemetry": {"mapped_target_residual_rms_m": float(np.sqrt(np.mean(residual * residual))),
                              "mapped_target_residual_max_m": float(residual.max()),
                              "minimum_native_joint_center_y_m": float(positions[:, 1].min()),
                              "contact_verified": False, "capsule_or_skin_clearance_evaluated": False}})
            previous = local_rotations
        positions, quaternions, distances = np.asarray(all_positions), np.asarray(all_rotations), np.asarray(residuals)
        edges = [(parent, child) for child, parent in enumerate(rig["parents"]) if parent is not None]
        rest_lengths = np.asarray([np.linalg.norm(rig["worlds"][child, :3, 3] - rig["worlds"][parent, :3, 3]) for parent, child in edges])
        lengths = np.stack([np.linalg.norm(positions[:, child] - positions[:, parent], axis=-1) for parent, child in edges], axis=-1)
        source_mask = np.asarray([not f.get("synthetic", True) for f in frames])
        local_steps = 2 * np.arccos(np.clip(np.abs(np.sum(quaternions[1:] * quaternions[:-1], axis=-1)), 0, 1))
        seam = 2 * np.arccos(np.clip(np.abs(np.sum(quaternions[-1] * quaternions[0], axis=-1)), 0, 1))
        evaluations[actor] = {"profile_id": profile, "native_joint_count": rig["count"],
            "mapped_source_points": 15, "solved_orientation_joints": len(tracks),
            "rest_orientation_joints": rig["count"] - len(tracks), "measured_native_orientation_joints": 0,
            "max_fixed_native_segment_length_error_m": float(np.max(np.abs(lengths - rest_lengths))),
            "root_target_max_error_m": float(np.max(np.linalg.norm(positions[:, pelvis] - points[:, 0], axis=-1))),
            "mapped_target_residual_rms_m": float(np.sqrt(np.mean(distances * distances))),
            "mapped_target_residual_max_m": float(distances.max()),
            "source_linked_frames": int(source_mask.sum()),
            "source_linked_target_residual_rms_m": float(np.sqrt(np.mean(distances[source_mask]**2))) if source_mask.any() else None,
            "maximum_local_rotation_step_degrees": float(np.degrees(local_steps).max()),
            "loop_local_rotation_gap_max_degrees": float(np.degrees(seam).max()),
            "loop_root_position_gap_m": float(np.linalg.norm(positions[-1, pelvis] - positions[0, pelvis])),
            "minimum_native_joint_center_y_m": float(positions[..., 1].min()),
            "clearance_basis": "joint centres only; capsule and skinned-mesh envelopes are not evaluated by this solver",
            "rest_hierarchy_reconstruction_max_matrix_error": rig["rest_validation_max_matrix_error"],
            "assumptions": assumptions}
        if evaluations[actor]["max_fixed_native_segment_length_error_m"] > 1e-6:
            raise RetargetError("Native fixed-segment invariant failed")
        rig_exports[actor] = {"profile_id": profile, "native_joint_order": rig["names"],
                             "root_motion_application": "pelvis local translation; actor, pivot and body ancestors retain receipt transforms",
                             "joint_provenance": [joint_provenance[j] for j in range(rig["count"])],
                             "fitted_rig_receipt": copy.deepcopy(receipts[profile])}
    preserve = ("id", "label", "fps", "frame_count", "duration_s", "body_frames", "entry_frames", "action_start_frame",
                "action_end_frame_exclusive", "bridge_start_frame", "loop", "expires_at", "baseline_revision", "source_clip_sha256",
                "sequence_completeness", "gap_ledger", "input_capture", "input_conversion")
    result = {key: copy.deepcopy(candidate.get(key)) for key in preserve}
    result.update({"schema": "frwf2.native-retarget-candidate.v1", "coordinate_system": copy.deepcopy(candidate["coordinate_system"]),
                   "source_schema": candidate["schema"], "source_joint_order": list(CANONICAL), "rigs": rig_exports,
                   "frames": output_frames, "evaluation": evaluations,
                   "fitted_runtime_actor_evaluated": True, "native_fk_evaluated": True,
                   "native_skin_animation_validated": False, "native_contact_validated": False,
                   "source_fidelity_validated": False, "replacement_eligible": False, "runtime_promoted": False,
                   "training_eligible": False,
                   "limitations": ["Source inputs remain authored/supplied proxy motion; fitting does not recover 46 measured native tracks.",
                                   "Native local offsets and scales are fixed. Target residuals expose proportion differences instead of stretching bones.",
                                   "Abdomen partition, side assignment, transported axial twist and distal local rest are explicit assumptions.",
                                   "The skeleton follows the input root. Native capsule, skin, floor and pair contact require separate evaluation.",
                                   "Offline hierarchy evaluation does not qualify gameplay animation replacement or change authority."]})
    return result


def run_retarget(candidate_path: Path, receipt_paths: dict[str, Path], output: Path) -> dict:
    if output.exists():
        raise FileExistsError("Retarget output must be new; prior runs are never overwritten")
    if candidate_path.stat().st_size > 128 * 1024**2 or any(path.stat().st_size > 8 * 1024**2 for path in receipt_paths.values()):
        raise RetargetError("Retarget input exceeds the bounded local file size")
    candidate_bytes = candidate_path.read_bytes()
    receipt_bytes = {profile: path.read_bytes() for profile, path in receipt_paths.items()}
    result = retarget_clip(json.loads(candidate_bytes), {profile: json.loads(raw) for profile, raw in receipt_bytes.items()})
    result["source_candidate_sha256"] = hashlib.sha256(candidate_bytes).hexdigest()
    result["fitted_rig_receipt_sha256"] = {profile: hashlib.sha256(raw).hexdigest() for profile, raw in receipt_bytes.items()}
    result["processing"] = {"module": "retarget.py", "sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                            "maximum_joint_samples": MAX_JOINT_SAMPLES}
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x") as stream:
        json.dump(result, stream, separators=(",", ":"), allow_nan=False)
        stream.write("\n")
    return {"output": str(output), "frame_count": result["frame_count"], "expires_at": result["expires_at"],
            "source_candidate_sha256": result["source_candidate_sha256"], "evaluation": result["evaluation"],
            "replacement_eligible": False, "runtime_promoted": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidate", type=Path); parser.add_argument("output", type=Path)
    parser.add_argument("--rig", action="append", required=True, help="profile_id=/path/to/fitted-rig.json")
    args = parser.parse_args()
    rigs = {}
    for value in args.rig:
        profile, separator, path = value.partition("=")
        if not separator or not profile or profile in rigs:
            parser.error("Each rig needs a unique profile_id=/path value")
        rigs[profile] = Path(path)
    print(json.dumps(run_retarget(args.candidate, rigs, args.output), indent=2))
