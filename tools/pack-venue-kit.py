"""Rebuild the ten static Ringside Wreckage and Federation Grounds GLBs."""

import argparse
import hashlib
import io
import json
import struct
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from PIL import Image

KIT = Path(__file__).resolve().parents[1] / "public" / "kit"
MODELS = (
    "folding-chair", "galvanized-trash-bin", "steel-barricade", "timber-shipping-pallet",
    "hay-bale", "equipment-case", "event-string-lights", "timber-fence-2m",
    "corrugated-steel-roof-panel", "oak-tree-a",
)


def transform(node):
    if "matrix" in node:
        return np.array(node["matrix"]).reshape(4, 4).T
    x, y, z, w = node.get("rotation", (0, 0, 0, 1))
    rotation = np.array([
        [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
        [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
        [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)],
    ])
    matrix = np.eye(4)
    matrix[:3, :3] = rotation @ np.diag(node.get("scale", (1, 1, 1)))
    matrix[:3, 3] = node.get("translation", (0, 0, 0))
    return matrix


def pack(source):
    size = struct.unpack_from("<I", source, 12)[0]
    gltf = json.loads(source[20:20+size])
    binary = source[28+size:]
    # The game animates the whole object from authoritative state. Bake its source rest pose.
    if gltf.get("skins"):
        raise ValueError("Use the character pipeline for skinned geometry")
    data, views, accessors = bytearray(), [], []

    def add_buffer(raw):
        data.extend(b"\0" * (-len(data) % 4))
        views.append(dict(buffer=0, byteOffset=len(data), byteLength=len(raw)))
        data.extend(raw)
        return len(views) - 1

    def read(index):
        entry = gltf["accessors"][index]
        view = gltf["bufferViews"][entry["bufferView"]]
        dtype = np.dtype({5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[entry["componentType"]])
        width = {"VEC3": 3, "VEC2": 2, "SCALAR": 1}[entry["type"]]
        return np.ndarray(
            (entry["count"], width), dtype=dtype, buffer=binary,
            offset=view.get("byteOffset", 0) + entry.get("byteOffset", 0),
            strides=(view.get("byteStride", dtype.itemsize * width), dtype.itemsize),
        )

    def add_accessor(values, kind, component, bounds=False):
        entry = dict(bufferView=add_buffer(values.tobytes()), componentType=component,
                     count=len(values), type=kind)
        if bounds:
            entry.update(min=values.min(axis=0).tolist(), max=values.max(axis=0).tolist())
        accessors.append(entry)
        return len(accessors) - 1

    buckets = [[] for _ in gltf["materials"]]

    def visit(index, parent):
        node = gltf["nodes"][index]
        world = parent @ transform(node)
        if "mesh" in node:
            for primitive in gltf["meshes"][node["mesh"]]["primitives"]:
                attr = primitive["attributes"]
                positions = read(attr["POSITION"]) @ world[:3, :3].T + world[:3, 3]
                normals = read(attr["NORMAL"]) @ np.linalg.inv(world[:3, :3])
                normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=1)[:, None])
                uv = read(attr["TEXCOORD_0"]) if "TEXCOORD_0" in attr else np.zeros((len(positions), 2))
                vertices = np.column_stack([positions, normals, uv]).round(6).astype("<f4")
                if "indices" in primitive:
                    vertices = vertices[read(primitive["indices"]).ravel()]
                buckets[primitive["material"]].append(vertices)
        for child in node.get("children", []):
            visit(child, world)

    for node in gltf["scenes"][gltf.get("scene", 0)]["nodes"]:
        visit(node, np.eye(4))
    primitives = []
    for material, bucket in enumerate(buckets):
        if not bucket:
            continue
        vertices, indices = np.unique(np.concatenate(bucket), axis=0, return_inverse=True)
        if len(vertices) >= 65536:
            raise ValueError("Material batch exceeds the 16-bit index budget")
        attrs = {
            "POSITION": add_accessor(vertices[:, :3].copy(), "VEC3", 5126, True),
            "NORMAL": add_accessor(vertices[:, 3:6].copy(), "VEC3", 5126),
        }
        if "baseColorTexture" in gltf["materials"][material].get("pbrMetallicRoughness", {}):
            attrs["TEXCOORD_0"] = add_accessor(vertices[:, 6:].copy(), "VEC2", 5126)
        primitives.append(dict(attributes=attrs, indices=add_accessor(indices.astype("<u2"), "SCALAR", 5123),
                               material=material))

    images = []
    for entry in gltf.get("images", []):
        view = gltf["bufferViews"][entry["bufferView"]]
        start = view.get("byteOffset", 0)
        img = Image.open(io.BytesIO(binary[start:start+view["byteLength"]])).convert("RGB")
        img.thumbnail((512, 512))
        output = io.BytesIO()
        img.save(output, "JPEG", quality=82, optimize=True)
        images.append(dict(bufferView=add_buffer(output.getvalue()), mimeType="image/jpeg"))
    data.extend(b"\0" * (-len(data) % 4))
    result = dict(asset={"version": "2.0"}, scene=0, scenes=[{"nodes": [0]}], nodes=[{"mesh": 0}],
                  meshes=[{"primitives": primitives}], materials=gltf["materials"], accessors=accessors,
                  bufferViews=views, buffers=[{"byteLength": len(data)}])
    if "extensionsUsed" in gltf:
        result["extensionsUsed"] = gltf["extensionsUsed"]
    if images:
        result.update(images=images, textures=gltf["textures"], samplers=gltf.get("samplers", [{}]))
    raw = json.dumps(result, separators=(",", ":")).encode()
    raw += b" " * (-len(raw) % 4)
    return (struct.pack("<4sIIII", b"glTF", 2, len(raw)+len(data)+28, len(raw), 0x4E4F534A)
            + raw + struct.pack("<II", len(data), 0x004E4942) + data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--check", action="store_true", help="verify rebuilt digests without writing files")
    args = parser.parse_args()
    manifest = json.loads((KIT / "sources.json").read_text())
    with ZipFile(args.archive) as archive:
        for model in MODELS:
            name = model + ".glb"
            entry = manifest[name]
            source = archive.read(name)
            if hashlib.sha256(source).hexdigest() != entry["sourceSha256"]:
                raise ValueError("Source digest mismatch for " + name)
            packed = pack(source)
            if hashlib.sha256(packed).hexdigest() != entry["sha256"]:
                raise ValueError("Runtime digest mismatch for " + name)
            if not args.check:
                (KIT / name).write_bytes(packed)
            print(name, len(packed))


if __name__ == "__main__":
    main()
