# tools/refinement-video/native_run.py — Consume a verified completed motion job without reprocessing its source video.
"""Separate native fitting, retargeting, all-vertex audit and review job.

Every resume rechecks the upstream stage inventories, actual pinned game/Three
files, code, runtime versions and settings. Existing jobs and failed attempts
are retained; only complete verified stages can be reused.
"""
from __future__ import annotations

import argparse
import copy
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import subprocess
import sys
import time

from integrity import contained, digest, inventory, load_json, require_live, verify_inventory, write_json
from run import fingerprint, verify_job as verify_upstream_job

SCHEMA = "frwf2.native-motion.job.v1"
TOOL_FILES = ("native_run.py", "integrity.py", "run.py", "retarget.py", "support_native_floor.py",
              "native-fit.mjs", "native-skin-audit.mjs", "native-review-build.mjs", "native-review.mjs", "native-review.html")
SAFE_ID = re.compile(r"^[A-Za-z][A-Za-z0-9_-]{0,63}$")
FULL_SHA = re.compile(r"^[a-f0-9]{40}$")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _versions() -> dict:
    import numpy
    import scipy
    return {"python": platform.python_version(), "numpy": numpy.__version__, "scipy": scipy.__version__,
            "node": subprocess.run(["node", "--version"], capture_output=True, text=True, check=True).stdout.strip()}


def _pinned_files(root: Path, entries: list) -> dict:
    if not isinstance(entries, list) or not 1 <= len(entries) <= 10_000:
        raise ValueError("Pinned native/dependency files require a bounded nonempty list")
    records = {}; total = 0
    for entry in entries:
        relative, expected = entry.get("path"), entry.get("gitBlob")
        if not isinstance(relative, str) or "\\" in relative or any(part in ("", ".", "..") for part in relative.split("/")) or relative in records or not FULL_SHA.fullmatch(expected or ""):
            raise ValueError("Pinned path or Git blob identity is invalid")
        path = contained(root, relative)
        if not path.is_file() or path.stat().st_size > 64 * 1024**2:
            raise ValueError("Pinned source file is missing or oversized")
        raw = path.read_bytes()
        blob = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
        if blob != expected:
            raise ValueError(f"Pinned native/dependency file changed: {relative}")
        records[relative] = {"bytes": len(raw), "git_blob": blob, "sha256": hashlib.sha256(raw).hexdigest()}
        total += len(raw)
    return {"file_count": len(records), "bytes": total, "actual_file_inventory_fingerprint": fingerprint(records)}


def _native_inputs(repo: Path, source_manifest: Path, three_manifest: Path) -> dict:
    source, three = load_json(source_manifest), load_json(three_manifest)
    if source.get("schema") != "frwf2.exact-source-native-rig-fixture.v1" or source.get("complete") is not True or not FULL_SHA.fullmatch(source.get("revision", "")) or not FULL_SHA.fullmatch(source.get("tree", "")) or not {"src/actors.js", "src/league.js"}.issubset(source.get("roots", [])):
        raise ValueError("An exact complete native fitting source manifest is required")
    if three.get("schema") != "frwf2.external-dependency-source.v1" or three.get("repository") != "mrdoob/three.js" or three.get("version") != "0.188.0" or not FULL_SHA.fullmatch(three.get("revision", "")):
        raise ValueError("The exact supported Three 0.188.0 source manifest is required")
    modules = _pinned_files(repo, source.get("modules"))
    assets = _pinned_files(repo, source.get("assets"))
    dependency = _pinned_files(repo / "node_modules/three", three.get("modules"))
    listed = {item["path"] for item in three["modules"]}
    if "examples/jsm/exporters/GLTFExporter.js" not in listed:
        raise ValueError("Native review requires the pinned GLTFExporter in the same Three manifest")
    project, package = load_json(repo / "package.json"), load_json(repo / "node_modules/three/package.json")
    if project.get("dependencies", {}).get("three") != "0.188.0" or package.get("version") != "0.188.0":
        raise ValueError("Repository and installed Three versions disagree")
    return {"source_manifest_sha256": digest(source_manifest), "three_manifest_sha256": digest(three_manifest),
            "revision": source["revision"], "tree": source["tree"], "modules": modules, "assets": assets,
            "three": {"version": three["version"], "revision": three["revision"], **dependency}}


