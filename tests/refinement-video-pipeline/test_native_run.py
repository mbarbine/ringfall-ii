# tests/refinement-video-pipeline/test_native_run.py — Prove downstream reuse and failure recovery without modifying the upstream job.
import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

MODULE = Path(__file__).resolve().parents[2] / "tools/refinement-video/native_run.py"
if not MODULE.is_file():
    MODULE = Path(__file__).resolve().parents[1] / "native_run.py"
sys.path.insert(0,str(MODULE.parent))
spec = importlib.util.spec_from_file_location("native_run",MODULE)
native = importlib.util.module_from_spec(spec); spec.loader.exec_module(native)


def pin(root, name, content):
    path = root/name; path.parent.mkdir(parents=True,exist_ok=True); path.write_text(content)
    raw = path.read_bytes()
    return {"path":name,"gitBlob":hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()}


class NativeJobTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name); self.upstream = self.root/"upstream"; self.repo = self.root/"repo"
        self.tools = self.root/"tools"; self.tools.mkdir(); self.out = self.root/"native-output"
        for name in native.TOOL_FILES:
            (self.tools/name).write_text("Authored orchestration fixture: "+name)
        for stage in ("video","motion","review"):
            (self.upstream/stage).mkdir(parents=True)
        (self.upstream/"video/measurements.json").write_text('{"fixture":"encoded-metadata"}')
        (self.upstream/"review/index.html").write_text("Authored original review")
        (self.upstream/"motion/clips").mkdir()
        self.expiry = "2099-01-01T00:00:00Z"
        candidate = {"schema":"frwf2.motion-candidate.clip.v2","id":"E01","expires_at":self.expiry,
                     "training_eligible":False,"frame_count":2,"frames":[{"actors":[{"actor":"A","profile_id":"fixture"}]}]}
        (self.upstream/"motion/clips/E01.json").write_text(json.dumps(candidate))
        (self.upstream/"motion/manifest.json").write_text(json.dumps({"expires_at":self.expiry,"clips":[{"id":"E01","clip_path":"clips/E01.json"}]}))
        inputs = {"source_sha256":"a"*64,"reference_files":{},"baseline_sha256":"b"*64,"code":{},"expires_at":self.expiry,
                  "render_media":False,"profiles":None,"support_hints":None,"native_manifest_sha256":None}
        job = {"schema":"frwf2.video-combat.job.v2","inputs":inputs,"input_fingerprint":native.fingerprint(inputs),
               "expires_at":self.expiry,"status":"complete",
               "stages":{stage:{"status":"complete","artifacts":native.inventory(self.upstream/stage)} for stage in ("video","motion","review")}}
        native.write_json(self.upstream/"job.json",job)
        modules = [pin(self.repo,"package.json",'{"dependencies":{"three":"0.188.0"}}'),
                   pin(self.repo,"src/actors.js","export const fixtureActor = true;"),pin(self.repo,"src/league.js","export const fixtureLeague = true;")]
        assets = [pin(self.repo,"public/characters/fixture.glb","Authored asset identity fixture; not executed as GLB")]
        self.source_manifest = self.root/"source.json"
        self.source_manifest.write_text(json.dumps({"schema":"frwf2.exact-source-native-rig-fixture.v1","complete":True,
            "revision":"1"*40,"tree":"2"*40,"roots":["src/actors.js","src/league.js"],"modules":modules,"assets":assets}))
        three_root = self.repo/"node_modules/three"
        dependency = [pin(three_root,"package.json",'{"version":"0.188.0"}'),
                      pin(three_root,"examples/jsm/exporters/GLTFExporter.js","export const authoredExporterFixture = true;")]
        self.three_manifest = self.root/"three.json"
        self.three_manifest.write_text(json.dumps({"schema":"frwf2.external-dependency-source.v1","repository":"mrdoob/three.js",
            "version":"0.188.0","revision":"3"*40,"modules":dependency}))
        versions = patch.object(native,"_versions",return_value={"python":"authored-unit-test","node":"authored-unit-test"})
        versions.start(); self.addCleanup(versions.stop)
        self.calls = []

    def action(self, name, context, target):
        self.calls.append(name); target.mkdir()
        filenames = {"native-fit":"fixture-fitted-rig.json","retarget":"E01-native-raw.json",
                     "raw-audit":"native-skin-audit.json","authored-support":"E01-native-supported.json",
                     "supported-audit":"native-skin-audit.json","native-review":"native-review.html"}
        result = {"native_cpu_floor_clearance_pass":True,"authored_orchestration_test_only":True}
        if name in ("raw-audit","supported-audit"):
            previous = "authored-support" if name=="supported-audit" else "retarget"
            candidate = context["stage_paths"][previous]/filenames[previous]
            result.update({"candidate_sha256":native.digest(candidate),"expires_at":self.expiry,
                           "native_fk_agreement_pass":True,"fitted_segment_invariance_pass":True})
        (target/filenames[name]).write_text(json.dumps(result))
        return result

    def execute(self, **kwargs):
        return native.native_pipeline(self.upstream,self.out,clip="E01",repo=self.repo,source_manifest=self.source_manifest,
            three_manifest=self.three_manifest,authored_floor_support=True,tool_directory=self.tools,**kwargs)

    def test_complete_downstream_and_exact_resume_do_not_change_upstream_or_rerun_stages(self):
        before = native.inventory(self.upstream)
        with patch.object(native,"_execute_stage",side_effect=self.action):
            job = self.execute()
        self.assertEqual(job["status"],"complete"); self.assertEqual(len(self.calls),6)
        artifacts = {name:native.inventory(self.out/record["path"]) for name,record in job["stages"].items()}
        with patch.object(native,"_execute_stage",side_effect=AssertionError("Completed stages must not execute")):
            resumed = self.execute(resume=True)
        self.assertEqual(resumed["input_fingerprint"],job["input_fingerprint"])
        self.assertEqual(native.inventory(self.upstream),before)
        for name,record in resumed["stages"].items():
            self.assertEqual(native.inventory(self.out/record["path"]),artifacts[name])
        self.assertEqual(native.verify_native_job(self.out)["status"],"verified")

    def test_cache_tampering_fails_before_mutating_completed_receipt(self):
        with patch.object(native,"_execute_stage",side_effect=self.action): self.execute()
        receipt = (self.out/"job.json").read_bytes()
        path = self.out/"retarget/E01-native-raw.json"; path.write_text('{"changed":true}')
        with patch.object(native,"_execute_stage",side_effect=AssertionError("Tampered cache must not execute")), self.assertRaises(ValueError):
            self.execute(resume=True)
        self.assertEqual((self.out/"job.json").read_bytes(),receipt)

    def test_changed_native_file_upstream_artifact_or_code_blocks_cached_resume(self):
        with patch.object(native,"_execute_stage",side_effect=self.action): self.execute()
        targets = [self.repo/"src/actors.js",self.upstream/"video/measurements.json",self.tools/"retarget.py"]
        for path in targets:
            original = path.read_bytes(); path.write_bytes(original+b" ")
            with self.subTest(path=str(path)), self.assertRaises(ValueError): self.execute(resume=True)
            path.write_bytes(original)
        self.assertEqual(native.verify_native_job(self.out)["status"],"verified")

    def test_failed_partial_attempt_is_preserved_and_resume_uses_a_new_directory(self):
        def fail_review(name,context,target):
            if name == "native-review":
                target.mkdir(); (target/"partial.txt").write_text("Keep failed review evidence")
                raise RuntimeError("Authored test failure")
            return self.action(name,context,target)
        with patch.object(native,"_execute_stage",side_effect=fail_review), self.assertRaises(RuntimeError): self.execute()
        partial = (self.out/"native-review/partial.txt").read_bytes()
        self.calls.clear()
        with patch.object(native,"_execute_stage",side_effect=self.action): resumed = self.execute(resume=True)
        self.assertEqual(self.calls,["native-review"])
        self.assertEqual((self.out/"native-review/partial.txt").read_bytes(),partial)
        self.assertEqual(resumed["stages"]["native-review"]["path"],"native-review-attempt-0002")
        self.assertEqual(len(resumed["stages"]["native-review"]["history"]),1)
        self.assertEqual(native.verify_native_job(self.out)["status"],"verified")

    def test_failure_before_stage_output_can_resume_without_inventing_old_artifacts(self):
        with patch.object(native,"_execute_stage",side_effect=RuntimeError("Failed before output")), self.assertRaises(RuntimeError): self.execute()
        self.assertFalse((self.out/"native-fit").exists())
        with patch.object(native,"_execute_stage",side_effect=self.action): self.execute(resume=True)
        self.assertEqual(native.verify_native_job(self.out)["status"],"verified")

    def test_unrecorded_files_incomplete_receipts_and_active_locks_block_verification(self):
        with patch.object(native,"_execute_stage",side_effect=self.action): self.execute()
        extra = self.out/"unrecorded.txt"; extra.write_text("unrecorded")
        with self.assertRaises(ValueError): native.verify_native_job(self.out)
        extra.unlink()
        lock = self.out/".running"; lock.write_text("active")
        with self.assertRaises(ValueError): native.verify_native_job(self.out)
        with self.assertRaises(FileExistsError): self.execute(resume=True)
        lock.unlink()
        path = self.out/"job.json"; job = native.load_json(path); job["stages"].pop("native-review"); native.write_json(path,job)
        with self.assertRaises(ValueError): native.verify_native_job(self.out)

    def test_output_cannot_overwrite_existing_job_or_native_repository(self):
        for output in (self.upstream,self.upstream/"native",self.repo/"private-output"):
            with self.subTest(output=str(output)), self.assertRaises(ValueError):
                native.native_pipeline(self.upstream,output,clip="E01",repo=self.repo,source_manifest=self.source_manifest,
                    three_manifest=self.three_manifest,tool_directory=self.tools)
        with patch.object(native,"_execute_stage",side_effect=self.action): self.execute()
        with self.assertRaises(FileExistsError): self.execute()

    def test_qualification_or_deliverable_tampering_cannot_be_verified_as_real_evidence(self):
        with patch.object(native,"_execute_stage",side_effect=self.action): self.execute()
        path = self.out/"job.json"; original = path.read_bytes()
        for mutation in ("qualification","deliverables","stage_result","promotion"):
            job = json.loads(original)
            if mutation=="qualification": job["qualification"]["native_gpu"]="passed"
            elif mutation=="deliverables": job["deliverables"]["candidate"]="../unrelated.json"
            elif mutation=="stage_result": job["stages"]["supported-audit"]["result"]["native_cpu_floor_clearance_pass"]=False
            else: job["replacement_eligible"]=True
            native.write_json(path,job)
            with self.subTest(mutation=mutation), self.assertRaises(ValueError): native.verify_native_job(self.out)
        path.write_bytes(original)


if __name__ == "__main__":
    unittest.main()
