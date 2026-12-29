# tools/refinement-video/native_rig.py — Inspect exact original rig bytes before claiming animation compatibility.
"""Read original FRWF GLB skeletons without treating raw geometry as a fitted runtime actor."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import struct

import numpy as np

JOINT_ORDER = ("pelvis", "chest", "head", "near_shoulder", "near_elbow", "near_wrist",
               "far_shoulder", "far_elbow", "far_wrist", "near_hip", "near_knee", "near_ankle",
               "far_hip", "far_knee", "far_ankle")
BONES = ((0, 1), (1, 2), (1, 3), (3, 4), (4, 5), (1, 6), (6, 7), (7, 8),
         (0, 9), (9, 10), (10, 11), (0, 12), (12, 13), (13, 14))
_DTYPES = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
_WIDTHS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class RigError(ValueError):
    """Unsupported or inconsistent rig data, never an invitation to infer missing data."""


def _index(value, length, label):
    if type(value) is not int or not 0 <= value < length:
        raise RigError(f"Invalid {label} index.")
    return value


def read_glb(path: Path, expected_blob: str):
    if not re.fullmatch(r"[a-f0-9]{40}", expected_blob or ""):
        raise RigError("An independently verified Git blob SHA is required.")
    if not 20 <= path.stat().st_size <= 128 * 1024 * 1024:
        raise RigError("GLB is empty, truncated, or above the bounded inspection size.")
    raw = path.read_bytes()
    actual_blob = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
    if actual_blob != expected_blob:
        raise RigError("Original rig bytes do not match the expected Git blob.")
    magic, version, size = struct.unpack_from("<III", raw)
    if (magic, version, size) != (0x46546C67, 2, len(raw)):
        raise RigError("Invalid GLB 2.0 header or length.")
    chunks, offset = [], 12
    while offset < len(raw):
        if offset + 8 > len(raw):
            raise RigError("Truncated GLB chunk header.")
        length, kind = struct.unpack_from("<II", raw, offset)
        offset += 8
        if length % 4 or offset + length > len(raw):
            raise RigError("Invalid GLB chunk bounds or alignment.")
        chunks.append((kind, raw[offset:offset + length]))
        offset += length
    if [kind for kind, _ in chunks] != [0x4E4F534A, 0x004E4942]:
        raise RigError("Inspection requires exactly one JSON chunk and one embedded binary chunk.")
    def finite_json(value):
        raise RigError(f"Nonfinite JSON: {value}")
    gltf = json.loads(chunks[0][1], parse_constant=finite_json)
    if gltf.get("asset", {}).get("version") != "2.0" or gltf.get("extensionsRequired"):
        raise RigError("Only unextended glTF 2.0 rigs are supported.")
    buffers = gltf.get("buffers", [])
    if len(buffers) != 1 or buffers[0].get("uri") is not None:
        raise RigError("External or multiple buffers are not read by this inspector.")
    declared = buffers[0].get("byteLength")
    if type(declared) is not int or not 0 <= len(chunks[1][1]) - declared <= 3:
        raise RigError("Embedded buffer length is inconsistent.")
    return gltf, chunks[1][1][:declared], {"git_blob": actual_blob, "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw)}


def accessor(gltf, binary, index):
    entries = gltf.get("accessors", [])
    spec = entries[_index(index, len(entries), "accessor")]
    if spec.get("sparse") or spec.get("normalized") or spec.get("type") not in _WIDTHS:
        raise RigError("Sparse, normalized, or unsupported accessor requires an explicit implementation.")
    if spec.get("componentType") not in _DTYPES:
        raise RigError("Unsupported accessor component type.")
    views = gltf.get("bufferViews", [])
    view = views[_index(spec.get("bufferView"), len(views), "buffer view")]
    if view.get("buffer", 0) != 0:
        raise RigError("Accessor does not use the embedded buffer.")
    dtype, width = np.dtype(_DTYPES[spec["componentType"]]), _WIDTHS[spec["type"]]
    count, start, view_length, local = spec.get("count"), view.get("byteOffset", 0), view.get("byteLength"), spec.get("byteOffset", 0)
    stride = view.get("byteStride", dtype.itemsize * width)
    if any(type(v) is not int for v in (count, start, view_length, local, stride)):
        raise RigError("Accessor offsets and counts must be integers.")
    if not 1 <= count <= 5_000_000 or min(start, view_length, local) < 0:
        raise RigError("Accessor size is outside bounded inspection limits.")
    if stride < dtype.itemsize * width or stride % dtype.itemsize or (start + local) % dtype.itemsize:
        raise RigError("Invalid accessor stride or alignment.")
    if start + view_length > len(binary) or local + (count - 1) * stride + width * dtype.itemsize > view_length:
        raise RigError("Accessor extends beyond its buffer view.")
    values = np.ndarray((count, width), dtype=dtype, buffer=binary, offset=start + local, strides=(stride, dtype.itemsize)).astype(float)
    if not np.isfinite(values).all():
        raise RigError("Nonfinite accessor values.")
    return values


def node_worlds(gltf):
    nodes = gltf.get("nodes", [])
    if not 1 <= len(nodes) <= 256:
        raise RigError("Unsupported node count.")
    parents = {}
    for parent, node in enumerate(nodes):
        for child in node.get("children", []):
            _index(child, len(nodes), "child node")
            if child in parents:
                raise RigError("A node has multiple parents.")
            parents[child] = parent
    locals_, worlds, visiting = [], {}, set()
    for node in nodes:
        if "matrix" in node:
            if any(key in node for key in ("translation", "rotation", "scale")):
                raise RigError("A node cannot mix matrix and TRS transforms.")
            matrix = np.asarray(node["matrix"], dtype=float)
            if matrix.shape != (16,):
                raise RigError("Invalid node matrix.")
            matrix = matrix.reshape((4, 4), order="F")
        else:
            translation = np.asarray(node.get("translation", [0, 0, 0]), dtype=float)
            rotation = np.asarray(node.get("rotation", [0, 0, 0, 1]), dtype=float)
            scale = np.asarray(node.get("scale", [1, 1, 1]), dtype=float)
            if translation.shape != (3,) or rotation.shape != (4,) or scale.shape != (3,) or abs(float(np.linalg.norm(rotation)) - 1) > 1e-5:
                raise RigError("Invalid TRS shape or quaternion norm.")
            x, y, z, w = rotation
            matrix = np.eye(4)
            matrix[:3, :3] = np.array([[1 - 2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
                                       [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
                                       [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]) @ np.diag(scale)
            matrix[:3, 3] = translation
        if not np.isfinite(matrix).all() or not np.allclose(matrix[3], [0, 0, 0, 1]) or abs(np.linalg.det(matrix[:3, :3])) < 1e-12:
            raise RigError("Node transform must be a finite invertible affine transform.")
        locals_.append(matrix)
    def visit(index):
        if index in worlds:
            return worlds[index]
        if index in visiting:
            raise RigError("Node hierarchy contains a cycle.")
        visiting.add(index)
        worlds[index] = (visit(parents[index]) if index in parents else np.eye(4)) @ locals_[index]
        visiting.remove(index)
        return worlds[index]
    for index in range(len(nodes)):
        visit(index)
    return worlds, parents


def inspect_native_rig(path: Path, expected_blob: str, profile: dict, near_side: str):
    if near_side not in ("left", "right"):
        raise RigError("Explicit near-side anatomical assignment is required.")
    height = profile.get("physics", {}).get("standingHeightM")
    if type(height) not in (float, int) or not math.isfinite(height) or height <= 0:
        raise RigError("Profile must declare a finite positive standing height in metres.")
    gltf, binary, identity = read_glb(path, expected_blob)
    nodes, meshes, skins = gltf["nodes"], gltf.get("meshes", []), gltf.get("skins", [])
    worlds, parents = node_worlds(gltf)
    joint_ids = set()
    for skin in skins:
        if len(set(skin.get("joints", []))) != len(skin.get("joints", [])):
            raise RigError("A skin repeats a joint index.")
        for index in skin.get("joints", []):
            joint_ids.add(_index(index, len(nodes), "skin joint"))
    if not joint_ids:
        raise RigError("No original skin joints are present.")
    names = {}
    for index in joint_ids:
        name = nodes[index].get("name")
        if not name or name in names:
            raise RigError("Skin joints need unique nonempty names for explicit mapping.")
        names[name] = index
    far = "right" if near_side == "left" else "left"
    mapped = ("pelvis", "chest", "head", near_side+"UpperArm", near_side+"Forearm", near_side+"Hand",
              far+"UpperArm", far+"Forearm", far+"Hand", near_side+"Thigh", near_side+"Shin", near_side+"Foot",
              far+"Thigh", far+"Shin", far+"Foot")
    if not set(mapped).issubset(names):
        raise RigError("The native rig lacks one or more explicitly required canonical joints.")
    bounds, inverse_residuals, mesh_count, vertex_count = [], [], 0, 0
    for node_id, node in enumerate(nodes):
        if "mesh" not in node:
            continue
        mesh = meshes[_index(node["mesh"], len(meshes), "mesh")]
        skin = None
        if "skin" in node:
            skin = skins[_index(node["skin"], len(skins), "skin")]
            joint_list = skin["joints"]
            inverse = accessor(gltf, binary, skin.get("inverseBindMatrices"))
            if inverse.shape != (len(joint_list), 16):
                raise RigError("Inverse bind matrices do not match the skin joint count.")
            for index, joint in enumerate(joint_list):
                rest = worlds[joint] @ inverse[index].reshape((4, 4), order="F")
                inverse_residuals.append(float(np.max(np.abs(rest - np.eye(4)))))
        for primitive in mesh.get("primitives", []):
            attributes = primitive.get("attributes", {})
            if "WEIGHTS_1" in attributes or "JOINTS_1" in attributes:
                raise RigError("More than four skin influences require an explicit implementation.")
            positions = accessor(gltf, binary, attributes.get("POSITION"))
            if positions.shape[1] != 3 or primitive.get("targets"):
                raise RigError("Inspection requires VEC3 positions without morph targets.")
            homogeneous = np.c_[positions, np.ones(len(positions))]
            if skin is not None:
                weights = accessor(gltf, binary, attributes.get("WEIGHTS_0"))
                joints = accessor(gltf, binary, attributes.get("JOINTS_0"))
                if weights.shape != (len(positions), 4) or joints.shape != weights.shape:
                    raise RigError("Skin weights and joint indices must have four components per vertex.")
                if (weights < 0).any() or np.max(np.abs(weights.sum(axis=1)-1)) > 1e-4:
                    raise RigError("Invalid skin weights; geometry cannot be silently repaired.")
                if not np.equal(joints, np.floor(joints)).all() or (joints < 0).any() or (joints >= len(joint_list)).any():
                    raise RigError("Skin joint indices are out of range.")
                transformed = np.zeros_like(homogeneous)
                for slot in range(4):
                    for joint_index in np.unique(joints[:, slot].astype(int)):
                        mask = joints[:, slot] == joint_index
                        matrix = worlds[joint_list[joint_index]] @ inverse[joint_index].reshape((4, 4), order="F")
                        transformed[mask] += (homogeneous[mask] @ matrix.T) * weights[mask, slot, None]
            else:
                transformed = homogeneous @ worlds[node_id].T
            bounds.extend([transformed[:, :3].min(axis=0), transformed[:, :3].max(axis=0)])
            vertex_count += len(positions)
        mesh_count += 1
    if not bounds:
        raise RigError("No measurable mesh positions.")
    low, high = np.min(bounds, axis=0), np.max(bounds, axis=0)
    raw_height = float(high[1] - low[1])
    if raw_height <= 1e-8:
        raise RigError("Degenerate source mesh height.")
    target_scale = height / raw_height
    raw_points = np.asarray([worlds[names[name]][:3, 3] for name in mapped])
    points = raw_points * target_scale
    points[:, 1] -= low[1] * target_scale
    lengths = [float(np.linalg.norm(points[b]-points[a])) for a, b in BONES]
    return {"schema": "frwf2.native-rig-inspection.v1", "asset": identity, "profile_id": profile["id"],
            "evidence_basis": "exact_original_glb_bytes_and_cpu_skin_bind_evaluation",
            "raw_mesh_count": mesh_count, "raw_vertex_count": vertex_count, "skin_count": len(skins),
            "native_joint_count": len(joint_ids), "animation_count": len(gltf.get("animations", [])),
            "native_joint_names": sorted(names), "canonical_joint_order": list(JOINT_ORDER),
            "canonical_to_native": dict(zip(JOINT_ORDER, mapped)), "near_side": near_side, "far_side": far,
            "unmapped_native_joints": sorted(set(names) - set(mapped)),
            "canonical_mapping_complete": True, "full_native_motion_coverage": False,
            "native_joint_mapping_fraction": len(mapped) / len(joint_ids),
            "source_bounds": {"min": low.tolist(), "max": high.tolist(), "height": raw_height},
            "target_catalog_height_m": height, "raw_to_catalog_scale": target_scale,
            "scaled_raw_rest_xyz_m": points.tolist(), "canonical_bone_indices": [list(pair) for pair in BONES],
            "scaled_raw_bone_lengths_m": lengths,
            "maximum_inverse_bind_identity_residual": max(inverse_residuals, default=None),
            "source_canonical_parent_names": {name: nodes[parents[names[name]]].get("name") if names[name] in parents else None for name in mapped},
            "runtime_hierarchy_required": True, "fitted_runtime_actor_evaluated": False,
            "native_skin_animation_validated": False, "native_contact_validated": False, "replacement_eligible": False,
            "next_required_evidence": ["Execute buildActor with exact supported Three dependency, original mesh fitting, and runtime hierarchy.",
                                       "Solve native local joint rotations including abdomen, hands, fingers, feet, and twist policy.",
                                       "Measure native skinned playback, pair contact, floor clearance, and release/recovery transitions."],
            "limitations": ["Catalogue scale applied to the raw source envelope is a sizing comparison, not buildActor output.",
                            "Runtime body-volume fitting, boot fitting, anatomy, bindAthlete, and gear can change native dimensions.",
                            "Unmapped native joints have no captured movement in the 15-joint reference.",
                            "Bind-space CPU measurements are not native rendered animation, contact, or source-motion recovery."]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("glb", type=Path); parser.add_argument("expected_blob")
    parser.add_argument("baseline", type=Path); parser.add_argument("profile_id")
    parser.add_argument("output", type=Path); parser.add_argument("--near-side", choices=("left", "right"), required=True)
    args = parser.parse_args()
    baseline_raw = args.baseline.read_bytes()
    baseline = json.loads(baseline_raw)
    if baseline.get("schema") != "frwf2.roster-sizing-baseline.v1" or not re.fullmatch(r"[a-f0-9]{40}", baseline.get("revision", "")):
        parser.error("A supported roster baseline with an exact revision is required.")
    profile = next((item for item in baseline["roster"] if item["id"] == args.profile_id), None)
    if profile is None:
        parser.error("Profile is absent from the selected roster baseline.")
    result = inspect_native_rig(args.glb, args.expected_blob, profile, args.near_side)
    result["baseline_revision"] = baseline["revision"]
    result["baseline_catalog_blob"] = baseline["catalog_blob"]
    result["baseline_file_sha256"] = hashlib.sha256(baseline_raw).hexdigest()
    with args.output.open("x", encoding="utf-8") as output:
        json.dump(result, output, indent=2, allow_nan=False); output.write("\n")