def collect_inputs(existing_job: Path, repo: Path, source_manifest: Path, three_manifest: Path,
                   *, clip: str, authored_floor_support: bool, near_sides: list[str] | None = None,
                   tool_directory: Path | None = None) -> tuple[dict, dict]:
    if not SAFE_ID.fullmatch(clip or ""):
        raise ValueError("Clip ID is invalid")
    tool_directory = (tool_directory or Path(__file__).parent).resolve()
    existing_job, repo, source_manifest, three_manifest = (p.resolve() for p in (existing_job, repo, source_manifest, three_manifest))
    verified = verify_upstream_job(existing_job)
    upstream = load_json(existing_job / "job.json")
    expiry = upstream["expires_at"]; require_live(expiry)
    manifest = load_json(existing_job / "motion/manifest.json")
    matches = [item for item in manifest.get("clips", []) if item.get("id") == clip]
    if len(matches) != 1 or manifest.get("expires_at") != expiry:
        raise ValueError("Requested clip is absent or has a different original expiry")
    candidate_path = contained(existing_job / "motion", matches[0]["clip_path"])
    relative = candidate_path.relative_to(existing_job / "motion").as_posix()
    if relative not in upstream["stages"]["motion"]["artifacts"]:
        raise ValueError("Requested clip is not in the verified upstream motion inventory")
    candidate = load_json(candidate_path)
    if candidate.get("schema") != "frwf2.motion-candidate.clip.v2" or candidate.get("id") != clip or candidate.get("expires_at") != expiry or candidate.get("training_eligible") is not False:
        raise ValueError("Upstream candidate identity, provenance boundary or expiry differs")
    profiles = list(dict.fromkeys(a["profile_id"] for a in candidate["frames"][0]["actors"]))
    if not 1 <= len(profiles) <= 8 or any(not re.fullmatch(r"[a-z][a-z0-9_]*", profile) for profile in profiles):
        raise ValueError("Candidate profiles are invalid")
    near_sides = near_sides or ["left"] * len(profiles)
    if len(near_sides) != len(profiles) or any(side not in ("left", "right") for side in near_sides):
        raise ValueError("Near-side assumptions must explicitly match the unique profile order")
    code = {}
    for name in TOOL_FILES:
        path = tool_directory / name
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"Required pinned pipeline code/template is missing: {name}")
        code[name] = digest(path)
    inputs = {"expires_at": expiry,
        "upstream": {"job_receipt_sha256": digest(existing_job / "job.json"), "input_fingerprint": verified["input_fingerprint"],
                     "stage_inventories": {name: {"fingerprint": fingerprint(stage["artifacts"]), "file_count": len(stage["artifacts"])}
                                           for name, stage in upstream["stages"].items()},
                     "verification_scope": "completed v2 receipt and every recorded stage artifact; source video is not decoded or reread"},
        "candidate": {"relative_path": relative, "sha256": digest(candidate_path), "clip_id": clip,
                      "frame_count": candidate["frame_count"], "profiles": profiles},
        "native_sources": _native_inputs(repo, source_manifest, three_manifest), "code": code, "versions": _versions(),
        "settings": {"clip": clip, "authored_floor_support": bool(authored_floor_support), "near_sides": near_sides,
                     "near_side_basis": "explicit authored anatomical assignment; not verified from source footage",
                     "support_margin_m": .001, "support_maximum_lift_m": .35, "support_maximum_overshoot_m": .02},
        "locations": {"existing_job": str(existing_job), "repo": str(repo), "source_manifest": str(source_manifest),
                      "three_manifest": str(three_manifest), "tool_directory": str(tool_directory)}}
    return inputs, {"candidate_path": candidate_path, "profiles": profiles, "directory": tool_directory,
                    "repo": repo, "source_manifest": source_manifest, "three_manifest": three_manifest,
                    "near_sides": near_sides, "clip": clip, "authored_floor_support": bool(authored_floor_support)}


def _stage_order(supported: bool) -> list[str]:
    return ["native-fit", "retarget", "raw-audit"] + (["authored-support", "supported-audit"] if supported else []) + ["native-review"]


