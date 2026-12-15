import json
import os
import tempfile
import unittest
import cv2
import numpy as np

from pingpong_analyzer.pipeline import (
    PipelineConfig,
    TableTennisPipeline,
    build_demo_telemetry_bundle,
)
from pingpong_analyzer.rally_segmenter import SegmentationConfig
from pingpong_analyzer.schema import sanitize_filename


class TestEndToEndPipeline(unittest.TestCase):
    def test_sanitize_filename_strips_absolute_os_paths(self) -> None:
        self.assertEqual(
            sanitize_filename(r"C:\Users\private_user\Videos\match_01.mp4"),
            "match_01.mp4",
        )
        self.assertEqual(
            sanitize_filename("/home/secret/clips/practice.mov"),
            "practice.mov",
        )

    def test_demo_bundle_conforms_to_schema(self) -> None:
        bundle = build_demo_telemetry_bundle()
        payload = json.loads(bundle.to_json())
        self.assertEqual(payload["schemaVersion"], 1)
        self.assertEqual(payload["appName"], "PingPong Lab Telemetry")
        self.assertTrue(payload["isDemo"])
        self.assertEqual(len(payload["rallies"]), 3)
        self.assertEqual(len(payload["calibration"]["homographyMatrix"]), 3)
        self.assertGreater(payload["summary"]["deadTimeRatio"], 0.5)

    def test_synthetic_mp4_runs_full_pipeline_cleanly(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            video_path = os.path.join(tmpdir, "synthetic_match.mp4")
            json_path = os.path.join(tmpdir, "out_telemetry.json")

            fps = 20.0
            width, height = 640, 480
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            writer = cv2.VideoWriter(video_path, fourcc, fps, (width, height))
            self.assertTrue(writer.isOpened())

            # 6 seconds total:
            # 0.0-1.5s dead time, 1.5-4.0s active rally with moving white ball + player box, 4.0-6.0s dead time
            total_frames = int(fps * 6)
            for f in range(total_frames):
                t = f / fps
                frame = np.full((height, width, 3), (35, 35, 35), dtype=np.uint8)
                cv2.rectangle(frame, (160, 80), (480, 400), (110, 60, 20), -1)

                if 1.5 <= t <= 4.0:
                    local = t - 1.5
                    # Moving player arm proxy in near half + fast bouncing ball on table
                    px = int(320 + 60 * np.sin(local * 7.5))
                    cv2.rectangle(frame, (px - 22, 330), (px + 22, 440), (200, 180, 160), -1)

                    cycle = (local * 2.0) % 1.0
                    bx = int(200 + 220 * (0.5 + 0.5 * np.sin(local * 3.0)))
                    by = int(210 - abs(cycle - 0.5) * 140)
                    cv2.circle(frame, (bx, by), 5, (255, 255, 255), -1)

                writer.write(frame)
            writer.release()

            corners = [[160.0, 80.0], [480.0, 80.0], [480.0, 400.0], [160.0, 400.0]]
            pipeline = TableTennisPipeline(
                PipelineConfig(
                    corners_px=corners,
                    pose_backend="optical_flow",
                    segmentation=SegmentationConfig(
                        min_rally_sec=1.0, use_audio_if_available=False
                    ),
                )
            )
            bundle = pipeline.run(video_path)
            bundle.save_json(json_path)

            with open(json_path, "r", encoding="utf-8") as fh:
                parsed = json.load(fh)

            self.assertEqual(parsed["video"]["filename"], "synthetic_match.mp4")
            self.assertNotIn(tmpdir, parsed["video"]["filename"])
            self.assertGreaterEqual(parsed["summary"]["rallyCount"], 1)
            self.assertGreater(parsed["summary"]["deadTimeRemovedSec"], 1.5)


if __name__ == "__main__":
    unittest.main()
