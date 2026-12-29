# tools/refinement-video/compare.py — consume candidate motion and native authority without claiming action equivalence.
"""Explicit phase-aligned structural comparison; neither input is retimed or mutated."""
from __future__ import annotations

import argparse
import bisect
import copy
import json
import math
import re
from pathlib import Path
from typing import Any

from integrity import digest, load_json, require_live, write_json


def _number(value: Any) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError("Comparison requires finite numeric coordinates and timestamps.")
    return float(value)


def _integer(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("Comparison requires integer frame and tick anchors.")
    return value


def _vector(value: Any, size: int) -> list[float]:
    if not isinstance(value, list) or len(value) != size:
        raise ValueError("Invalid coordinate vector.")
    return [_number(x) for x in value]


def validate_pair_actors(actors: list[str]) -> list[str]:
    if not isinstance(actors, list) or len(actors) != 2 or any(not isinstance(a, str) for a in actors) or len(set(actors)) != 2:
        raise ValueError("Structural pair comparison requires two stable candidate actors.")
    return actors


def _candidate(clip: dict) -> list[str]:
    if clip.get("schema") != "frwf2.motion-candidate.clip.v2" or clip.get("fps") != 60:
        raise ValueError("A 60 Hz motion-candidate clip v2 is required.")
    require_live(clip["expires_at"])
    frames = clip.get("frames")
    if not isinstance(frames, list) or not 4 <= len(frames) <= 20000 or clip.get("frame_count") != len(frames):
        raise ValueError("Invalid candidate frame inventory.")
    if clip.get("training_eligible") is not False or clip.get("coordinate_system", {}).get("units") != "m":
        raise ValueError("Comparison requires reference-only candidate coordinates in model metres.")
    order = clip.get("joint_order")
    if not isinstance(order, list) or len(order) != 15 or order[0] != "pelvis" or len(set(order)) != 15:
        raise ValueError("Expected the candidate's 15-joint ordering with pelvis first.")
    identities = validate_pair_actors([a.get("actor") for a in frames[0].get("actors", [])])
    for i, frame in enumerate(frames):
        if _integer(frame.get("frame")) != i or abs(_number(frame.get("time_s")) - i / 60) > 1e-8:
            raise ValueError("Candidate frames must be contiguous at 60 Hz.")
        if [a.get("actor") for a in frame.get("actors", [])] != identities or not isinstance(frame.get("synthetic"), bool):
            raise ValueError("Candidate actor identity or provenance changed.")
        for key in ("source_frame", "source_time_s"):
            if frame.get(key) is not None:
                _number(frame[key])
        for actor in frame["actors"]:
            if not isinstance(actor.get("xyz"), list) or len(actor["xyz"]) != 15:
                raise ValueError("Invalid candidate joint count.")
            for joint in actor["xyz"]:
                _vector(joint, 3)
            for mask in ("observed_2d_mask", "observed_3d_mask", "supplied_3d_mask"):
                values = actor.get(mask)
                if not isinstance(values, list) or len(values) != 15 or any(type(x) is not bool for x in values):
                    raise ValueError("Invalid candidate observation mask.")
            if len(actor.get("joint_fill_reason", [])) != 15:
                raise ValueError("Candidate fill provenance is missing.")
    return identities


def _native(directory: Path) -> tuple[list[dict], dict, dict]:
    path = directory / "authority-frames.jsonl"
    if path.stat().st_size > 32 * 1024 * 1024:
        raise ValueError("Native comparison window exceeds its byte budget.")
    rows = [json.loads(line, parse_constant=lambda x: (_ for _ in ()).throw(ValueError("Nonfinite JSON")))
            for line in path.read_text().splitlines() if line.strip()]
    summary, proof = load_json(directory / "native-summary.json"), load_json(directory / "replay-proof.json")
    if not 4 <= len(rows) <= 3601 or summary.get("ticks") != len(rows) - 1 or proof.get("ticks") != len(rows) - 1:
        raise ValueError("Native tick inventory does not match its summary and replay proof.")
    revision = rows[0].get("revision")
    if not isinstance(revision, str) or not re.fullmatch(r"[a-f0-9]{40}", revision) or proof.get("revision") != revision:
        raise ValueError("Native revision identity is missing or inconsistent.")
    for i, row in enumerate(rows):
        if row.get("schema") != "frwf2.native-authority-frame.v1" or _integer(row.get("tick")) != i:
            raise ValueError("Native ticks must be complete, ordered and contiguous from zero.")
        if abs(_number(row.get("time_s")) - i / 60) > 1e-8 or row.get("revision") != revision:
            raise ValueError("Native timestamps or revision changed.")
        actors = row.get("actors", [])
        if len(actors) != 2 or {a.get("slot") for a in actors} != {0, 1} or not isinstance(row.get("events"), list):
            raise ValueError("Native pair or events are invalid.")
        for actor in actors:
            _vector(actor.get("rootXZ"), 2)
            _number(actor.get("heading_rad"))
    return rows, summary, proof


def validate_binding(supplied: dict, reference_clip_id: str, actors: list[str], *,
                     reference_frame_count: int | None = None, authority_frame_count: int | None = None) -> dict:
    """Validate authored alignment; complete endpoint coverage needs the actual input inventories."""
    validate_pair_actors(actors)
    if not isinstance(supplied, dict):
        raise ValueError("Comparison binding must be a JSON object.")
    binding = copy.deepcopy(supplied)
    if binding.get("schema") != "frwf2.motion-authority-binding.v1" or binding.get("reference_clip_id") != reference_clip_id or not isinstance(binding.get("id"), str) or not binding["id"].strip():
        raise ValueError("Binding does not identify this candidate clip.")
    if binding.get("source_action_equivalence") is not False or binding.get("purpose") != "illustrative_structural_comparison":
        raise ValueError("This adapter cannot assert source/game action equivalence.")
    if binding.get("phase_labels") != ["entry", "action", "recovery_reset"] or binding.get("origin_alignment") != "translate_each_initial_pair_midpoint_to_zero":
        raise ValueError("Unsupported authored phase or origin alignment.")
    mapping = binding.get("actor_map")
    if not isinstance(mapping, dict) or set(mapping) != set(actors) or any(type(v) is not int for v in mapping.values()) or sorted(mapping.values()) != [0, 1]:
        raise ValueError("Binding must explicitly map each candidate actor to one native seat.")
    for key, count in (("reference_frame_anchors", reference_frame_count), ("authority_tick_anchors", authority_frame_count)):
        values = binding.get(key)
        if not isinstance(values, list) or len(values) != 4:
            raise ValueError("Binding requires four explicit phase anchors.")
        values = [_integer(v) for v in values]
        if values[0] != 0 or any(b <= a for a, b in zip(values, values[1:])):
            raise ValueError("Binding anchors must increase strictly from zero.")
        if count is not None and values[-1] != count - 1:
            raise ValueError("Binding anchors must increase strictly and cover the complete input window.")
    binding["sampling"] = "Piecewise phase-normalized lookup of nearest candidate frame; native ticks and inputs unchanged."
    binding["rotation_y_rad"] = 0
    binding["spatial_scale"] = 1
    binding["phase_family_compatibility"] = "unknown"
    binding["replacement_admission"] = False
    return binding


def _binding(clip: dict, native: list[dict], actors: list[str], supplied: dict | None) -> dict:
    binding = supplied if supplied is not None else {
        "schema": "frwf2.motion-authority-binding.v1", "id": f"{clip['id']}-native-illustrative-v1",
        "reference_clip_id": clip["id"], "reference_frame_anchors": [0, clip["action_start_frame"],
        clip["action_end_frame_exclusive"], len(clip["frames"]) - 1],
        "authority_tick_anchors": [0, 36, 292, 352], "actor_map": {actors[0]: 0, actors[1]: 1},
        "phase_labels": ["entry", "action", "recovery_reset"],
        "origin_alignment": "translate_each_initial_pair_midpoint_to_zero",
        "purpose": "illustrative_structural_comparison", "source_action_equivalence": False,
    }
    return validate_binding(binding, clip["id"], actors, reference_frame_count=len(clip["frames"]), authority_frame_count=len(native))


def _midpoint(points: list[list[float]]) -> list[float]:
    return [sum(p[i] for p in points) / len(points) for i in range(2)]


def run_compare(candidate_path: Path, native_dir: Path, out: Path, binding: dict | None = None) -> dict:
    """Write one comparison row per native tick; all alignment choices remain explicit."""
    candidate_path, native_dir, out = Path(candidate_path), Path(native_dir), Path(out)
    clip = load_json(candidate_path)
    identities = _candidate(clip)
    native, native_summary, proof = _native(native_dir)
    spec = _binding(clip, native, identities, binding)
    reference_origin = _midpoint([[a["xyz"][0][0], a["xyz"][0][2]] for a in clip["frames"][0]["actors"]])
    authority_origin = _midpoint([a["rootXZ"] for a in native[0]["actors"]])
    spec["reference_origin_xz_m"], spec["authority_origin_xz_m"] = reference_origin, authority_origin
    anchor_n, anchor_r = spec["authority_tick_anchors"], spec["reference_frame_anchors"]
    rows, deltas, sampled_frames = [], [], set()
    observed2d = supplied3d = joint_slots = synthetic_rows = linked_rows = 0
    for authority in native:
        tick = authority["tick"]
        phase = min(2, max(0, bisect.bisect_right(anchor_n, tick) - 1))
        u = (tick - anchor_n[phase]) / (anchor_n[phase + 1] - anchor_n[phase])
        frame_position = anchor_r[phase] + u * (anchor_r[phase + 1] - anchor_r[phase])
        frame_index = min(len(clip["frames"]) - 1, int(math.floor(frame_position + .5)))
        reference = clip["frames"][frame_index]
        sampled_frames.add(frame_index)
        roots_r = {a["actor"]: [a["xyz"][0][0] - reference_origin[0], a["xyz"][0][2] - reference_origin[1]] for a in reference["actors"]}
        roots_n = {a["slot"]: [a["rootXZ"][0] - authority_origin[0], a["rootXZ"][1] - authority_origin[1]] for a in authority["actors"]}
        pair_r, pair_n = math.dist(*roots_r.values()), math.dist(*roots_n.values())
        delta = pair_r - pair_n
        deltas.append(delta)
        count2d = sum(sum(a["observed_2d_mask"]) for a in reference["actors"])
        count3d = sum(sum(a["supplied_3d_mask"]) for a in reference["actors"])
        observed2d += count2d; supplied3d += count3d; joint_slots += 30
        synthetic_rows += reference["synthetic"]
        linked_rows += reference.get("source_frame") is not None
        reference_payload = {k: copy.deepcopy(reference.get(k)) for k in ("frame", "time_s", "source_frame", "source_time_s", "pose_basis", "phase", "synthetic", "actors")}
        reference_payload.update({"clip_id": clip["id"], "native_game_validated": False, "contact_verified": False})
        rows.append({"schema": "frwf2.motion-authority-comparison.sample.v1", "tick": tick,
            "time_s": authority["time_s"], "binding_id": spec["id"],
            "alignment": {"phase": spec["phase_labels"][phase], "phase_fraction": u,
                "reference_frame_position": frame_position, "reference_sample_frame": frame_index,
                "phase_family_compatibility": "unknown", "action_equivalence": "not_established"},
            "reference": reference_payload,
            "authority": {k: copy.deepcopy(v) for k, v in authority.items() if k != "events"},
            "reference_events": [], "authority_events": copy.deepcopy(authority["events"]),
            "measurements": {"reference_pair_root_separation_xz_m": pair_r, "authority_pair_root_separation_xz_m": pair_n,
                "pair_root_separation_difference_m": delta,
                "aligned_root_difference_xz_m": {a: [roots_r[a][i] - roots_n[spec["actor_map"][a]][i] for i in range(2)] for a in identities},
                "observed_or_interpolated_2d_joint_fraction": count2d / 30,
                "supplied_3d_joint_fraction": count3d / 30, "without_supplied_3d_joint_fraction": 1 - count3d / 30,
                "basis": "Structural discrepancy after authored origin translation; not ground-truth reconstruction or native pose error."},
            "training_eligible": False, "replacement_admission": False, "expires_at": clip["expires_at"]})
    summary = {"schema": "frwf2.motion-authority-comparison.summary.v1", "reference_clip_id": clip["id"],
        "binding": spec, "expires_at": clip["expires_at"], "training_eligible": False, "replacement_admission": False,
        "rows": len(rows), "native_tick_start": native[0]["tick"], "native_tick_end": native[-1]["tick"],
        "timebase": 60, "native_timeline_unchanged": True, "native_input_or_state_mutations": 0,
        "native_revision": native[0]["revision"], "native_replay_deterministic": proof.get("deterministic") is True,
        "native_movement_complete": native_summary.get("completeMovement") is True,
        "native_hit_events": sum(e.get("outcome") == "hit" for r in rows for e in r["authority_events"]),
        "reference_hit_events": 0, "reference_contact_claims": 0,
        "reference_joint_order": clip["joint_order"],
        "coverage": {"comparison_joint_slots": joint_slots, "observed_or_interpolated_2d_fraction": observed2d / joint_slots,
            "supplied_3d_fraction": supplied3d / joint_slots, "without_supplied_3d_fraction": 1 - supplied3d / joint_slots,
            "source_linked_comparison_rows": linked_rows, "source_linked_row_fraction": linked_rows / len(rows),
            "generated_or_inherited_synthetic_rows": synthetic_rows, "generated_row_fraction": synthetic_rows / len(rows),
            "unique_candidate_frames_sampled": len(sampled_frames), "candidate_frames_total": len(clip["frames"]),
            "denominator": "Phase-aligned comparison rows; repeated candidate samples are not independent source observations."},
        "structural_differences": {"pair_separation_mean_difference_m": sum(deltas) / len(deltas),
            "pair_separation_rms_difference_m": math.sqrt(sum(x * x for x in deltas) / len(deltas)),
            "pair_separation_max_absolute_difference_m": max(map(abs, deltas)),
            "interpretation": "No equivalence established between action families, depth, root anchors or native poses; these differences are not acceptance scores."},
        "inputs": {"candidate_sha256": digest(candidate_path), "native_frames_sha256": digest(native_dir / "authority-frames.jsonl"),
            "native_summary_sha256": digest(native_dir / "native-summary.json"), "native_replay_proof_sha256": digest(native_dir / "replay-proof.json")},
        "limitations": ["Authored phase alignment joins separate outputs for structural review only.",
            "Candidate joint geometry is retained separately from actual native roots, states and events.",
            "No native articulated pose was rendered or replaced; no source hit, force, or action identity is inferred.",
            "Source-derived expiry is inherited unchanged. Native authority evidence does not confer training or replacement admission."]}
    require_live(clip["expires_at"])
    out.mkdir(parents=True, exist_ok=False)
    with (out / "comparison.jsonl").open("x", encoding="utf-8") as stream:
        for row in rows:
            stream.write(json.dumps(row, separators=(",", ":"), allow_nan=False) + "\n")
    require_live(clip["expires_at"])
    summary["comparison_sha256"] = digest(out / "comparison.jsonl")
    write_json(out / "comparison-summary.json", summary)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("native_dir", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--binding", type=Path)
    args = parser.parse_args()
    report = run_compare(args.candidate, args.native_dir, args.out, load_json(args.binding) if args.binding else None)
    print(json.dumps({"rows": report["rows"], "output": str(args.out), "comparison_sha256": report["comparison_sha256"]}))