def _record_path(out: Path, name: str, record: dict) -> Path:
    attempt = record.get("attempt")
    expected = name if attempt == 1 else f"{name}-attempt-{attempt:04d}" if type(attempt) is int and attempt > 1 else None
    if expected is None or record.get("path") != expected:
        raise ValueError("Stage attempt path is invalid")
    return contained(out, expected)


def _qualification(final_audit: dict, supported: bool) -> dict:
    return {"fitted_native_actor": "executed", "native_local_tracks": "complete_with_declared_fills",
            "all_frame_all_vertex_cpu_audit": "passed",
            "native_cpu_floor_clearance": "passed" if final_audit["native_cpu_floor_clearance_pass"] else "failed",
            "authored_floor_support": "applied" if supported else "not-requested",
            "source_fidelity": "not-established", "native_contact": "not-validated", "native_gpu": "not-run",
            "live_animation_replacement": "not-qualified"}


def validate_native_job(job: dict, out: Path, *, completed: bool = False, verify_artifacts: bool = True) -> list[str]:
    if not isinstance(job, dict) or job.get("schema") != SCHEMA or not isinstance(job.get("inputs"), dict):
        raise ValueError("Unknown native job receipt")
    inputs = job["inputs"]
    required = {"expires_at", "upstream", "candidate", "native_sources", "code", "versions", "settings", "locations"}
    if set(inputs) != required or job.get("input_fingerprint") != fingerprint(inputs) or job.get("expires_at") != inputs["expires_at"]:
        raise ValueError("Native job inputs or original lifetime do not match its fingerprint")
    if any(job.get(key) is not False for key in ("upstream_job_modified", "source_video_reprocessed", "live_runtime_modified", "replacement_eligible", "training_eligible")):
        raise ValueError("Native job cannot promote its offline evidence boundaries")
    if not SAFE_ID.fullmatch(inputs["settings"].get("clip", "")):
        raise ValueError("Recorded native clip ID is invalid")
    require_live(job["expires_at"])
    if job.get("status") not in {"running", "failed", "complete"} or completed and job["status"] != "complete":
        raise ValueError("Native job is incomplete or has an invalid state")
    order = _stage_order(inputs["settings"]["authored_floor_support"])
    stages = job.get("stages")
    if not isinstance(stages, dict) or list(stages) != order[:len(stages)]:
        raise ValueError("Native stages must form the exact ordered pipeline prefix")
    if (completed or job["status"] == "complete") and list(stages) != order:
        raise ValueError("Completed native job is missing stages")
    owned = {"job.json", ".running"}
    for name, record in stages.items():
        for item in [*record.get("history", []), record]:
            target = _record_path(out, name, item); owned.add(target.name)
            if item.get("status") not in {"running", "failed", "complete"}:
                raise ValueError("Invalid native stage state")
            artifacts = item.get("artifacts")
            if item.get("status") == "complete" and (not isinstance(artifacts, dict) or not artifacts):
                raise ValueError("Completed native stage lacks an artifact inventory")
            if verify_artifacts and artifacts is not None and (artifacts or target.exists()):
                verify_inventory(target, artifacts)
            elif verify_artifacts and target.exists():
                inventory(target)
        if (completed or job["status"] == "complete") and record["status"] != "complete":
            raise ValueError("Completed native job contains an unfinished stage")
    if out.exists() and any(path.name not in owned for path in out.iterdir()):
        raise ValueError("Native job contains unrecorded root artifacts; keep additional outputs in a separate directory")
    if completed or job["status"] == "complete":
        supported = inputs["settings"]["authored_floor_support"]; clip = inputs["settings"]["clip"]
        for name in ("raw-audit", "supported-audit") if supported else ("raw-audit",):
            record = stages[name]; summary = load_json(_record_path(out, name, record) / "native-skin-audit.json")
            source_stage = "authored-support" if name == "supported-audit" else "retarget"
            filename = f"{clip}-native-supported.json" if name == "supported-audit" else f"{clip}-native-raw.json"
            candidate_path = _record_path(out, source_stage, stages[source_stage]) / filename
            if summary.get("candidate_sha256") != digest(candidate_path) or summary.get("expires_at") != job["expires_at"] or any(summary.get(key) is not True for key in ("native_fk_agreement_pass", "fitted_segment_invariance_pass")):
                raise ValueError("Completed native audit does not verify its exact upstream candidate")
            if any(summary.get(key) != value for key, value in record["result"].items()):
                raise ValueError("Native stage result disagrees with its audited artifact")
            if name == "supported-audit" and summary.get("native_cpu_floor_clearance_pass") is not True:
                raise ValueError("Completed authored support lacks passing independent floor evidence")
        final_stage = "authored-support" if supported else "retarget"
        final_audit = "supported-audit" if supported else "raw-audit"
        filename = f"{clip}-native-supported.json" if supported else f"{clip}-native-raw.json"
        deliverables = {"candidate": f"{stages[final_stage]['path']}/{filename}",
                        "audit": f"{stages[final_audit]['path']}/native-skin-audit.json",
                        "review_directory": stages["native-review"]["path"]}
        if job.get("deliverables") != deliverables or job.get("qualification") != _qualification(summary, supported):
            raise ValueError("Native deliverable pointers or qualification labels do not match audited evidence")
    return order


