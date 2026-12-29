# tools/refinement-video/run.py — Execute a provenance-preserving video-to-motion review job.
"""Optional offline pipeline. Private output must be outside the source checkout."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import time

from integrity import digest, inventory, load_json, require_live, verify_inventory, verify_reference, write_json

SCHEMA = "frwf2.video-combat.job.v2"


def tool_versions() -> dict:
    import numpy
    import PIL
    import scipy
    result = {"python": platform.python_version(), "numpy": numpy.__version__, "Pillow": PIL.__version__, "scipy": scipy.__version__}
    for command in ["ffmpeg", "ffprobe", "node"]:
        option = "--version" if command == "node" else "-version"
        run = subprocess.run([command, option], capture_output=True, text=True, check=True)
        result[command] = run.stdout.splitlines()[0]
    return result


def fingerprint(inputs: dict) -> str:
    return hashlib.sha256(json.dumps(inputs, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def pipeline(source: Path, reference: Path, baseline: Path, out: Path, *, resume: bool = False,
             render_media: bool = True, native_repo: Path | None = None,
             native_manifest: Path | None = None, profiles: list[str] | None = None,
             support_hints_path: Path | None = None) -> dict:
    source, reference, baseline, out = (p.resolve() for p in [source, reference, baseline, out])
    original = verify_reference(reference, source)
    expires = original["private_raw_reference_delete_no_later_than_utc"]
    require_live(expires)
    if (native_repo is None) != (native_manifest is None):
        raise ValueError("Native execution needs both the repository and exact source manifest.")
    if out == reference or out.is_relative_to(reference) or source.is_relative_to(out) or baseline.is_relative_to(out):
        raise ValueError("Output must not contain or overwrite its inputs.")
    if native_repo and out.is_relative_to(native_repo.resolve()):
        raise ValueError("Private generated evidence must be outside the Git repository.")
    support_hints = load_json(support_hints_path) if support_hints_path else None
    if support_hints is not None:
        if support_hints.get("schema") != "frwf2.authored-support-hints.v1" or support_hints.get("source_sha256") != original["source"]["sha256"] or support_hints.get("expires_at") != expires:
            raise ValueError("Support assumptions must identify the same source and original expiry.")
        if not set(support_hints.get("clips", {})).issubset({x["id"] for x in original["clips"]}):
            raise ValueError("Support assumptions refer to unknown clips.")
    directory = Path(__file__).parent
    code = {p.name: digest(p) for p in sorted(directory.iterdir()) if p.suffix in {".py", ".mjs", ".html"}}
    inputs = {"source_sha256": digest(source), "reference_files": inventory(reference),
              "baseline_sha256": digest(baseline), "code": code, "expires_at": expires,
              "render_media": render_media, "profiles": profiles,
              "support_hints": support_hints,
              "native_manifest_sha256": digest(native_manifest) if native_manifest else None}
    identity = fingerprint(inputs)
    path = out / "job.json"
    if out.exists() and any(out.iterdir()):
        if not resume or not path.is_file():
            raise FileExistsError("Use a new output directory, or --resume for a matching job.")
        job = load_json(path)
        if job.get("schema") != SCHEMA or job.get("input_fingerprint") != identity:
            raise ValueError("Resume inputs, code, settings, or lifetime changed; start a new job.")
        require_live(job["expires_at"])
    else:
        out.mkdir(parents=True, exist_ok=True, mode=0o700)
        job = {"schema": SCHEMA, "input_fingerprint": identity, "inputs": inputs,
               "created_at": datetime.now(timezone.utc).isoformat(), "expires_at": expires,
               "baseline_revision": load_json(baseline)["revision"], "tools": tool_versions(),
               "status": "running", "stages": {}, "training_eligible": False,
               "live_runtime_modified": False, "animation_replacement_qualified": False}
        write_json(path, job)
    lock = out / ".running"
    fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.close(fd)

    def stage(name: str, action):
        require_live(expires)
        previous = job["stages"].get(name)
        target = out / name
        if previous and previous.get("status") == "complete":
            verify_inventory(target, previous["artifacts"])
            previous["last_access"] = "reused_after_checksum_verification"
            write_json(path, job)
            return previous["result"]
        if target.exists():
            if not previous or target.is_symlink() or any(p.is_symlink() for p in target.rglob("*")):
                raise ValueError("Unowned or linked partial stage cannot be removed automatically.")
            shutil.rmtree(target)
        job["stages"][name] = {"status": "running", "started_at": datetime.now(timezone.utc).isoformat()}
        write_json(path, job)
        start = time.monotonic()
        result = action(target)
        require_live(expires)
        job["stages"][name].update({"status": "complete", "elapsed_s": round(time.monotonic()-start, 3),
                                    "artifacts": inventory(target), "result": result})
        write_json(path, job)
        print(json.dumps({"stage": name, "status": "complete", "elapsed_s": job["stages"][name]["elapsed_s"]}), flush=True)
        return result

    try:
        from video import run_video
        from motion import run_motion
        from render import run_review
        stage("video", lambda p: run_video(source, reference, p))
        stage("motion", lambda p: run_motion(reference, baseline, p, profiles, support_hints))
        if native_repo and native_manifest:
            def native(target):
                run = subprocess.run(["node", str(directory/"runtime-adapter.mjs"), "--repo", str(native_repo),
                                      "--source-manifest", str(native_manifest), "--out", str(target)],
                                     capture_output=True, text=True, check=True)
                return json.loads(run.stdout)
            stage("native", native)
            from compare import run_compare
            stage("comparison", lambda p: run_compare(out/"motion/clips/E01.json", out/"native", p))
        stage("review", lambda p: run_review(reference, out/"motion", out/"video", p, render_media=render_media))
        job["status"] = "complete"
        job["completed_at"] = datetime.now(timezone.utc).isoformat()
        job["qualification"] = {"image_measurement": "complete", "motion_candidate_timeline": "complete",
            "source_movement_fidelity": "not-established", "native_authority_fixture": "passed" if native_repo else "not-run",
            "native_rendered_retargeting": "not-run", "live_animation_replacement": "not-qualified",
            "browser_media_playback": "not-run", "physical_deletion_service": "not-installed"}
        write_json(path, job)
        return job
    except Exception as exc:
        job["status"] = "failed"
        job["failure"] = {"type": type(exc).__name__, "message": str(exc)}
        write_json(path, job)
        raise
    finally:
        lock.unlink(missing_ok=True)


def verify_job(out: Path) -> dict:
    job = load_json(out/"job.json")
    if job.get("schema") != SCHEMA:
        raise ValueError("Unknown job schema.")
    require_live(job["expires_at"])
    if job.get("status") != "complete":
        raise ValueError("Job is incomplete.")
    for name, stage in job["stages"].items():
        if stage.get("status") != "complete":
            raise ValueError("Stage is incomplete.")
        verify_inventory(out/name, stage["artifacts"])
    return {"status": "verified", "stages": len(job["stages"]), "input_fingerprint": job["input_fingerprint"], "expires_at": job["expires_at"]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?"); parser.add_argument("reference", type=Path, nargs="?")
    parser.add_argument("baseline", type=Path, nargs="?"); parser.add_argument("out", type=Path, nargs="?")
    parser.add_argument("--resume", action="store_true"); parser.add_argument("--no-media", action="store_true")
    parser.add_argument("--native-repo", type=Path); parser.add_argument("--native-manifest", type=Path)
    parser.add_argument("--profiles", nargs="+"); parser.add_argument("--verify", type=Path)
    parser.add_argument("--support-hints", type=Path)
    args = parser.parse_args()
    if args.verify:
        print(json.dumps(verify_job(args.verify), indent=2)); return
    if any(p is None for p in [args.source,args.reference,args.baseline,args.out]):
        parser.error("Required: SOURCE REFERENCE_BASELINE_DIRECTORY ROSTER_BASELINE_JSON NEW_OUTPUT_DIRECTORY")
    job = pipeline(args.source,args.reference,args.baseline,args.out,resume=args.resume,render_media=not args.no_media,
                   native_repo=args.native_repo,native_manifest=args.native_manifest,profiles=args.profiles,
                   support_hints_path=args.support_hints)
    print(json.dumps({key:value for key,value in job.items() if key not in {"inputs","stages"}},indent=2))


if __name__ == "__main__":
    main()
