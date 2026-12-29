# tools/refinement-video/mocap.py — Import declared BVH geometry without inventing calibration.
"""BVH to complete named-joint tracks for the offline motion review pipeline.

Units, axes, anatomy, and expiry must be supplied explicitly. File format alone
never establishes measured 3D accuracy, consent, contact, or training eligibility.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

JOINT_ORDER = [
    "pelvis", "chest", "head", "near_shoulder", "near_elbow", "near_wrist",
    "far_shoulder", "far_elbow", "far_wrist", "near_hip", "near_knee", "near_ankle",
    "far_hip", "far_knee", "far_ankle",
]
CHANNELS = {axis + kind for axis in "XYZ" for kind in ("position", "rotation")}
UNIT_SCALE = {"m": 1.0, "cm": 0.01, "mm": 0.001}
PARSER_CONVENTION_SOURCE = "https://github.com/mrdoob/three.js/blob/dev/examples/jsm/loaders/BVHLoader.js"


class BVHError(ValueError):
    pass


class Tokens:
    def __init__(self, text: str):
        self.tokens = re.findall(r"[{}]|[^\s{}]+", text)
        self.position = 0

    def pop(self, expected: str | None = None) -> str:
        if self.position >= len(self.tokens):
            raise BVHError("Unexpected end of BVH.")
        value = self.tokens[self.position]
        self.position += 1
        if expected is not None and value != expected:
            raise BVHError(f"Expected {expected!r}, received {value!r}.")
        return value

    def peek(self) -> str:
        if self.position >= len(self.tokens):
            raise BVHError("Unexpected end of BVH hierarchy.")
        return self.tokens[self.position]

    def number(self) -> float:
        try:
            value = float(self.pop())
        except ValueError as error:
            raise BVHError("Invalid BVH numeric value.") from error
        if not math.isfinite(value):
            raise BVHError("Nonfinite BVH numeric value.")
        return value

    def integer(self, minimum: int, maximum: int) -> int:
        token = self.pop()
        if not re.fullmatch(r"\d+", token):
            raise BVHError("Expected a nonnegative integer.")
        number = int(token)
        if not minimum <= number <= maximum:
            raise BVHError(f"Integer outside supported bounds {minimum}..{maximum}.")
        return number


def parse_bvh(text: str) -> dict[str, Any]:
    """Strict single-root hierarchy parser, with bounded finite frame data."""
    if len(text.encode("utf-8")) > 64 * 1024 * 1024:
        raise BVHError("BVH exceeds the 64 MiB importer limit.")
    tokens = Tokens(text)
    tokens.pop("HIERARCHY")
    tokens.pop("ROOT")
    nodes: list[dict[str, Any]] = []
    names: set[str] = set()
    channel_count = 0

    def node(parent: int | None, depth: int) -> int:
        nonlocal channel_count
        if len(nodes) >= 256 or depth > 64:
            raise BVHError("Hierarchy exceeds supported node/depth bounds.")
        name = tokens.pop()
        if not re.fullmatch(r"[A-Za-z0-9_.:|/+-]{1,160}", name) or name in names:
            raise BVHError("BVH joint names must be unique supported tokens.")
        names.add(name)
        tokens.pop("{")
        tokens.pop("OFFSET")
        offset = [tokens.number() for _ in range(3)]
        tokens.pop("CHANNELS")
        count = tokens.integer(0, 6)
        channels = [tokens.pop() for _ in range(count)]
        if len(set(channels)) != count or any(channel not in CHANNELS for channel in channels):
            raise BVHError("Duplicate or unsupported BVH channel.")
        index = len(nodes)
        nodes.append({"name": name, "parent": parent, "offset": offset, "channels": channels,
                      "channel_start": channel_count, "end_sites": []})
        channel_count += count
        if channel_count > 768:
            raise BVHError("Too many hierarchy channels.")
        while tokens.peek() != "}":
            kind = tokens.pop()
            if kind == "JOINT":
                node(index, depth + 1)
            elif kind == "End":
                tokens.pop("Site")
                tokens.pop("{")
                tokens.pop("OFFSET")
                nodes[index]["end_sites"].append([tokens.number() for _ in range(3)])
                tokens.pop("}")
            else:
                raise BVHError(f"Unsupported hierarchy member {kind!r}.")
        tokens.pop("}")
        return index

    node(None, 0)
    tokens.pop("MOTION")
    tokens.pop("Frames:")
    frame_count = tokens.integer(3, 36_000)
    tokens.pop("Frame")
    tokens.pop("Time:")
    frame_time = tokens.number()
    if not 1 / 240 <= frame_time <= 1:
        raise BVHError("Supported motion sample rates are 1..240 Hz.")
    if channel_count == 0 or frame_count * channel_count > 8_000_000:
        raise BVHError("Empty or excessive motion channel data.")
    remaining = len(tokens.tokens) - tokens.position
    if remaining != frame_count * channel_count:
        raise BVHError("Declared frame count/channel count does not match motion values.")
    values = np.array([tokens.number() for _ in range(remaining)], dtype=float).reshape(frame_count, channel_count)
    return {"nodes": nodes, "values": values, "frame_count": frame_count, "frame_time_s": frame_time,
            "fps": 1 / frame_time, "channel_count": channel_count}


def _rotation(axis: str, degrees: float) -> np.ndarray:
    angle = math.radians(degrees)
    cosine, sine = math.cos(angle), math.sin(angle)
    if axis == "X":
        return np.array([[1, 0, 0], [0, cosine, -sine], [0, sine, cosine]], dtype=float)
    if axis == "Y":
        return np.array([[cosine, 0, sine], [0, 1, 0], [-sine, 0, cosine]], dtype=float)
    return np.array([[cosine, -sine, 0], [sine, cosine, 0], [0, 0, 1]], dtype=float)


def world_positions(parsed: dict[str, Any]) -> np.ndarray:
    """Forward kinematics: offset + position channels, then ordered local rotations."""
    nodes, values = parsed["nodes"], parsed["values"]
    output = np.zeros((parsed["frame_count"], len(nodes), 3), dtype=float)
    for frame_index, frame in enumerate(values):
        rotations = []
        for index, node in enumerate(nodes):
            translation = np.asarray(node["offset"], dtype=float).copy()
            rotation = np.eye(3)
            for channel_index, channel in enumerate(node["channels"]):
                value = frame[node["channel_start"] + channel_index]
                if channel.endswith("position"):
                    translation["XYZ".index(channel[0])] += value
                else:
                    rotation = rotation @ _rotation(channel[0], value)
            parent = node["parent"]
            if parent is None:
                output[frame_index, index] = translation
                rotations.append(rotation)
            else:
                output[frame_index, index] = output[frame_index, parent] + rotations[parent] @ translation
                rotations.append(rotations[parent] @ rotation)
    if not np.isfinite(output).all():
        raise BVHError("Forward kinematics produced nonfinite coordinates.")
    return output


def _axis(label: Any) -> np.ndarray:
    if not isinstance(label, str) or not re.fullmatch(r"[+-][XYZ]", label):
        raise BVHError("Axes must be explicit signed labels such as +Y or -Z.")
    vector = np.zeros(3)
    vector["XYZ".index(label[1])] = 1 if label[0] == "+" else -1
    return vector


def validate_config(config: dict[str, Any], node_names: set[str]) -> tuple[np.ndarray, float]:
    required = {"id", "source_units", "source_up_axis", "source_forward_axis", "source_handedness",
                "joint_map", "near_side", "far_side", "expires_at"}
    if required - config.keys():
        raise BVHError("Missing explicit configuration: " + ", ".join(sorted(required - config.keys())))
    if not isinstance(config["id"], str) or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,63}", config["id"]):
        raise BVHError("Unsafe motion identifier.")
    if config["source_units"] not in UNIT_SCALE:
        raise BVHError("Units must be explicitly m, cm, or mm.")
    if config["source_handedness"] != "right":
        raise BVHError("This importer requires explicitly right-handed source coordinates.")
    if {config["near_side"], config["far_side"]} != {"left", "right"}:
        raise BVHError("near_side/far_side must explicitly map to different anatomical sides.")
    mapping = config["joint_map"]
    if not isinstance(mapping, dict) or set(mapping) != set(JOINT_ORDER):
        raise BVHError("joint_map must name exactly the 15 canonical joints.")
    if any(not isinstance(name, str) or name not in node_names for name in mapping.values()):
        raise BVHError("A mapped joint is absent from this BVH hierarchy.")
    if len(set(mapping.values())) != len(JOINT_ORDER):
        raise BVHError("Each canonical joint needs a distinct supplied joint; no implicit filling is allowed.")
    up, forward = _axis(config["source_up_axis"]), _axis(config["source_forward_axis"])
    if float(up @ forward) != 0:
        raise BVHError("Up and forward axes must be orthogonal.")
    transform = np.stack([np.cross(up, forward), up, forward])
    if not np.isclose(np.linalg.det(transform), 1.0):
        raise BVHError("Axis conversion must preserve right handedness.")
    try:
        expiry = datetime.fromisoformat(config["expires_at"].replace("Z", "+00:00"))
    except (AttributeError, TypeError, ValueError) as error:
        raise BVHError("An original timezone-aware expiry is required.") from error
    if expiry.tzinfo is None or expiry <= datetime.now(timezone.utc):
        raise BVHError("Capture expiry is missing an offset or has passed; import held.")
    if config.get("calibrated_3d", False):
        raise BVHError("An importer configuration cannot assert verified capture calibration.")
    return transform, UNIT_SCALE[config["source_units"]]


def convert_bvh(text: str, config: dict[str, Any], *, source_file: str = "supplied.bvh") -> dict[str, Any]:
    parsed = parse_bvh(text)
    lookup = {node["name"]: index for index, node in enumerate(parsed["nodes"])}
    transform, unit_scale = validate_config(config, set(lookup))
    positions = world_positions(parsed)
    indices = [lookup[config["joint_map"][name]] for name in JOINT_ORDER]
    canonical = positions[:, indices] @ transform.T * unit_scale
    if not np.isfinite(canonical).all():
        raise BVHError("Coordinate conversion produced nonfinite data.")
    raw_digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
    configuration_digest = hashlib.sha256(json.dumps(config, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()
    frames = [{"frame": index, "time_s": index * parsed["frame_time_s"], "source_frame": None,
               "source_motion_frame": index, "source_motion_time_s": index * parsed["frame_time_s"],
               "actors": [{"actor": "A", "xyz": canonical[index].tolist(), "observed_mask": [True] * len(JOINT_ORDER),
                           "supplied_3d_mask": [True] * len(JOINT_ORDER), "xyz_status": "supplied_bvh_forward_kinematics_unverified"}],
               "telemetry": {"phase": "supplied_motion", "contact_verified": False, "collision_event": None}}
              for index in range(parsed["frame_count"])]
    return {"schema": "frwf2.mocap.joint-tracks.v1", "id": config["id"],
            "label": str(config.get("label", "Supplied BVH movement")), "kind": "supplied_unverified_mocap",
            "fps": parsed["fps"], "joint_order": JOINT_ORDER.copy(),
            "coordinate_system": {"units": "m", "up": "+Y", "forward": "+Z", "handedness": "right"},
            "capture": {"calibrated_3d": False, "source_format": "BVH", "source_file": source_file,
                        "source_sha256": raw_digest, "sample_provenance": "supplied_unverified",
                        "actor_identity_verified": False, "anatomy_assignment_verified": False,
                        "video_alignment_verified": False, "consent_verified": False},
            "conversion": {"source_units": config["source_units"], "scale_to_meters": unit_scale,
                           "source_up_axis": config["source_up_axis"], "source_forward_axis": config["source_forward_axis"],
                           "source_handedness": config["source_handedness"], "source_to_target_matrix": transform.tolist(),
                           "joint_map": config["joint_map"], "near_side": config["near_side"], "far_side": config["far_side"],
                           "config_sha256": configuration_digest, "original_frame_count": parsed["frame_count"],
                           "original_frame_time_s": parsed["frame_time_s"], "hierarchy_joint_count": len(parsed["nodes"]),
                           "forward_kinematics": "position = parent.position + parent.rotation * (OFFSET + local position channels); local rotations postmultiplied in declared channel order",
                           "convention_reference": PARSER_CONVENTION_SOURCE,
                           "unmapped_hierarchy_joints": [node["name"] for node in parsed["nodes"] if node["name"] not in config["joint_map"].values()],
                           "missing_joints_filled": 0, "input_frames_interpolated": 0},
            "frames": frames, "training_eligible": False, "expires_at": config["expires_at"],
            "limitations": ["Complete supplied sample channels do not establish a complete combat action or calibrated capture.",
                            "No source video alignment, contacts, damage, forces, anatomical labels, or performer identity were inferred.",
                            "End Sites are parsed as terminal offsets; only explicitly mapped named joints are exported.",
                            "Offsets and root travel use declared units; no human-size heuristic was used."]}


def import_bvh(source: Path, config: dict[str, Any], out: Path) -> dict[str, Any]:
    source, out = Path(source), Path(out)
    if not source.is_file() or source.stat().st_size > 64 * 1024 * 1024:
        raise BVHError("Source is missing or exceeds 64 MiB.")
    raw = source.read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise BVHError("BVH must be UTF-8/ASCII text.") from error
    clip = convert_bvh(text, config, source_file=source.name)
    digest = hashlib.sha256(raw).hexdigest()
    clip["capture"]["source_sha256"] = digest
    if out.exists() and any(out.iterdir()):
        raise FileExistsError("A new or empty output directory is required.")
    out.mkdir(parents=True, exist_ok=True)
    (out / "clips").mkdir()
    clip_path = f"clips/{clip['id']}.json"
    (out / clip_path).write_text(json.dumps(clip, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    manifest = {"schema": "frwf2.motion-reference.bundle.v1",
                "source": {"file": source.name, "sha256": digest, "type": "supplied_unverified_bvh", "fps": clip["fps"]},
                "private_raw_reference_delete_no_later_than_utc": config["expires_at"],
                "deadline_basis": "explicit original source expiry supplied by caller; importer does not renew it",
                "clips": [{"id": clip["id"], "label": clip["label"], "kind": clip["kind"],
                           "frames": len(clip["frames"]), "clip_path": clip_path}],
                "training_admission": "held; format and mapping do not verify calibration, consent, or source authority",
                "training_eligible": False, "source_bytes_embedded": False}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    return {"schema": "frwf2.mocap-import.result.v1", "source_sha256": digest, "id": clip["id"],
            "source_frames_imported": len(clip["frames"]), "joints_per_frame": len(JOINT_ORDER),
            "source_fps": clip["fps"], "units": "m", "supplied_sample_channels_complete": True,
            "calibrated_3d_verified": False, "complete_combat_movement_verified": False,
            "training_eligible": False, "expires_at": config["expires_at"], "manifest": "manifest.json", "clip": clip_path}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("config", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    print(json.dumps(import_bvh(args.source, json.loads(args.config.read_text(encoding="utf-8")), args.out), indent=2))