def _command(directory: Path, script: str, arguments: list[str]) -> dict:
    environment = {key: value for key, value in os.environ.items() if key not in {"NODE_OPTIONS", "NODE_PATH"}}
    executable = sys.executable if script.endswith(".py") else "node"
    process = subprocess.run([executable, str(directory / script), *arguments], capture_output=True, text=True,
                             check=False, timeout=600, env=environment)
    if process.returncode:
        raise RuntimeError(f"{script} failed: {process.stderr[-3000:]}")
    try:
        return json.loads(process.stdout)
    except json.JSONDecodeError as error:
        raise RuntimeError(f"{script} did not return a JSON receipt") from error


def _execute_stage(name: str, context: dict, target: Path) -> dict:
    directory = context["directory"]; paths = context["stage_paths"]; clip = context["clip"]
    native = ["--repo", str(context["repo"]), "--source-manifest", str(context["source_manifest"]),
              "--three-manifest", str(context["three_manifest"])]
    raw_candidate = paths.get("retarget", target) / f"{clip}-native-raw.json"
    final_candidate = paths.get("authored-support", target) / f"{clip}-native-supported.json" if context["authored_floor_support"] else raw_candidate
    if name == "native-fit":
        return _command(directory, "native-fit.mjs", [*native, "--out", str(target), "--ids", ",".join(context["profiles"]),
                     "--near-sides", ",".join(context["near_sides"])])
    if name == "retarget":
        target.mkdir()
        rigs = {profile: paths["native-fit"] / f"{profile}-fitted-rig.json" for profile in context["profiles"]}
        arguments = [str(context["candidate_path"]), str(target / f"{clip}-native-raw.json")]
        for profile, path in rigs.items():
            arguments.extend(["--rig", f"{profile}={path}"])
        return _command(directory, "retarget.py", arguments)
    if name in {"raw-audit", "supported-audit"}:
        candidate = raw_candidate if name == "raw-audit" else final_candidate
        result = _command(directory, "native-skin-audit.mjs", [*native, "--candidate", str(candidate), "--out", str(target)])
        if result.get("candidate_sha256") != digest(candidate) or result.get("expires_at") != context["expires_at"] or result.get("native_fk_agreement_pass") is not True or result.get("fitted_segment_invariance_pass") is not True:
            raise ValueError("Native skin audit did not preserve exact candidate identity and geometry")
        if name == "supported-audit" and result.get("native_cpu_floor_clearance_pass") is not True:
            raise ValueError("Authored support failed the independent full native skin floor audit")
        return {key: result[key] for key in ("candidate_sha256", "evaluated_frames", "actor_frame_samples", "evaluated_vertices",
                                             "native_fk_agreement_pass", "fitted_segment_invariance_pass", "native_cpu_floor_clearance_pass", "actors", "expires_at")}
    if name == "authored-support":
        target.mkdir()
        return _command(directory, "support_native_floor.py", [str(raw_candidate), str(paths["raw-audit"]), str(target / f"{clip}-native-supported.json")])
    if name == "native-review":
        audit = paths["supported-audit"] if context["authored_floor_support"] else paths["raw-audit"]
        return _command(directory, "native-review-build.mjs", ["--retarget", str(final_candidate), "--fit", str(paths["native-fit"]),
                    "--audit", str(audit), "--out", str(target), "--three", str(context["repo"] / "node_modules/three"),
                    "--dependency-manifest", str(context["three_manifest"])])
    raise ValueError("Unknown native stage")


