# tests/refinement-video-pipeline/test_review.py — Verify review provenance, JSON isolation, and source-clock math without a browser.
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

MODULE_ROOT = Path(__file__).resolve().parents[2] / "tools/refinement-video"
if not MODULE_ROOT.is_dir():
    MODULE_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(MODULE_ROOT))
SPEC = importlib.util.spec_from_file_location("review_pipeline", MODULE_ROOT / "render.py")
review = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(review)


def candidate(label="Authored review fixture"):
    metrics = {"max_bone_length_error_m": 0, "min_joint_envelope_clearance_m": .01,
               "joint_speed_p95_m_s": 0, "joint_jerk_rms_m_s3": 0}
    points = [[(index % 3 - 1) * .1, .5 + index * .05, 0] for index in range(15)]
    return {"schema": "frwf2.motion-candidate.clip.v2", "id": "G01", "label": label,
            "fps": 60, "duration_s": .05, "bone_indices": [[0, 1], [1, 2]],
            "rigs": {"A": {"profile_id": "fixture", "standing_height_m": 1.91, "shoulder_width_m": .57,
                            "joint_radii_m": [.04] * 15}},
            "frames": [{"frame": index, "time_s": index / 60, "source_frame": 100 + index * 2,
                        "source_time_s": 10 + index * .08, "phase": "fixture", "pose_basis": "normalized_authored_source_proxy",
                        "actors": [{"actor": "A", "profile_id": "fixture", "xyz": points}],
                        "telemetry": {"pelvis_height_m": [.5], "pelvis_speed_m_s": [0],
                                      "max_bone_length_error_m": 0, "minimum_joint_envelope_clearance_m": .01}} for index in range(3)],
            "evaluation": {"iterations": {"iteration_0_scaled_proxy": metrics, "iteration_2_smoothed_body": metrics,
                                           "iteration_2_loop_including_reset": metrics},
                           "loop": {"position_gap_max_m": 0, "boundary_velocity_difference_max_m_s": 0},
                           "source_proxy_displacement_rms_m": 0},
            "training_eligible": False, "expires_at": "2099-01-01T00:00:00Z"}


