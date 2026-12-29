# tests/refinement-video-pipeline/test_run.py — Verify the whole job receipt and recover only failed work.
import copy
from contextlib import contextmanager, redirect_stdout
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2] / "tools/refinement-video"
if not ROOT.is_dir():
    ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import integrity
import run as pipeline
from motion import JOINTS


class JobTests(unittest.TestCase):
    def write_job(self, root, *, native=False):
        inputs = {"source_sha256": "1"*64, "reference_files": {}, "baseline_sha256": "2"*64,
                  "code": {}, "expires_at": "2050-01-01T00:00:00Z", "render_media": True,
                  "profiles": None, "support_hints": None,
                  "native_manifest_sha256": "3"*64 if native else None}
        job = {"schema": pipeline.SCHEMA, "status": "complete", "inputs": inputs,
               "input_fingerprint": pipeline.fingerprint(inputs), "expires_at": inputs["expires_at"], "stages": {}}
        for name in ["video", "motion", *(["native", "comparison"] if native else []), "review"]:
            target = root/name; target.mkdir()
            (target/"result.json").write_text(json.dumps({"stage": name}))
            job["stages"][name] = {"status": "complete", "artifacts": integrity.inventory(target), "result": {}}
        integrity.write_json(root/"job.json", job)
        return job

    def test_complete_video_and_native_job_receipts_verify(self):
        for native, count in [(False, 3), (True, 5)]:
            with self.subTest(native=native), tempfile.TemporaryDirectory() as temp:
                root = Path(temp); self.write_job(root, native=native)
                result = pipeline.verify_job(root)
                self.assertEqual(result["stages"], count)
                self.assertEqual(result["verification_scope"], "recorded_job_structure_and_stage_artifact_bytes")
                self.assertFalse(result["input_sources_rechecked"])
                self.assertFalse(result["runtime_execution_replayed"])

    def test_missing_extra_empty_and_incomplete_stages_fail(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); original = self.write_job(root, native=True)
            variants = []
            empty = copy.deepcopy(original); empty["stages"] = {}; variants.append(empty)
            missing = copy.deepcopy(original); del missing["stages"]["native"]; variants.append(missing)
            extra = copy.deepcopy(original); extra["stages"]["../outside"] = extra["stages"]["video"]; variants.append(extra)
            no_bytes = copy.deepcopy(original); no_bytes["stages"]["video"]["artifacts"] = {}; variants.append(no_bytes)
            unfinished = copy.deepcopy(original); unfinished["stages"]["motion"]["status"] = "running"; variants.append(unfinished)
            for index, job in enumerate(variants):
                with self.subTest(index=index):
                    integrity.write_json(root/"job.json", job)
                    with self.assertRaises(ValueError):
                        pipeline.verify_job(root)

    def test_input_mutation_expiry_extension_and_running_lock_fail(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); original = self.write_job(root)
            mutated = copy.deepcopy(original); mutated["inputs"]["source_sha256"] = "9"*64
            integrity.write_json(root/"job.json", mutated)
            with self.assertRaisesRegex(ValueError, "fingerprint"):
                pipeline.verify_job(root)
            extended = copy.deepcopy(original); extended["expires_at"] = "2051-01-01T00:00:00Z"
            integrity.write_json(root/"job.json", extended)
            with self.assertRaisesRegex(ValueError, "lifetime"):
                pipeline.verify_job(root)
            integrity.write_json(root/"job.json", original)
            (root/".running").write_text("")
            with self.assertRaisesRegex(ValueError, "running"):
                pipeline.verify_job(root)

    def test_failed_stage_is_rebuilt_without_repeating_successful_stages(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); source = root/"source.mp4"; source.write_bytes(b"authored stage fixture")
            reference = root/"reference"; reference.mkdir()
            integrity.write_json(reference/"clip.json", {"training_eligible": False})
            integrity.write_json(reference/"manifest.json", {"schema": "frwf2.motion-reference.bundle.v1",
                "source": {"sha256": integrity.digest(source)}, "private_raw_reference_delete_no_later_than_utc": "2050-01-01T00:00:00Z",
                "clips": [{"id": "fixture", "clip_path": "clip.json"}]})
            baseline = root/"baseline.json"; integrity.write_json(baseline, {"revision": "a"*40})
            out = root/"job"; counts = {"video": 0, "motion": 0, "review": 0}

            def action(name, target):
                counts[name] += 1
                target.mkdir()
                (target/"record.json").write_text(json.dumps({"stage": name, "fixture": True}))
                if name == "review" and counts[name] == 1:
                    (target/"partial.tmp").write_text("unfinished")
                    raise RuntimeError("authored review failure")
                return {"fixture": True}

            with patch.object(pipeline, "tool_versions", return_value={"fixture": True}), \
                    patch("video.run_video", side_effect=lambda s,r,p: action("video",p)), \
                    patch("motion.run_motion", side_effect=lambda r,b,p,*a: action("motion",p)), \
                    patch("render.run_review", side_effect=lambda r,m,v,p,**k: action("review",p)):
                with self.assertRaisesRegex(RuntimeError, "authored review failure"):
                    pipeline.pipeline(source, reference, baseline, out)
                self.assertFalse((out/".running").exists())
                failed = integrity.load_json(out/"job.json")
                self.assertEqual(failed["failure"]["stage"], "review")
                self.assertEqual(failed["stages"]["review"]["status"], "failed")
                with self.assertRaises(ValueError):
                    pipeline.verify_job(out)
                job = pipeline.pipeline(source, reference, baseline, out, resume=True)
                self.assertEqual(counts, {"video": 1, "motion": 1, "review": 2})
                self.assertFalse((out/"review/partial.tmp").exists())
                self.assertNotIn("failure", job)
                self.assertEqual(job["last_recovered_failure"]["message"], "authored review failure")
                self.assertEqual(job["last_recovered_failure"]["stage"], "review")
                finished = job["completed_at"]
                resumed = pipeline.pipeline(source, reference, baseline, out, resume=True)
                self.assertEqual(counts, {"video": 1, "motion": 1, "review": 2})
                self.assertEqual(resumed["completed_at"], finished)
                self.assertIn("last_resumed_at", resumed)
                self.assertEqual(pipeline.verify_job(out)["stages"], 3)


class ComparisonSelectionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root/"source.mp4"; self.source.write_bytes(b"authored orchestration fixture")
        self.reference = self.root/"reference"; self.reference.mkdir()
        self.baseline = self.root/"baseline.json"; integrity.write_json(self.baseline, {"revision": "a"*40})
        self.native_repo = self.root/"native-source"; self.native_repo.mkdir()
        self.native_manifest = self.root/"source-closure.json"; integrity.write_json(self.native_manifest, {"fixture": True})
        self.out = self.root/"job"
        self.binding_path = self.root/"binding.json"
        self.binding = {"schema": "frwf2.motion-authority-binding.v1", "id": "authored-alt-binding",
            "reference_clip_id": "ALT", "reference_frame_anchors": [0, 2, 4, 6],
            "authority_tick_anchors": [0, 2, 4, 6], "actor_map": {"A": 1, "B": 0},
            "phase_labels": ["entry", "action", "recovery_reset"],
            "origin_alignment": "translate_each_initial_pair_midpoint_to_zero",
            "purpose": "illustrative_structural_comparison", "source_action_equivalence": False}
        integrity.write_json(self.binding_path, self.binding)
        self.write_reference()

    def write_reference(self, clip_id="ALT", actors=("A", "B")):
        source_clip = {"schema": "frwf2.motion-reference.clip.v1", "id": clip_id, "fps": 30,
            "joint_order": JOINTS, "training_eligible": False,
            "frames": [{"frame": i, "time_s": i/30, "actors": [
                {"actor": actor, "xyz": [[slot+i*.1, 1+j*.01, 0] for j in range(15)]}
                for slot, actor in enumerate(actors)]} for i in range(3)]}
        integrity.write_json(self.reference/"clip.json", source_clip)
        integrity.write_json(self.reference/"manifest.json", {"schema": "frwf2.motion-reference.bundle.v1",
            "source": {"sha256": integrity.digest(self.source)},
            "private_raw_reference_delete_no_later_than_utc": "2050-01-01T00:00:00Z",
            "clips": [{"id": clip_id, "clip_path": "clip.json"}]})
        self.clip_id = clip_id

    def candidate(self):
        return {"schema": "frwf2.motion-candidate.clip.v2", "id": self.clip_id, "fps": 60,
            "frame_count": 7, "expires_at": "2050-01-01T00:00:00Z", "training_eligible": False,
            "coordinate_system": {"units": "m"}, "joint_order": JOINTS,
            "action_start_frame": 2, "action_end_frame_exclusive": 4,
            "frames": [{"frame": i, "time_s": i/60, "source_frame": None, "source_time_s": None,
                "synthetic": True, "pose_basis": "authored", "phase": "fixture",
                "actors": [{"actor": actor, "xyz": [[slot+i*.1, 1+j*.01, 0] for j in range(15)],
                    "observed_2d_mask": [False]*15, "observed_3d_mask": [False]*15,
                    "supplied_3d_mask": [False]*15, "joint_fill_reason": ["authored_fixture"]*15}
                    for slot, actor in enumerate(["A", "B"])]} for i in range(7)]}

    @contextmanager
    def stages(self, native_ticks=6):
        """Use authored I/O fixtures while exercising the real binding and comparison implementation."""
        calls = []

        def stage(name, target):
            calls.append(name); target.mkdir()
            integrity.write_json(target/"fixture.json", {"stage": name, "fixture": True})
            if name == "motion":
                integrity.write_json(target/"clips"/f"{self.clip_id}.json", self.candidate())
            return {"fixture": True}

        def native(command, **kwargs):
            target = Path(command[command.index("--out")+1])
            stage("native", target)
            rows = [{"schema": "frwf2.native-authority-frame.v1", "revision": "a"*40,
                "tick": i, "time_s": i/60, "actors": [{"slot": slot,
                    "rootXZ": [slot*2+i*.1, 0], "heading_rad": 0} for slot in (0, 1)],
                "events": [{"outcome": "hit", "move": "authored_fixture"}] if i == 3 else []}
                for i in range(native_ticks+1)]
            (target/"authority-frames.jsonl").write_text("\n".join(map(json.dumps, rows))+"\n")
            integrity.write_json(target/"native-summary.json", {"ticks": native_ticks, "completeMovement": True})
            integrity.write_json(target/"replay-proof.json", {"ticks": native_ticks, "revision": "a"*40, "deterministic": True})
            return SimpleNamespace(stdout=json.dumps({"fixture": True}))

        with patch.object(pipeline, "tool_versions", return_value={"fixture": True}), \
                patch("video.run_video", side_effect=lambda s,r,p: stage("video", p)), \
                patch("motion.run_motion", side_effect=lambda r,b,p,*a: stage("motion", p)), \
                patch("render.run_review", side_effect=lambda r,m,v,p,**k: stage("review", p)), \
                patch.object(pipeline.subprocess, "run", side_effect=native):
            yield calls

    def execute(self, **options):
        return pipeline.pipeline(self.source, self.reference, self.baseline, self.out,
            native_repo=self.native_repo, native_manifest=self.native_manifest, **options)

    def test_non_e01_candidate_and_authored_binding_reach_real_comparison(self):
        with self.stages() as calls:
            job = self.execute(comparison_clip_id="ALT", comparison_binding_path=self.binding_path)
            self.assertEqual(calls, ["video", "motion", "native", "review"])
            self.assertEqual(list(job["stages"]), ["video", "motion", "native", "comparison", "review"])
            self.assertEqual(job["inputs"]["comparison"], {"reference_clip_id": "ALT", "binding": self.binding})
            report = integrity.load_json(self.out/"comparison/comparison-summary.json")
            self.assertEqual(report["reference_clip_id"], "ALT")
            self.assertEqual(report["binding"]["actor_map"], {"A": 1, "B": 0})
            self.assertFalse(report["binding"]["source_action_equivalence"])
            rows = [json.loads(row) for row in (self.out/"comparison/comparison.jsonl").read_text().splitlines()]
            self.assertEqual([row["authority"]["tick"] for row in rows], list(range(7)))
            self.assertEqual([row["reference"]["frame"] for row in rows], list(range(7)))
            self.assertTrue(all(row["reference_events"] == [] for row in rows))
            self.assertEqual(pipeline.verify_job(self.out)["stages"], 5)

    def test_default_selection_retains_e01_and_explicit_illustrative_alignment(self):
        self.write_reference("E01")
        with self.stages(native_ticks=352):
            job = self.execute()
        self.assertEqual(job["inputs"]["comparison"], {"reference_clip_id": "E01", "binding": None})
        report = integrity.load_json(self.out/"comparison/comparison-summary.json")
        self.assertEqual(report["binding"]["authority_tick_anchors"], [0, 36, 292, 352])
        self.assertFalse(report["binding"]["source_action_equivalence"])

    def test_unknown_clip_and_malformed_bindings_stop_before_any_stage(self):
        invalid = [None, [], {**self.binding, "reference_clip_id": "OTHER"},
                   {**self.binding, "authority_tick_anchors": [0, 2, 2, 6]},
                   {**self.binding, "reference_frame_anchors": [0, True, 4, 6]},
                   {**self.binding, "actor_map": {"A": 0, "B": 0}},
                   {**self.binding, "source_action_equivalence": True}]
        with self.stages() as calls:
            for clip_id in (None, "MISSING"):
                with self.subTest(clip_id=clip_id), self.assertRaisesRegex(ValueError, "exactly one reference clip"):
                    self.execute(comparison_clip_id=clip_id)
            for binding in invalid:
                integrity.write_json(self.binding_path, binding)
                with self.subTest(binding=binding), self.assertRaises(ValueError):
                    self.execute(comparison_clip_id="ALT", comparison_binding_path=self.binding_path)
            self.assertEqual(calls, [])
            self.assertFalse(self.out.exists())

    def test_single_actor_or_comparison_without_native_is_not_silently_remapped(self):
        self.write_reference(actors=("A",))
        with self.stages() as calls:
            with self.assertRaisesRegex(ValueError, "two stable"):
                self.execute(comparison_clip_id="ALT")
            with self.assertRaisesRegex(ValueError, "native execution inputs"):
                pipeline.pipeline(self.source, self.reference, self.baseline, self.out, comparison_clip_id="ALT")
            self.assertEqual(calls, [])
            self.assertFalse(self.out.exists())

    def test_resume_reuses_matching_binding_and_refuses_changed_binding(self):
        with self.stages() as calls:
            job = self.execute(comparison_clip_id="ALT", comparison_binding_path=self.binding_path)
            resumed = self.execute(comparison_clip_id="ALT", comparison_binding_path=self.binding_path, resume=True)
            self.assertEqual(job["input_fingerprint"], resumed["input_fingerprint"])
            self.assertEqual(calls, ["video", "motion", "native", "review"])
            changed = {**self.binding, "reference_frame_anchors": [0, 1, 5, 6]}
            integrity.write_json(self.binding_path, changed)
            with self.assertRaisesRegex(ValueError, "Resume inputs"):
                self.execute(comparison_clip_id="ALT", comparison_binding_path=self.binding_path, resume=True)
            self.assertEqual(calls, ["video", "motion", "native", "review"])
            self.assertEqual(integrity.load_json(self.out/"job.json")["inputs"]["comparison"]["binding"], self.binding)

    def test_cli_forwards_explicit_selection_and_binding(self):
        arguments = ["run.py", str(self.source), str(self.reference), str(self.baseline), str(self.out),
                     "--native-repo", str(self.native_repo), "--native-manifest", str(self.native_manifest),
                     "--comparison-clip", "ALT", "--comparison-binding", str(self.binding_path)]
        with patch.object(sys, "argv", arguments), patch.object(pipeline, "pipeline", return_value={}) as execute, redirect_stdout(io.StringIO()):
            pipeline.main()
        self.assertEqual(execute.call_args.kwargs["comparison_clip_id"], "ALT")
        self.assertEqual(execute.call_args.kwargs["comparison_binding_path"], self.binding_path)


if __name__ == "__main__":
    unittest.main()
