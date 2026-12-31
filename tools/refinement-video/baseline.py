# tools/refinement-video/baseline.py — Read wrestler scale from a pinned local catalogue, never from camera zoom.
"""Generate an explicit reference-sizing baseline from FRWF2 catalogue bytes."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import re

from integrity import _regular_reader, decode_json


def from_catalog(path: Path, revision: str) -> dict:
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise ValueError("Provide the exact source revision; the catalogue bytes remain independently identified.")
    with _regular_reader(path, "rb") as reader:
        raw = reader.read()
    catalog = decode_json(raw)
    if not isinstance(catalog, dict) or not isinstance(catalog.get("roster"), list):
        raise ValueError("Catalogue must contain a roster array.")
    roster, seen = [], set()
    for entry in catalog["roster"]:
        if not isinstance(entry, dict):
            raise ValueError("Roster entries must be objects.")
        key, physics, name = entry.get("id"), entry.get("physics"), entry.get("name")
        if not isinstance(key, str) or key in seen or not re.fullmatch(r"[a-z][a-z0-9_]*", key):
            raise ValueError("Invalid or duplicate roster ID.")
        if not isinstance(name, str) or not name.strip() or not isinstance(physics, dict):
            raise ValueError(f"Invalid roster name or physics object: {key}")
        seen.add(key)
        required = ("standingHeightM", "shoulderWidthM", "hipWidthM", "reachM")
        optional = ("armLength", "legLength", "torsoLength")
        for field in required + tuple(name for name in optional if name in physics):
            value = physics.get(field)
            # Booleans compare as integers in Python; they are not measurements.
            try:
                valid = type(value) in (int, float) and math.isfinite(value) and value > 0
            except OverflowError:
                valid = False
            if not valid:
                raise ValueError(f"Missing explicit finite positive sizing baseline: {key}.{field}")
        roster.append({"id": key, "name": name, "physics": physics})
    if not {"chad", "dale"}.issubset(seen):
        raise ValueError("Default pair is absent; use a reviewed roster baseline.")
    return {"schema": "frwf2.roster-sizing-baseline.v1", "revision": revision,
            "repository": "mbarbine/plathorm-FRWF-2",
            "catalog_blob": hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest(),
            "catalog_sha256": hashlib.sha256(raw).hexdigest(), "revision_attestation": "caller supplied; verify catalogue blob against that revision before promotion",
            "axes": {"up": "Y", "ground_plane": ["X", "Z"], "forward_at_yaw_zero": "+Z"},
            "units": {"standingHeightM": "m", "shoulderWidthM": "m", "hipWidthM": "m", "reachM": "m",
                      "armLength": "dimensionless factor", "legLength": "dimensionless factor", "torsoLength": "dimensionless factor"},
            "default_pair": ["chad", "dale"], "roster": roster,
            "fitting": "Match neutral standing-envelope dimensions once per actor; keep scale and limb lengths fixed throughout motion. Fitted native GLB segment lengths are not supplied by the catalogue."}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path); parser.add_argument("revision"); parser.add_argument("output", type=Path)
    args = parser.parse_args()
    result = from_catalog(args.catalog, args.revision)
    with args.output.open("x") as handle:
        json.dump(result, handle, indent=2, allow_nan=False); handle.write("\n")
