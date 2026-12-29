# tools/refinement-video/support_native_floor.py — Author a bounded native root lift from an exact CPU skin audit.
"""Create a separate floor-supported review candidate; preserve the raw retarget.

The horizontal plane and its support are authored assumptions. The audit measures
native geometry, not performer contact, balance, traction, or pair interaction.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d

from retarget import CANONICAL, RetargetError, _assert_unexpired, load_rig

SIGMAS = (0., .5, 1., 2., 3., 5.)


def _digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _json(path: Path):
    return json.loads(path.read_text(), parse_constant=lambda value: (_ for _ in ()).throw(RetargetError(f"Nonfinite audit JSON: {value}")))


def verified_audit(candidate_path: Path, audit_dir: Path) -> tuple[dict, dict, dict[str, np.ndarray], dict]:
    candidate = _json(candidate_path)
    if candidate.get("schema") != "frwf2.native-retarget-candidate.v1":
        raise RetargetError("Floor support requires a native retarget candidate")
    _assert_unexpired(candidate.get("expires_at"))
    if candidate.get("authored_floor_support"):
        raise RetargetError("Support cannot be compounded onto an already supported candidate")
    expected = {}
    for line in (audit_dir / "SHA256SUMS").read_text().splitlines():
        checksum, name = line.split(maxsplit=1)
        name = name.lstrip("*")
        if name not in {"native-skin-audit.json", "native-skin-frames.jsonl"} or name in expected:
            raise RetargetError("Audit inventory contains an unexpected or duplicated path")
        expected[name] = checksum
    if set(expected) != {"native-skin-audit.json", "native-skin-frames.jsonl"}:
        raise RetargetError("Audit must inventory its summary and complete frame ledger")
    for name, checksum in expected.items():
        path = audit_dir / name
        if path.is_symlink() or not path.is_file() or _digest(path) != checksum:
            raise RetargetError("Native audit artifacts do not match their exact inventory")
    audit = _json(audit_dir / "native-skin-audit.json")
    if audit.get("schema") != "frwf2.native-skin-audit.v1" or audit.get("candidate_sha256") != _digest(candidate_path):
        raise RetargetError("Native floor audit belongs to a different candidate")
    if audit.get("expires_at") != candidate["expires_at"] or audit.get("fitted_rig_receipt_sha256") != candidate.get("fitted_rig_receipt_sha256"):
        raise RetargetError("Native floor audit changed the rig identity or original expiry")
    if not all(audit.get(key) is True for key in ("native_fitted_skin_cpu_evaluated", "native_fk_agreement_pass", "fitted_segment_invariance_pass")):
        raise RetargetError("Floor support requires a completed native skin/FK/invariance audit")
    frames = candidate["frames"]
    actors = [a["actor"] for a in frames[0]["actors"]]
    summaries = {a["actor"]: a for a in audit.get("actors", [])}
    if set(summaries) != set(actors) or audit.get("evaluated_frames") != len(frames) or audit.get("actor_frame_samples") != len(frames) * len(actors):
        raise RetargetError("Native audit does not cover every frame and actor")
    rows, minima = {}, {actor: np.empty(len(frames)) for actor in actors}
    with (audit_dir / "native-skin-frames.jsonl").open() as stream:
        for line in stream:
            row = json.loads(line, parse_constant=lambda value: (_ for _ in ()).throw(RetargetError(f"Nonfinite frame JSON: {value}")))
            index, actor = row.get("frame"), row.get("actor")
            if type(index) is not int or not 0 <= index < len(frames) or actor not in summaries or (index, actor) in rows:
                raise RetargetError("Native audit frame ledger is duplicated or out of bounds")
            source = frames[index]
            source_actor = source["actors"][actors.index(actor)]
            if row.get("profile_id") != source_actor["profile_id"] or row.get("expires_at") != candidate["expires_at"]:
                raise RetargetError("Native audit actor identity or lifetime differs")
            if any(row.get(key) != source.get(key) for key in ("time_s", "source_frame", "source_time_s", "synthetic")):
                raise RetargetError("Native audit source/time lineage differs")
            meshes = row.get("meshes", [])
            minimum = row.get("minimum_mesh_y_m")
            if not isinstance(minimum, (float, int)) or not math.isfinite(minimum) or not meshes:
                raise RetargetError("Native audit omitted a finite mesh envelope")
            summary = summaries[actor]
            if len(meshes) != summary["mesh_count"] or sum(m["vertex_count"] for m in meshes) != row.get("evaluated_vertices") or row.get("evaluated_vertices") != summary["vertices_per_frame"]:
                raise RetargetError("Native audit mesh/vertex coverage changed")
            if not math.isclose(min(m["minimum_y_m"] for m in meshes), minimum, abs_tol=1e-9):
                raise RetargetError("Native aggregate envelope disagrees with per-mesh measurements")
            rows[index, actor] = row
            minima[actor][index] = minimum
    if len(rows) != len(frames) * len(actors):
        raise RetargetError("Native audit has missing frame/actor samples")
    for actor, values in minima.items():
        if summaries[actor].get("evaluated_frames") != len(frames) or not math.isclose(float(values.min()), summaries[actor]["minimum_mesh_y_m"], abs_tol=1e-9):
            raise RetargetError("Native audit summary disagrees with frame envelopes")
    hashes = {name: _digest(audit_dir / name) for name in (*expected, "SHA256SUMS")}
    return candidate, audit, minima, hashes


def _kinematics(positions: np.ndarray, source_mask: np.ndarray, loop: bool) -> dict:
    jerk = np.diff(positions, n=3, axis=0) * 60**3
    count = max(0, len(positions)-3)
    valid = np.ones(count, dtype=bool)
    for offset in range(4):
        valid &= source_mask[offset:offset+count]
    cyclic = np.diff(np.concatenate([positions, positions[:3]]), n=3, axis=0) * 60**3 if loop else jerk
    rms = lambda values: float(np.sqrt(np.mean(values * values))) if values.size else 0.
    return {"source_jerk_windows": int(valid.sum()),
            "source_window_joint_jerk_rms_m_s3": rms(jerk[valid]) if valid.any() else None,
            "complete_loop_joint_jerk_rms_m_s3": rms(cyclic),
            "complete_loop_basis": "periodic derivatives across wrap" if loop else "nonperiodic full take"}


def _lift_candidates(positions: np.ndarray, minimum_y: np.ndarray, source_mask: np.ndarray,
                     *, floor_m: float, margin_m: float, max_lift_m: float,
                     max_overshoot_m: float, loop: bool) -> tuple[np.ndarray, dict]:
    required = np.maximum(0., floor_m + margin_m - minimum_y)
    if float(required.max()) > max_lift_m + 1e-12:
        raise RetargetError("Measured native penetration exceeds the explicitly bounded authored root lift")
    baseline = positions.copy(); baseline[...,1] += required[:,None]
    baseline_metrics = _kinematics(baseline, source_mask, loop)
    raw_metrics = _kinematics(positions, source_mask, loop)
    trials, lifts = [], []
    for sigma in SIGMAS:
        lift = required.copy() if not sigma else gaussian_filter1d(required, sigma, mode="wrap" if loop else "nearest")
        # A constant majorant correction preserves filter smoothness while covering every measured minimum.
        if sigma:
            lift += max(0., float(np.max(required-lift)))
        posed = positions.copy(); posed[...,1] += lift[:,None]
        metrics = _kinematics(posed, source_mask, loop)
        overshoot = lift-required
        rejected = []
        if float(lift.max()) > max_lift_m + 1e-12 or float(overshoot.max()) > max_overshoot_m + 1e-12:
            rejected.append("authored lift or extra-clearance limit exceeded")
        if float((minimum_y + lift - floor_m).min()) < margin_m - 1e-10:
            rejected.append("measured vertex-envelope clearance is not covered")
        if metrics["complete_loop_joint_jerk_rms_m_s3"] > baseline_metrics["complete_loop_joint_jerk_rms_m_s3"] + 1e-7:
            rejected.append("complete-loop jerk exceeds the unsmoothed supported baseline")
        if metrics["source_window_joint_jerk_rms_m_s3"] is not None and metrics["source_window_joint_jerk_rms_m_s3"] > baseline_metrics["source_window_joint_jerk_rms_m_s3"] + 1e-7:
            rejected.append("source-window jerk exceeds the unsmoothed supported baseline")
        objective = metrics["source_window_joint_jerk_rms_m_s3"]
        if objective is None:
            objective = metrics["complete_loop_joint_jerk_rms_m_s3"]
        trials.append({"sigma_frames": sigma, "sigma_s": sigma/60, "eligible": not rejected,
                       "rejection_reasons": rejected, "objective": objective, "metrics": metrics,
                       "maximum_world_root_lift_m": float(lift.max()), "rms_world_root_lift_m": float(np.sqrt(np.mean(lift*lift))),
                       "maximum_extra_clearance_m": float(overshoot.max()),
                       "predicted_minimum_clearance_m": float((minimum_y+lift-floor_m).min())})
        lifts.append(lift)
    eligible = [i for i, trial in enumerate(trials) if trial["eligible"]]
    if not eligible:
        raise RetargetError("No native floor support candidate satisfies its bounded envelope and kinematic gates")
    selected = min(eligible, key=lambda i: (trials[i]["objective"], trials[i]["metrics"]["complete_loop_joint_jerk_rms_m_s3"], i))
    return lifts[selected], {"raw_retarget_metrics": raw_metrics, "unsmoothed_supported_metrics": baseline_metrics,
                             "selected": trials[selected], "trials": trials,
                             "objective_basis": "source-linked contiguous windows, with complete-loop no-regression gate; generated-only takes use full-loop metrics"}


def support_native_floor(candidate_path: Path, audit_dir: Path, output: Path, *, margin_m: float = .001,
                         max_lift_m: float = .35, max_overshoot_m: float = .02) -> dict:
    if output.exists():
        raise FileExistsError("Authored support must write a new derivative, preserving the raw retarget")
    if not all(math.isfinite(x) and x >= 0 for x in (margin_m, max_lift_m, max_overshoot_m)) or margin_m > .01 or max_lift_m > 1. or max_overshoot_m > .1:
        raise RetargetError("Authored support limits are outside the bounded review contract")
    candidate, audit, minima, audit_hashes = verified_audit(candidate_path, audit_dir)
    result = copy.deepcopy(candidate)
    result["raw_retarget_evaluation"] = copy.deepcopy(candidate["evaluation"])
    floor_m = float(audit["floor"]["y_m"])
    if not math.isfinite(floor_m):
        raise RetargetError("Authored floor must be finite")
    source_mask = np.array([not f["synthetic"] for f in candidate["frames"]], dtype=bool)
    actor_reports = {}
    for actor_index, first in enumerate(candidate["frames"][0]["actors"]):
        actor = first["actor"]
        rig = load_rig(candidate["rigs"][actor]["fitted_rig_receipt"])
        root = first["root_joint_index"]
        positions = np.asarray([f["actors"][actor_index]["world_xyz_m"] for f in candidate["frames"]])
        lift, report = _lift_candidates(positions, minima[actor], source_mask, floor_m=floor_m,
            margin_m=margin_m, max_lift_m=max_lift_m, max_overshoot_m=max_overshoot_m, loop=bool(candidate["loop"]))
        distances, shifted_positions = [], []
        for i, frame in enumerate(result["frames"]):
            target = frame["actors"][actor_index]
            delta_world = np.array([0., lift[i], 0.])
            delta_local = np.linalg.solve(rig["bridges"][root][:3,:3], delta_world)
            raw_root = np.asarray(target["root_local_translation_m"])
            target["root_local_translation_m"] = (raw_root + delta_local).round(10).tolist()
            shifted = positions[i] + delta_world
            target["world_xyz_m"] = shifted.round(10).tolist()
            target["authored_floor_support"] = {"assumed": True, "contact_verified": False,
                "raw_root_local_translation_m": raw_root.tolist(), "world_root_delta_m": delta_world.tolist(),
                "local_root_delta_m": delta_local.tolist(), "measured_raw_mesh_minimum_y_m": float(minima[actor][i]),
                "predicted_mesh_minimum_y_m": float(minima[actor][i] + lift[i]),
                "basis": "root-only authored lift from exact CPU mesh envelope against an authored horizontal review plane"}
            target["joint_provenance"][root]["additional_position_fill"] = "authored_native_floor_root_lift"
            mapped = np.asarray([shifted[rig["mapping"][name]] for name in CANONICAL])
            residual = np.linalg.norm(mapped - np.asarray(target["canonical_target_xyz_m"]), axis=-1)
            target["telemetry"].update({"mapped_target_residual_rms_m": float(np.sqrt(np.mean(residual**2))),
                "mapped_target_residual_max_m": float(residual.max()), "minimum_native_joint_center_y_m": float(shifted[:,1].min()),
                "authored_root_lift_m": float(lift[i]), "contact_verified": False,
                "capsule_or_skin_clearance_evaluated": False})
            distances.append(residual); shifted_positions.append(shifted)
        distances, shifted_positions = np.asarray(distances), np.asarray(shifted_positions)
        edges = [(parent, child) for child, parent in enumerate(rig["parents"]) if parent is not None]
        native_lengths = np.asarray([np.linalg.norm(rig["worlds"][child,:3,3]-rig["worlds"][parent,:3,3]) for parent,child in edges])
        lengths = np.stack([np.linalg.norm(shifted_positions[:,child]-shifted_positions[:,parent],axis=-1) for parent,child in edges],axis=-1)
        evaluation = result["evaluation"][actor]
        evaluation.update({"root_target_max_error_m": float(lift.max()),
            "max_fixed_native_segment_length_error_m": float(np.max(np.abs(lengths-native_lengths))),
            "mapped_target_residual_rms_m": float(np.sqrt(np.mean(distances**2))),
            "mapped_target_residual_max_m": float(distances.max()),
            "source_linked_target_residual_rms_m": float(np.sqrt(np.mean(distances[source_mask]**2))) if source_mask.any() else None,
            "minimum_native_joint_center_y_m": float(shifted_positions[...,1].min()),
            "loop_root_position_gap_m": float(np.linalg.norm(shifted_positions[-1,root]-shifted_positions[0,root])),
            "authored_floor_support": report})
        report["source_residual_rms_m"] = {"raw": candidate["evaluation"][actor]["source_linked_target_residual_rms_m"],
                                           "supported": evaluation["source_linked_target_residual_rms_m"]}
        actor_reports[actor] = report
    _assert_unexpired(result["expires_at"])
    result["derived_from_native_candidate_sha256"] = _digest(candidate_path)
    result["authored_floor_support"] = {"schema": "frwf2.authored-native-floor-support.v1",
        "basis": "explicit authored review-plane support; not observed contact or recovered venue geometry",
        "floor_y_m": floor_m, "clearance_margin_m": margin_m, "maximum_root_lift_limit_m": max_lift_m,
        "maximum_extra_clearance_limit_m": max_overshoot_m, "audit_input_hashes": audit_hashes,
        "actors": actor_reports, "rotations_and_native_offsets_unchanged": True,
        "source_masks_and_original_expiry_unchanged": True,
        "independent_supported_skin_audit_required": True, "native_contact_validated": False,
        "processing_sha256": _digest(Path(__file__))}
    result["native_skin_animation_validated"] = False
    result["native_contact_validated"] = False
    result["replacement_eligible"] = False
    result["runtime_promoted"] = False
    result["training_eligible"] = False
    result["limitations"].append("This derivative adds a bounded authored vertical root correction; source root agreement is intentionally relaxed and separately reported. Predicted floor clearance requires a fresh independent native mesh audit.")
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x") as stream:
        json.dump(result, stream, separators=(",", ":"), allow_nan=False); stream.write("\n")
    return {"output": str(output), "candidate_sha256": _digest(output), "raw_candidate_sha256": _digest(candidate_path),
            "expires_at": result["expires_at"], "actors": actor_reports,
            "independent_supported_skin_audit_required": True, "replacement_eligible": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidate", type=Path); parser.add_argument("audit", type=Path); parser.add_argument("output", type=Path)
    parser.add_argument("--margin-m", type=float, default=.001); parser.add_argument("--max-lift-m", type=float, default=.35)
    parser.add_argument("--max-overshoot-m", type=float, default=.02)
    args = parser.parse_args()
    print(json.dumps(support_native_floor(args.candidate, args.audit, args.output, margin_m=args.margin_m,
        max_lift_m=args.max_lift_m, max_overshoot_m=args.max_overshoot_m), indent=2))
