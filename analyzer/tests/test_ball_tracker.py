import unittest
import cv2
import numpy as np
from pingpong_analyzer.ball_tracker import (
    TrackPoint,
    detect_bounces_from_track,
    track_rally_bounces,
)
from pingpong_analyzer.calibration import TableCalibrator


class TestBallTracker(unittest.TestCase):
    def setUp(self) -> None:
        # Clean orthographic-like table region inside 640x480
        self.corners = [
            [160.0, 80.0],   # Far-Left (0, 0)
            [480.0, 80.0],   # Far-Right (1525, 0)
            [480.0, 400.0],  # Near-Right (1525, 2740)
            [160.0, 400.0],  # Near-Left (0, 2740)
        ]
        self.cal = TableCalibrator(self.corners, server_side="near", opponent_handedness="right")

    def test_bounce_detection_from_synthetic_v_inflection(self) -> None:
        # Ball descends in v_px to peak v=210 (opponent short forehand) at t=0.5s, then rebounds up
        track: list[TrackPoint] = []
        for idx in range(21):
            t = idx * 0.05
            u = 200.0 + idx * 1.0  # Left side -> opponent forehand
            v = 210.0 - abs(idx - 10) * 6.0  # Local max v=210 at idx=10
            track.append(TrackPoint(t, u, v, 20.0, 0.0, detected=True))

        bounces = detect_bounces_from_track(track, self.cal)
        self.assertEqual(len(bounces), 1)
        self.assertEqual(bounces[0].half, "opponent")
        self.assertEqual(bounces[0].placement.side, "forehand")
        self.assertEqual(bounces[0].placement.depth, "short")
        self.assertGreater(bounces[0].confidence, 0.5)

    def test_tracks_white_ball_across_synthetic_opencv_frames(self) -> None:
        fps = 30.0
        frames: list[np.ndarray] = []
        timestamps: list[float] = []
        for idx in range(25):
            frame = np.full((480, 640, 3), (40, 40, 40), dtype=np.uint8)
            cv2.rectangle(frame, (160, 80), (480, 400), (120, 65, 25), -1)
            # Moving white ball bouncing at idx=12 near (210, 210)
            bx = int(190 + idx * 2.5)
            by = int(210 - abs(idx - 12) * 5.0)
            cv2.circle(frame, (bx, by), 5, (255, 255, 255), -1)
            frames.append(frame)
            timestamps.append(idx / fps)

        track, bounces = track_rally_bounces(frames, timestamps, fps, self.cal)
        self.assertGreaterEqual(len(track), 15)
        self.assertGreaterEqual(len(bounces), 1)
        self.assertEqual(bounces[0].half, "opponent")


if __name__ == "__main__":
    unittest.main()
