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
import stat
import subprocess
import sys
import time

from integrity import contained, deadline_guard, digest, inventory, load_json, require_live, verify_inventory, verify_inventory_identity, verify_reference, write_json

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


def reference_qualification(native_fixture: bool) -> dict[str, str]:
    return {"image_measurement": "complete", "motion_candidate_timeline": "complete",
            "source_movement_fidelity": "not-established", "native_authority_fixture": "passed" if native_fixture else "not-run",
            "native_rendered_retargeting": "not-run", "live_animation_replacement": "not-qualified",
            "browser_media_playback": "not-run", "physical_deletion_service": "not-installed"}


def validate_job_receipt(job: dict, *, completed: bool = False, check_deadline=None) -> set[str]:
    if not isinstance(job, dict) or job.get("schema") != SCHEMA:
        raise ValueError("Unknown job schema.")
    # This pipeline produces reference-only evidence, never training permission
    # or a qualified live replacement. Older receipts can be inspected for
    # structure and bytes, but resuming requires the explicit negative flags.
    for flag in ("training_eligible", "live_runtime_modified", "animation_replacement_qualified"):
        if flag in job or not completed:
            if job.get(flag) is not False:
                raise ValueError("Job receipt must preserve reference-only scope.")
    inputs = job.get("inputs")
    required_inputs = {"source_sha256", "reference_files", "baseline_sha256", "code", "expires_at",
                       "render_media", "profiles", "support_hints", "native_manifest_sha256"}
    if not isinstance(inputs, dict) or not required_inputs.issubset(inputs):
        raise ValueError("Job input receipt is incomplete.")
    if job.get("input_fingerprint") != fingerprint(inputs):
        raise ValueError("Job input receipt does not match its fingerprint.")
    if not isinstance(job.get("expires_at"), str) or job["expires_at"] != inputs["expires_at"]:
        raise ValueError("Job lifetime must match the original input receipt.")
    (check_deadline or require_live)(job["expires_at"])
    order = ["video", "motion"]
    native_identity = inputs["native_manifest_sha256"]
    if native_identity is not None:
        if not isinstance(native_identity, str) or len(native_identity) != 64 or any(c not in "0123456789abcdef" for c in native_identity):
            raise ValueError("Native source manifest identity is invalid.")
        order.extend(["native", "comparison"])
    order.append("review")
    expected = set(order)
    stages = job.get("stages")
    if not isinstance(stages, dict) or not set(stages).issubset(expected):
        raise ValueError("Job contains an unknown stage.")
    if job.get("status") not in {"running", "failed", "complete"}:
        raise ValueError("Job status is invalid.")
    if completed and job["status"] != "complete":
        raise ValueError("Job is incomplete.")
    if (completed or job["status"] == "complete") and set(stages) != expected:
        raise ValueError("Job is missing a required stage.")
    for stage in stages.values():
        if not isinstance(stage, dict) or stage.get("status") not in {"running", "failed", "complete"}:
            raise ValueError("Stage receipt is invalid.")
        if (completed or job["status"] == "complete") and stage["status"] != "complete":
            raise ValueError("Stage is incomplete.")
        if stage["status"] == "complete" and (not isinstance(stage.get("artifacts"), dict) or not stage["artifacts"]):
            raise ValueError("Completed stage has no artifact receipt.")
    # A resumable receipt can describe only a completed prefix and at most
    # one unfinished tail. Never reuse descendants of rebuilt evidence.
    predecessor_complete = True
    for name in order:
        if name in stages and not predecessor_complete:
            raise ValueError("Job stage dependency is missing or incomplete.")
        predecessor_complete = name in stages and stages[name]["status"] == "complete"
    # A receipt can describe only the qualification this reference pipeline
    # emits; the optional native path is an authority fixture, not gameplay.
    # Missing legacy qualification remains structural evidence only.
    if "qualification" in job and job["qualification"] != reference_qualification(native_identity is not None):
        raise ValueError("Job qualification exceeds or contradicts reference-only scope.")
    return expected