def _recollect(inputs: dict) -> tuple[dict, dict]:
    location, settings = inputs["locations"], inputs["settings"]
    return collect_inputs(*(Path(location[key]) for key in ("existing_job", "repo", "source_manifest", "three_manifest")),
                          clip=settings["clip"], authored_floor_support=settings["authored_floor_support"],
                          near_sides=settings["near_sides"], tool_directory=Path(location["tool_directory"]))


def native_pipeline(existing_job: Path, out: Path, *, clip: str, repo: Path, source_manifest: Path,
                    three_manifest: Path, authored_floor_support: bool = False, resume: bool = False,
                    near_sides: list[str] | None = None, tool_directory: Path | None = None) -> dict:
    if out.is_symlink():
        raise ValueError("Native output cannot be a symbolic link")
    out = out.resolve()
    for source in (existing_job, repo, source_manifest, three_manifest):
        source = source.resolve()
        if out == source or out.is_relative_to(source) or source.is_relative_to(out):
            raise ValueError("Native output must be separate from every original job/source input")
    inputs, context = collect_inputs(existing_job, repo, source_manifest, three_manifest, clip=clip,
        authored_floor_support=authored_floor_support, near_sides=near_sides, tool_directory=tool_directory)
    identity = fingerprint(inputs); path = out / "job.json"
    if out.exists() and any(out.iterdir()):
        if not resume or not path.is_file():
            raise FileExistsError("Use a new output directory or --resume with exactly matching native inputs")
        job = load_json(path)
        validate_native_job(job, out)
        if job["inputs"] != inputs or job["input_fingerprint"] != identity:
            raise ValueError("Native resume inputs/code/settings changed; the existing job is preserved")
    else:
        out.mkdir(parents=True, exist_ok=True, mode=0o700)
        job = {"schema": SCHEMA, "input_fingerprint": identity, "inputs": inputs,
               "created_at": _now(), "expires_at": inputs["expires_at"], "status": "running", "stages": {},
               "upstream_job_modified": False, "source_video_reprocessed": False,
               "live_runtime_modified": False, "replacement_eligible": False, "training_eligible": False}
    lock = out / ".running"
    descriptor = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.write(descriptor, str(os.getpid()).encode()); os.close(descriptor)
    context.update({"expires_at": inputs["expires_at"], "stage_paths": {}})
    active = None
    try:
        job["status"] = "running"; write_json(path, job)
        for name in _stage_order(authored_floor_support):
            active = name; require_live(job["expires_at"])
            previous = job["stages"].get(name)
            if previous and previous["status"] == "complete":
                target = _record_path(out, name, previous)
                verify_inventory(target, previous["artifacts"])
                context["stage_paths"][name] = target
                previous["last_access"] = "reused_after_exact_input_and_artifact_verification"
                write_json(path, job)
                print(json.dumps({"stage": name, "status": "reused"}), flush=True)
                continue
            history = []
            attempt = 1
            if previous:
                history = copy.deepcopy(previous.get("history", []))
                archived = {key: copy.deepcopy(value) for key, value in previous.items() if key != "history"}
                old_target = _record_path(out, name, previous)
                archived["artifacts"] = inventory(old_target) if old_target.exists() else {}
                archived["status"] = "failed"
                history.append(archived); attempt = previous["attempt"] + 1
            relative = name if attempt == 1 else f"{name}-attempt-{attempt:04d}"
            target = contained(out, relative)
            if target.exists():
                raise FileExistsError("Native stage attempt path already exists; prior output is preserved")
            record = {"status": "running", "path": relative, "attempt": attempt, "history": history, "started_at": _now()}
            job["stages"][name] = record; write_json(path, job)
            started = time.monotonic()
            result = _execute_stage(name, context, target)
            require_live(job["expires_at"])
            current, _ = _recollect(inputs)
            if current != inputs:
                raise ValueError("Native inputs changed while a stage was running")
            artifacts = inventory(target)
            if not artifacts:
                raise ValueError("Native stage produced no verifiable artifacts")
            record.update({"status": "complete", "elapsed_s": round(time.monotonic()-started, 3), "artifacts": artifacts, "result": result})
            context["stage_paths"][name] = target
            write_json(path, job)
            print(json.dumps({"stage": name, "status": "complete", "elapsed_s": record["elapsed_s"]}), flush=True)
        current, _ = _recollect(inputs)
        if current != inputs:
            raise ValueError("Native inputs changed before job completion")
        final_audit_name = "supported-audit" if authored_floor_support else "raw-audit"
        final_audit = job["stages"][final_audit_name]["result"]
        final_stage = "authored-support" if authored_floor_support else "retarget"
        filename = f"{clip}-native-supported.json" if authored_floor_support else f"{clip}-native-raw.json"
        job["deliverables"] = {"candidate": f"{job['stages'][final_stage]['path']}/{filename}",
                               "audit": f"{job['stages'][final_audit_name]['path']}/native-skin-audit.json",
                               "review_directory": job["stages"]["native-review"]["path"]}
        job["qualification"] = _qualification(final_audit, authored_floor_support)
        job["status"] = "complete"; job.setdefault("completed_at", _now())
        if resume: job["last_resumed_at"] = _now()
        if "failure" in job: job["last_recovered_failure"] = job.pop("failure")
        write_json(path, job)
        return job
    except Exception as error:
        job["status"] = "failed"; job["failure"] = {"stage": active, "type": type(error).__name__, "message": str(error)}
        if active in job["stages"] and job["stages"][active]["status"] == "running":
            record = job["stages"][active]; record["status"] = "failed"
            target = _record_path(out, active, record)
            if target.is_dir():
                try: record["artifacts"] = inventory(target)
                except ValueError: record["artifact_inventory_failed"] = True
        write_json(path, job)
        raise
    finally:
        lock.unlink(missing_ok=True)


