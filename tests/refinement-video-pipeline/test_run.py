# tests/refinement-video-pipeline/test_run.py — Verify the whole job receipt and recover only failed work.
import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2] / "tools/refinement-video"
if not ROOT.is_dir():
    ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import integrity
import run as pipeline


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


if __name__ == "__main__":
    unittest.main()
