# tests/refinement-video-pipeline/test_video.py — Verify real decoding, timing, crop coverage, and fail-closed evidence.
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

import numpy as np

MODULE_PATH = Path(__file__).resolve().parents[2] / "tools/refinement-video/video.py"
if not MODULE_PATH.is_file():
    MODULE_PATH = Path(__file__).resolve().parents[1] / "video.py"
SPEC = importlib.util.spec_from_file_location("video_pipeline", MODULE_PATH)
video = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(video)


class VideoPipelineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.base = Path(cls.temp.name)
        cls.source = cls.base / "fixture.mp4"
        frames = np.zeros((20, 36, 64, 3), dtype=np.uint8)
        frames[:10, :, :, 0] = 255
        frames[10:, :, :, 2] = 255
        subprocess.run(["ffmpeg", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "64x36",
                        "-framerate", "20", "-i", "pipe:0", "-an", "-c:v", "libx264", "-crf", "0", "-pix_fmt", "yuv420p", str(cls.source)],
                       input=frames.tobytes(), capture_output=True, check=True)
        cls.reference = cls.base / "reference"
        (cls.reference / "clips").mkdir(parents=True)
        cls.clip = {"schema": "frwf2.motion-reference.clip.v1", "id": "G01", "label": "Measured fixture",
                    "kind": "source_guided", "source_start_frame": 2, "source_end_frame_exclusive": 8,
                    "frames": [{"frame": index, "source_frame": index + 2, "actors": [{"actor": "A",
                               "image_xy_455x256": [[24, 12], [32, 10], [40, 12], [32, 24]],
                               "image_status": ["manual_visible"] * 4}]} for index in range(6)]}
        (cls.reference / "clips/G01.json").write_text(json.dumps(cls.clip))
        cls.manifest = {"schema": "frwf2.motion-reference.bundle.v1",
                        "private_raw_reference_delete_no_later_than_utc": "2099-01-01T00:00:00Z",
                        "source": {"sha256": video.sha256(cls.source), "annotation_resolution": [64, 36], "resolution": [64, 36]},
                        "clips": [{"id": "G01", "kind": "source_guided", "clip_path": "clips/G01.json"}]}
        (cls.reference / "manifest.json").write_text(json.dumps(cls.manifest))

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_probe_and_every_frame_measurement(self):
        metadata = video.probe(self.source)
        self.assertEqual(metadata["decoded_timestamp_count"], 20)
        self.assertTrue(metadata["constant_frame_spacing_verified"])
        self.assertAlmostEqual(metadata["pts_s"][10], 0.5)
        records, cuts = video.analyze(self.source, metadata)
        self.assertEqual(len(records), 20)
        self.assertEqual([cut["frame"] for cut in cuts], [10])
        self.assertGreater(records[10]["mean_abs_frame_delta_0_255"], 22)
        self.assertTrue(records[9]["duplicate_downsample_candidate"])

    def test_exact_frame_selection(self):
        frames = list(video.decode_frames(self.source, 64, 36, gray=False, start=8, end=13))
        self.assertEqual(len(frames), 5)
        self.assertGreater(float(frames[0][:, :, 0].mean()), 240)
        self.assertGreater(float(frames[-1][:, :, 2].mean()), 240)

    def test_cameras_preserve_bounds_and_known_points(self):
        for mode in ["wide", "focus", "detail"]:
            track = video.camera_track(self.clip, (64, 36), (64, 36), mode)
            self.assertEqual(track[0]["zoom_factor"], 1)
            self.assertEqual(track[-1]["zoom_factor"], 1)
            for row in track:
                self.assertGreaterEqual(row["crop_x_px"], 0)
                self.assertGreaterEqual(row["crop_y_px"], 0)
                self.assertLessEqual(row["crop_x_px"] + row["crop_width_px"], 64.00001)
                self.assertLessEqual(row["crop_y_px"] + row["crop_height_px"], 36.00001)
                self.assertEqual(row["tracked_visible_in_crop_fraction"], 1)

    def test_obscured_points_are_never_camera_evidence(self):
        clip = json.loads(json.dumps(self.clip))
        for frame in clip["frames"]:
            frame["actors"][0]["image_status"] = ["estimated_occluded"] * 4
        track = video.camera_track(clip, (64, 36), (64, 36))
        self.assertTrue(all(row["full_view_fallback"] for row in track))
        self.assertTrue(all(row["zoom_factor"] == 1 for row in track))
        self.assertTrue(all(row["tracked_visible_in_crop_fraction"] is None for row in track))

    def test_end_to_end_exports_are_exact_and_silent(self):
        result = video.run_video(self.source, self.reference, self.base / "result")
        self.assertEqual(result["decoded_frames_measured"], 20)
        self.assertEqual(result["generated_camera_media"], 3)
        self.assertEqual(result["unique_source_frames_in_motion_reference"], 6)
        self.assertEqual(result["pose_coverage"]["unannotated_frames"], 14)
        self.assertEqual(result["pose_coverage"]["pose_reference_frames"], 6)
        self.assertEqual(result["pose_coverage"]["automatically_inferred_pose_frames"], 0)
        self.assertEqual(result["clips"]["G01"]["context"]["source_frame_start"], 0)
        self.assertEqual(result["clips"]["G01"]["context"]["source_frame_end_exclusive"], 10)
        self.assertEqual(result["clips"]["G01"]["context"]["validated_decoded_frames"], 10)
        self.assertFalse(result["training_eligible"])
        for camera in result["clips"]["G01"]["cameras"].values():
            metadata = video.probe(self.base / "result" / camera["video"])
            self.assertEqual(metadata["decoded_timestamp_count"], 6)
            self.assertEqual(metadata["audio_streams"], [])
        with self.assertRaises(FileExistsError):
            video.run_video(self.source, self.reference, self.base / "result")

    def test_expired_reference_is_held(self):
        with self.assertRaises(ValueError):
            video.check_expiry({"private_raw_reference_delete_no_later_than_utc": "2000-01-01T00:00:00Z"})
        with self.assertRaises(ValueError):
            video.check_expiry({})

    def test_incorrect_source_identity_is_held(self):
        bad = self.base / "bad-reference"
        bad.mkdir()
        manifest = {**self.manifest, "source": {**self.manifest["source"], "sha256": "0" * 64}}
        (bad / "manifest.json").write_text(json.dumps(manifest))
        destination = self.base / "should-not-exist"
        with self.assertRaisesRegex(ValueError, "digest"):
            video.run_video(self.source, bad, destination)
        self.assertFalse(destination.exists())

    def test_variable_timestamps_remain_visible(self):
        vfr = self.base / "vfr.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-i", str(self.source), "-vf", "select=not(eq(n\\,5))",
                        "-fps_mode", "vfr", "-c:v", "libx264", "-an", str(vfr)], capture_output=True, check=True)
        metadata = video.probe(vfr)
        self.assertEqual(metadata["decoded_timestamp_count"], 19)
        self.assertFalse(metadata["constant_frame_spacing_verified"])
        self.assertEqual(metadata["gap_candidate_frames"], [5])
        self.assertAlmostEqual(metadata["pts_s"][5], 0.3)


if __name__ == "__main__":
    unittest.main()
