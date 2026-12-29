# tests/refinement-video-pipeline/test_native_preview.py — Verify depth visibility, bounded geometry and private preview identity.
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[2]/"tools"/"refinement-video"
if not ROOT.exists(): ROOT=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("native_preview",ROOT/"native_preview.py")
preview=importlib.util.module_from_spec(spec);spec.loader.exec_module(preview)


def fixture(reverse=False):
    positions=[-.6,.2,-.3, .6,.2,-.3, 0,1.8,-.3, -.6,.2,.3, .6,.2,.3, 0,1.8,.3]
    triangles=[3,4,5,0,1,2] if reverse else [0,1,2,3,4,5]
    colors=[0,0,1]*3+[1,0,0]*3
    return b"FRWFPV1\0"+struct.pack("<III6f",6,2,1,-1,0,-1,1,2,1)+struct.pack("<6I",*triangles)+struct.pack("<18f",*colors)+struct.pack("<I18f",0,*positions)


class NativePreviewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not shutil.which("g++"): raise unittest.SkipTest("C++ software renderer dependency is absent")
        cls.temp=tempfile.TemporaryDirectory(prefix="native-raster-test-");cls.root=Path(cls.temp.name);cls.binary=cls.root/"raster"
        subprocess.run(["g++","-std=c++17","-O2","-Wall","-Wextra",str(ROOT/"native-raster.cpp"),"-o",str(cls.binary)],check=True,capture_output=True)

    @classmethod
    def tearDownClass(cls): cls.temp.cleanup()

    def run_geometry(self, data):
        path=self.root/"fixture.bin";path.write_bytes(data)
        return subprocess.run([str(self.binary),str(path),"128","128","0","0"],capture_output=True)

    def test_nearer_surface_wins_independent_of_triangle_order(self):
        first=self.run_geometry(fixture());second=self.run_geometry(fixture(True))
        self.assertEqual(first.returncode,0,first.stderr);self.assertEqual(second.returncode,0,second.stderr)
        self.assertEqual(first.stdout,second.stdout);self.assertEqual(len(first.stdout),128*128*3)
        red,green,blue=first.stdout[(64*128+64)*3:(64*128+64)*3+3]
        self.assertGreater(red,150);self.assertEqual(green,0);self.assertEqual(blue,0)

    def test_truncation_unknown_indices_nonfinite_and_extra_bytes_fail(self):
        base=fixture();bad_index=bytearray(base);struct.pack_into("<I",bad_index,44,6)
        bad_position=bytearray(base);struct.pack_into("<f",bad_position,44+24+72+4,float("nan"))
        for data in [base[:-1],bytes(bad_index),bytes(bad_position),base+b"unrecorded"]:
            result=self.run_geometry(data);self.assertNotEqual(result.returncode,0)

    def test_private_deadline_requires_timezone_and_does_not_renew(self):
        for value in [None,"broken","2099-01-01T00:00:00","2000-01-01T00:00:00Z"]:
            with self.assertRaises((ValueError,TypeError)):preview.live(value)
        preview.live("2099-01-01T00:00:00Z")

    def test_changed_binary_or_candidate_is_rejected_before_output(self):
        with tempfile.TemporaryDirectory(prefix="native-preview-identity-") as folder:
            root=Path(folder);geometry=root/"geometry.bin";geometry.write_bytes(fixture());candidate=root/"candidate.json"
            candidate.write_text(json.dumps({"expires_at":"2099-01-01T00:00:00Z","frame_count":1}))
            metadata={"schema":"frwf2.native-cpu-preview-geometry.v1","candidate_sha256":preview.digest(candidate),"binary_sha256":preview.digest(geometry),"expires_at":"2099-01-01T00:00:00Z","frames":[0],"preview_fps":60}
            path=Path(str(geometry)+".json");path.write_text(json.dumps(metadata))
            geometry.write_bytes(fixture()+b"changed")
            with self.assertRaisesRegex(ValueError,"geometry bytes"):preview.render(geometry,candidate,root/"out")
            self.assertFalse((root/"out").exists())
            geometry.write_bytes(fixture());candidate.write_text(candidate.read_text()+"\n")
            with self.assertRaisesRegex(ValueError,"exact candidate"):preview.render(geometry,candidate,root/"out")

    def test_valid_video_from_an_unrelated_motion_job_cannot_supply_the_inset(self):
        candidate={"id":"E01","source_candidate_sha256":"a"*64,"expires_at":"2099-01-01T00:00:00Z"}
        job={"expires_at":candidate["expires_at"],"inputs":{"source_sha256":"b"*64},"stages":{"motion":{"artifacts":{"clips/E01.json":{"sha256":"c"*64}}}}}
        with self.assertRaisesRegex(ValueError,"does not descend"):preview.validate_source_inset(job,candidate,"b"*64)
        job["stages"]["motion"]["artifacts"]["clips/E01.json"]["sha256"]="a"*64
        preview.validate_source_inset(job,candidate,"b"*64)


if __name__=="__main__":unittest.main()