def pipeline(source: Path, reference: Path, baseline: Path, out: Path, *, resume: bool = False,
             render_media: bool = True, native_repo: Path | None = None,
             native_manifest: Path | None = None, profiles: list[str] | None = None,
             support_hints_path: Path | None = None, comparison_clip_id: str | None = None,
             comparison_binding_path: Path | None = None) -> dict:
    check_deadline = deadline_guard(require_live)
    source, reference, baseline, out = (p.resolve() for p in [source, reference, baseline, out])
    # Reject overlapping inputs before reading any private artifacts. Resume may
    # remove a partial stage tree, so inputs cannot reside beneath the output.
    input_paths = [source, reference, baseline]
    input_paths.extend(p.resolve() for p in (native_repo, native_manifest, support_hints_path,
                                             comparison_binding_path) if p is not None)
    if any(p.is_relative_to(out) for p in input_paths) or out.is_relative_to(reference):
        raise ValueError("Output must not contain or overwrite its inputs.")
    if native_repo is not None and out.is_relative_to(native_repo.resolve()):
        raise ValueError("Private generated evidence must be outside the Git repository.")
    reference_observations = {}
    original = verify_reference(reference, source, check_deadline=check_deadline,
                                _observed=reference_observations)
    expires = original["private_raw_reference_delete_no_later_than_utc"]

    baseline_observations = {}

    def check_reference_evidence():
        # Retain the original reference-only scope and source observations across
        # fingerprinting, tool probes, stage execution and publication.
        check_deadline(expires)
        try:
            verify_inventory_identity(reference_observations)
        except ValueError as error:
            raise ValueError("Previously verified reference evidence changed.") from error
        try:
            verify_inventory_identity(baseline_observations)
        except ValueError as error:
            raise ValueError("Previously fingerprinted baseline evidence changed.") from error
        check_deadline(expires)

    check_reference_evidence()

    def live_read(reader, *args, **kwargs):
        # Fingerprinting can be expensive; do not start another input read
        # or create a job after the original private-data deadline.
        check_reference_evidence()
        value = reader(*args, **kwargs)
        check_reference_evidence()
        return value

    if (native_repo is None) != (native_manifest is None):
        raise ValueError("Native execution needs both the repository and exact source manifest.")
    comparison = None
    if native_repo is None:
        if comparison_clip_id is not None or comparison_binding_path is not None:
            raise ValueError("Comparison selection requires both native execution inputs.")
    else:
        from compare import validate_binding, validate_pair_actors
        from motion import load_clip
        selected_id = "E01" if comparison_clip_id is None else comparison_clip_id
        selected = [item for item in original["clips"] if item.get("id") == selected_id]
        if not isinstance(selected_id, str) or not selected_id or len(selected) != 1:
            raise ValueError("Comparison clip must identify exactly one reference clip; choose --comparison-clip explicitly when E01 is absent.")
        selected_clip = live_read(load_json, contained(reference, selected[0]["clip_path"]))
        if selected_clip.get("id") != selected_id:
            raise ValueError("Selected reference clip identity does not match its manifest.")
        _, actors, _ = load_clip(selected_clip)
        validate_pair_actors(actors)
        binding = live_read(load_json, comparison_binding_path) if comparison_binding_path is not None else None
        if comparison_binding_path is not None:
            validate_binding(binding, selected_id, actors)
        comparison = {"reference_clip_id": selected_id, "binding": binding}
    support_hints = live_read(load_json, support_hints_path) if support_hints_path else None
    if support_hints is not None:
        if support_hints.get("schema") != "frwf2.authored-support-hints.v1" or support_hints.get("source_sha256") != original["source"]["sha256"] or support_hints.get("expires_at") != expires:
            raise ValueError("Support assumptions must identify the same source and original expiry.")
        if not set(support_hints.get("clips", {})).issubset({x["id"] for x in original["clips"]}):
            raise ValueError("Support assumptions refer to unknown clips.")
    directory = Path(__file__).parent
    code = {p.name: live_read(digest, p) for p in sorted(directory.iterdir()) if p.suffix in {".py", ".mjs", ".html"}}
    source_sha256 = live_read(digest, source)
    if source_sha256 != original["source"]["sha256"]:
        raise ValueError("Previously verified reference evidence changed.")
    inventory_observations = {}
    reference_files = live_read(inventory, reference, _observed=inventory_observations)
    # Keep the original validated identities; extend coverage to all other
    # fingerprinted reference bytes without replacing the earlier observations.
    for observed_path, info in inventory_observations.items():
        reference_observations.setdefault(observed_path, info)
    check_reference_evidence()
    # Pin the roster baseline before hashing; later reads and stage outputs
    # must still refer to that observed file, not a replacement revision.
    baseline_info = live_read(baseline.lstat)
    if not stat.S_ISREG(baseline_info.st_mode):
        raise ValueError("Baseline evidence requires a regular file.")
    baseline_observations[baseline] = baseline_info
    inputs = {"source_sha256": source_sha256, "reference_files": reference_files,
              "baseline_sha256": live_read(digest, baseline), "code": code, "expires_at": expires,
              "render_media": render_media, "profiles": profiles,
              "support_hints": support_hints,
              "native_manifest_sha256": live_read(digest, native_manifest) if native_manifest else None,
              "comparison": comparison}
    identity = fingerprint(inputs)
    check_deadline(expires)
    path = out / "job.json"
    # Probe tools before creating a new private job, but classify the output
    # again under the writer lock. Another process may finish initialization
    # while these probes run.
    existing = out.exists() and any(out.iterdir())
    if not existing:
        baseline_revision = live_read(load_json, baseline)["revision"]
        versions = live_read(tool_versions)
        check_deadline(expires)
        out.mkdir(parents=True, exist_ok=True, mode=0o700)
    lock = out / ".running"
    fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        os.close(fd)
        check_reference_evidence()
        occupied = any(entry != lock for entry in out.iterdir())
        if occupied:
            if not resume or not path.is_file():
                raise FileExistsError("Use a new output directory, or --resume for a matching job.")
            job = live_read(load_json, path)
            expected_stages = validate_job_receipt(job, check_deadline=check_deadline)
            if job.get("input_fingerprint") != identity or job["inputs"] != inputs:
                raise ValueError("Resume inputs, code, settings, or lifetime changed; start a new job.")
            # A resumed execution must not combine stages from different recorded
            # toolchains. Byte-only reuse does not require a new tool probe.
            if any(job["stages"].get(name, {}).get("status") != "complete" for name in expected_stages):
                recorded_tools = job.get("tools")
                if not isinstance(recorded_tools, dict) or not recorded_tools:
                    raise ValueError("Resume toolchain receipt is missing; start a new job.")
                versions = live_read(tool_versions)
                if fingerprint(recorded_tools) != fingerprint(versions):
                    raise ValueError("Resume toolchain changed; start a new job.")
        else:
            if existing:
                raise ValueError("Job directory changed during initialization; retry explicitly.")
            job = {"schema": SCHEMA, "input_fingerprint": identity, "inputs": inputs,
                   "created_at": datetime.now(timezone.utc).isoformat(), "expires_at": expires,
                   "baseline_revision": baseline_revision, "tools": versions,
                   "status": "running", "stages": {}, "training_eligible": False,
                   "live_runtime_modified": False, "animation_replacement_qualified": False}
            write_json(path, job)
    except BaseException:
        lock.unlink(missing_ok=True)
        raise
    active_stage = None
    before_completion = None
    observed_stages = []

    def check_stage_evidence():
        # Bind job completion to all earlier stage observations without hashing
        # the private artifact bytes again. This is not an atomic snapshot.
        check_reference_evidence()
        for observed in observed_stages:
            check_deadline(expires)
            verify_inventory_identity(observed)
        check_reference_evidence()

    def stage(name: str, action):
        nonlocal active_stage
        active_stage = name
        check_stage_evidence()
        previous = job["stages"].get(name)
        target = out / name
        if previous and previous.get("status") == "complete":
            observed = verify_inventory(target, previous["artifacts"])
            check_deadline(expires)
            observed_stages.append(observed)
            check_stage_evidence()
            reused = {**previous, "last_access": "reused_after_checksum_verification"}
            job["stages"][name] = reused
            try:
                write_json(path, job)
                check_stage_evidence()
            except Exception:
                job["stages"][name] = previous
                raise
            return reused["result"]
        if target.exists():
            if not previous or target.is_symlink() or any(p.is_symlink() for p in target.rglob("*")):
                raise ValueError("Unowned or linked partial stage cannot be removed automatically.")
            shutil.rmtree(target)
        job["stages"][name] = {"status": "running", "started_at": datetime.now(timezone.utc).isoformat()}
        write_json(path, job)
        check_stage_evidence()
        start = time.monotonic()
        result = action(target)
        check_deadline(expires)
        elapsed = round(time.monotonic()-start, 3)
        observed = {}
        artifacts = inventory(target, _observed=observed)
        check_deadline(expires)
        if not artifacts:
            raise ValueError("Completed stage has no artifact receipt.")
        observed_stages.append(observed)
        check_stage_evidence()
        running = job["stages"][name]
        job["stages"][name] = {**running, "status": "complete", "elapsed_s": elapsed,
                               "artifacts": artifacts, "result": result}
        try:
            write_json(path, job)
            check_stage_evidence()
        except Exception:
            job["stages"][name] = running
            raise
        print(json.dumps({"stage": name, "status": "complete", "elapsed_s": job["stages"][name]["elapsed_s"]}), flush=True)
        return result

    try:
        job["status"] = "running"
        write_json(path, job)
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
            stage("comparison", lambda p: run_compare(out/"motion/clips"/f"{comparison['reference_clip_id']}.json",
                                                       out/"native", p, comparison["binding"]))
        stage("review", lambda p: run_review(reference, out/"motion", out/"video", p, render_media=render_media))
        check_stage_evidence()
        before_completion = job.copy()
        job["status"] = "complete"
        finished = datetime.now(timezone.utc).isoformat()
        job.setdefault("completed_at", finished)
        if resume:
            job["last_resumed_at"] = finished
        if "failure" in job:
            job["last_recovered_failure"] = job.pop("failure")
        job["qualification"] = reference_qualification(native_repo is not None)
        write_json(path, job)
        check_stage_evidence()
        return job
    except Exception as exc:
        if before_completion is not None:
            # Retain earlier completion history, not a newly expired publication.
            job = before_completion
        job["status"] = "failed"
        job["failure"] = {"stage": active_stage, "type": type(exc).__name__, "message": str(exc)}
        failed_stage = job["stages"].get(active_stage)
        if failed_stage and failed_stage.get("status") == "running":
            failed_stage["status"] = "failed"
        write_json(path, job)
        raise
    finally:
        lock.unlink(missing_ok=True)