def verify_native_job(out: Path) -> dict:
    out = out.resolve()
    if (out / ".running").exists():
        raise ValueError("A running native job cannot be verified as completed")
    job = load_json(out / "job.json")
    validate_native_job(job, out, completed=True)
    current, _ = _recollect(job["inputs"])
    if current != job["inputs"]:
        raise ValueError("Native upstream/source/dependency/code inputs changed after completion")
    require_live(job["expires_at"])
    return {"status": "verified", "schema": SCHEMA, "stages": len(job["stages"]),
            "input_fingerprint": job["input_fingerprint"], "expires_at": job["expires_at"],
            "upstream_job_and_all_stage_bytes_rechecked": True, "native_and_three_source_bytes_rechecked": True,
            "code_and_runtime_versions_rechecked": True, "source_video_reprocessed": False,
            "native_execution_replayed": False, "qualification": job["qualification"]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("existing_job", type=Path, nargs="?"); parser.add_argument("out", type=Path, nargs="?")
    parser.add_argument("--clip", default="E01"); parser.add_argument("--repo", type=Path)
    parser.add_argument("--source-manifest", type=Path); parser.add_argument("--three-manifest", type=Path)
    parser.add_argument("--authored-floor-support", action="store_true"); parser.add_argument("--near-sides", nargs="+")
    parser.add_argument("--resume", action="store_true"); parser.add_argument("--verify", type=Path)
    args = parser.parse_args()
    if args.verify:
        print(json.dumps(verify_native_job(args.verify), indent=2)); return
    if any(value is None for value in (args.existing_job, args.out, args.repo, args.source_manifest, args.three_manifest)):
        parser.error("Required: EXISTING_V2_JOB NEW_OUT --repo --source-manifest --three-manifest")
    job = native_pipeline(args.existing_job, args.out, clip=args.clip, repo=args.repo, source_manifest=args.source_manifest,
        three_manifest=args.three_manifest, authored_floor_support=args.authored_floor_support, resume=args.resume, near_sides=args.near_sides)
    print(json.dumps({key: value for key, value in job.items() if key not in {"inputs", "stages"}}, indent=2))


if __name__ == "__main__":
    main()