class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.base = Path(self.temp.name)
        self.ref, self.motion, self.video = [self.base / name for name in ("reference", "motion", "video")]
        for folder in (self.ref, self.motion, self.video):
            folder.mkdir()
        self.expiry = "2099-01-01T00:00:00Z"
        self.digest = "a" * 64
        self.ref_manifest = {"schema": "frwf2.motion-reference.bundle.v1", "source": {"sha256": self.digest},
                             "private_raw_reference_delete_no_later_than_utc": self.expiry,
                             "clips": [{"id": "G01", "kind": "source_guided", "parent": None}]}
        self.motion_manifest = {"schema": "frwf2.motion-candidate.bundle.v2", "expires_at": self.expiry,
                                "source_sha256": self.digest, "baseline_revision": "fixture-revision",
                                "clips": [{"id": "G01", "clip_path": "G01.json"}]}
        self.video_summary = {"schema": "frwf2.video-intake.result.v2", "source_sha256": self.digest,
                              "expires_at": self.expiry, "decoded_frames_measured": 5,
                              "pose_coverage": {"measured_image_frames": 5, "pose_reference_frames": 0,
                                                "distinct_manual_anchor_frames": 0, "pose_reference_coverage_fraction": 0},
                              "clips": {"G01": {"source_frame_start": 100, "source_frame_end_exclusive": 105,
                                                "source_pts_s": [10, 10.04, 10.08, 10.12, 10.16], "cameras": {}}}}
        self.write_inputs()

    def tearDown(self):
        self.temp.cleanup()

    def write_inputs(self, label="Authored review fixture"):
        for path, data in [(self.ref / "manifest.json", self.ref_manifest), (self.motion / "manifest.json", self.motion_manifest),
                           (self.motion / "G01.json", candidate(label)), (self.video / "summary.json", self.video_summary)]:
            path.write_text(json.dumps(data))

    def test_crosswired_source_digests_are_rejected(self):
        self.video_summary["source_sha256"] = "b" * 64
        self.write_inputs()
        with self.assertRaises(ValueError):
            review.build_bundle(self.ref, self.motion, self.video)
        self.video_summary["source_sha256"] = self.digest
        self.ref_manifest["source"]["sha256"] = "c" * 64
        self.write_inputs()
        with self.assertRaises(ValueError):
            review.build_bundle(self.ref, self.motion, self.video)

    def test_mismatched_or_expired_evidence_is_rejected(self):
        self.video_summary["expires_at"] = "2099-01-02T00:00:00Z"
        self.write_inputs()
        with self.assertRaises(ValueError):
            review.build_bundle(self.ref, self.motion, self.video)
        self.video_summary["expires_at"] = self.expiry
        self.ref_manifest["private_raw_reference_delete_no_later_than_utc"] = "2000-01-01T00:00:00Z"
        self.write_inputs()
        with self.assertRaises(ValueError):
            review.build_bundle(self.ref, self.motion, self.video)

    def test_json_embedding_cannot_terminate_script(self):
        label = '</script><script>globalThis.unwanted=true</script>'
        self.write_inputs(label)
        result = review.run_review(self.ref, self.motion, self.video, self.base / "review", render_media=False)
        text = (self.base / "review" / result["html"]).read_text()
        payload = re.search(r'<script id="bundle" type="application/json">(.*?)</script>', text, re.S).group(1)
        self.assertNotIn("</script>", payload)
        self.assertEqual(json.loads(payload)["clips"][0]["label"], label)
        self.assertFalse(result["browser_tested"])
        self.assertEqual(result["videos"], [])

    def test_viewer_javascript_syntax(self):
        template = (MODULE_ROOT / "viewer.html").read_text()
        script = re.findall(r"<script>(.*?)</script>", template, re.S)[0]
        path = self.base / "viewer-check.js"
        path.write_text(script)
        result = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_source_clock_and_zero_coverage_under_node_dom_stub(self):
        bundle = review.build_bundle(self.ref, self.motion, self.video)
        template = (MODULE_ROOT / "viewer.html").read_text()
        script = re.findall(r"<script>(.*?)</script>", template, re.S)[0]
        bundle_path, script_path = self.base / "bundle.json", self.base / "viewer.js"
        bundle_path.write_text(json.dumps(bundle))
        script_path.write_text(script)
        runner = self.base / "stub.cjs"
        runner.write_text(r'''
// This is a logic test with DOM stubs, not browser or video playback validation.
const fs=require('fs'),vm=require('vm');
const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const script=fs.readFileSync(process.argv[3],'utf8'),elements=new Map();
function element(id=''){
  const gradient={addColorStop(){}};
  const context=new Proxy({createLinearGradient(){return gradient;}},{get(t,p){return p in t?t[p]:()=>{};}});
  return {id,style:{},dataset:{},children:[],textContent:'',value:'1',src:'',readyState:2,currentTime:0,duration:1,
    width:0,height:0,classList:{add(){},remove(){},toggle(){}},append(...x){this.children.push(...x);},appendChild(x){this.children.push(x);},
    replaceChildren(...x){this.children=x;},setAttribute(){},removeAttribute(name){if(name==='src')this.src='';},pause(){},load(){},
    getBoundingClientRect(){return {width:650,height:id==='chart'?110:410};},getContext(){return context;},remove(){},click(){}};
}
const document={hidden:false,getElementById(id){if(!elements.has(id))elements.set(id,element(id));return elements.get(id);},
  querySelectorAll(){return[];},createElement(){return element();},addEventListener(){},body:element()};
document.getElementById('bundle').textContent=JSON.stringify(data);
const sandbox={document,window:{devicePixelRatio:1,addEventListener(){}},requestAnimationFrame(){},setInterval(){},setTimeout(){},
  URL:{createObjectURL(){return 'blob:fixture';},revokeObjectURL(){}},Blob:class{},console};
vm.createContext(sandbox);vm.runInContext(script,sandbox);
const tests=vm.runInContext(`({
  exact:sourceReviewTime({source_frame:104},parentSource(clip())),
  fractional:sourceReviewTime({source_frame:101.5},parentSource(clip())),
  before:sourceReviewTime({source_frame:99},parentSource(clip())),
  after:sourceReviewTime({source_frame:105},parentSource(clip())),
  absent:sourceReviewTime({source_frame:null},parentSource(clip())),
  longFit:(()=>{const original=clip().frames;clip().frames=Array(12000).fill(original[0]);computeFit();clip().frames=original;return Number.isFinite(fitScale);})(),
  zoomPreservesRig:(()=>{const before=JSON.stringify(clip().rigs);zoom=1.8;drawScene();return JSON.stringify(clip().rigs)===before;})(),
  coverage:$('coverage').textContent,
  coveragebar:$('coveragebar').children.map(x=>x.style.width),
  invalidExpiry:(()=>{DATA.expires_at='not-a-date';return checkExpiry();})()
})`,sandbox);
process.stdout.write(JSON.stringify(tests));
''')
        result = subprocess.run(["node", str(runner), str(bundle_path), str(script_path)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        observed = json.loads(result.stdout)
        self.assertAlmostEqual(observed["exact"], .16, places=9)
        self.assertAlmostEqual(observed["fractional"], .06, places=9)
        self.assertIsNone(observed["before"])
        self.assertIsNone(observed["after"])
        self.assertIsNone(observed["absent"])
        self.assertTrue(observed["longFit"])
        self.assertTrue(observed["zoomPreservesRig"])
        self.assertFalse(observed["invalidExpiry"])
        self.assertIn("0 frames", observed["coverage"])
        self.assertIn("0%", observed["coveragebar"])
        self.assertNotIn("61 frames", observed["coverage"])


if __name__ == "__main__":
    unittest.main()