def verify_job(out: Path) -> dict:
    check_deadline = deadline_guard(require_live)
    path = out / "job.json"
    lock = out / ".running"

    def identity(target, expected_type):
        try:
            info = target.lstat()
        except OSError as error:
            raise ValueError("Job evidence changed during verification.") from error
        if not expected_type(info.st_mode):
            raise ValueError("Job evidence requires a real directory and regular receipt.")
        return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)

    root_identity = identity(out, stat.S_ISDIR)
    receipt_identity = identity(path, stat.S_ISREG)

    def check_identity():
        # A transient writer can leave no marker but still change the directory.
        if os.path.lexists(lock):
            raise ValueError("A running job cannot be verified as a finished artifact.")
        if (identity(out, stat.S_ISDIR) != root_identity or
                identity(path, stat.S_ISREG) != receipt_identity):
            raise ValueError("Job evidence changed during verification.")

    check_identity()
    job = load_json(path)
    validate_job_receipt(job, completed=True, check_deadline=check_deadline)
    check_identity()
    observations = []
    for name, stage in job["stages"].items():
        check_deadline(job["expires_at"])
        observations.append(verify_inventory(out/name, stage["artifacts"]))
        check_identity()
    for observed in observations:
        check_deadline(job["expires_at"])
        verify_inventory_identity(observed)
    check_identity()
    check_deadline(job["expires_at"])
    return {"status": "verified", "stages": len(job["stages"]), "input_fingerprint": job["input_fingerprint"],
            "expires_at": job["expires_at"], "verification_scope": "recorded_job_structure_and_stage_artifact_bytes",
            "input_sources_rechecked": False, "runtime_execution_replayed": False}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?"); parser.add_argument("reference", type=Path, nargs="?")
    parser.add_argument("baseline", type=Path, nargs="?"); parser.add_argument("out", type=Path, nargs="?")
    parser.add_argument("--resume", action="store_true"); parser.add_argument("--no-media", action="store_true")
    parser.add_argument("--native-repo", type=Path); parser.add_argument("--native-manifest", type=Path)
    parser.add_argument("--profiles", nargs="+"); parser.add_argument("--verify", type=Path)
    parser.add_argument("--support-hints", type=Path)
    parser.add_argument("--comparison-clip", help="Reference clip ID for native comparison; defaults to E01 when native inputs are provided.")
    parser.add_argument("--comparison-binding", type=Path, help="Explicit authored phase/seat binding JSON; endpoint coverage is checked against actual output inventories.")
    args = parser.parse_args()
    if args.verify:
        print(json.dumps(verify_job(args.verify), indent=2)); return
    if any(p is None for p in [args.source,args.reference,args.baseline,args.out]):
        parser.error("Required: SOURCE REFERENCE_BASELINE_DIRECTORY ROSTER_BASELINE_JSON NEW_OUTPUT_DIRECTORY")
    job = pipeline(args.source,args.reference,args.baseline,args.out,resume=args.resume,render_media=not args.no_media,
                   native_repo=args.native_repo,native_manifest=args.native_manifest,profiles=args.profiles,
                   support_hints_path=args.support_hints,comparison_clip_id=args.comparison_clip,
                   comparison_binding_path=args.comparison_binding)
    print(json.dumps({key:value for key,value in job.items() if key not in {"inputs","stages"}},indent=2))


if __name__ == "__main__":
    main()
