import unittest
from pingpong_analyzer.calibration import TABLE_LENGTH_MM, TABLE_WIDTH_MM, TableCalibrator


class TestTableCalibrator(unittest.TestCase):
    def setUp(self) -> None:
        # Trapezoidal perspective view of a table in a 1280x720 frame
        self.corners = [
            [360.0, 240.0],  # Far-Left (0, 0)
            [920.0, 240.0],  # Far-Right (1525, 0)
            [1100.0, 560.0],  # Near-Right (1525, 2740)
            [180.0, 560.0],  # Near-Left (0, 2740)
        ]
        self.cal = TableCalibrator(self.corners, server_side="near", opponent_handedness="right")

    def test_corner_reprojection_accuracy(self) -> None:
        self.assertLess(self.cal.reprojection_error_mm, 1e-3)
        x0, y0 = self.cal.pixel_to_table_mm(360.0, 240.0)
        self.assertAlmostEqual(x0, 0.0, places=3)
        self.assertAlmostEqual(y0, 0.0, places=3)

        x2, y2 = self.cal.pixel_to_table_mm(1100.0, 560.0)
        self.assertAlmostEqual(x2, TABLE_WIDTH_MM, places=3)
        self.assertAlmostEqual(y2, TABLE_LENGTH_MM, places=3)

    def test_round_trip_center_net_point(self) -> None:
        u, v = self.cal.table_mm_to_pixel(TABLE_WIDTH_MM / 2.0, TABLE_LENGTH_MM / 2.0)
        rx, ry = self.cal.pixel_to_table_mm(u, v)
        self.assertAlmostEqual(rx, TABLE_WIDTH_MM / 2.0, places=2)
        self.assertAlmostEqual(ry, TABLE_LENGTH_MM / 2.0, places=2)

    def test_placement_classification_right_and_left_handed_opponent(self) -> None:
        # Left side near net on opponent half -> forehand short vs RH opponent
        half, pl_rh = self.cal.classify_placement(250.0, 1150.0)
        self.assertEqual(half, "opponent")
        self.assertEqual(pl_rh.side, "forehand")
        self.assertEqual(pl_rh.depth, "short")

        # Right side near opponent endline -> backhand long vs RH opponent
        half2, pl_rh2 = self.cal.classify_placement(1300.0, 200.0)
        self.assertEqual(half2, "opponent")
        self.assertEqual(pl_rh2.side, "backhand")
        self.assertEqual(pl_rh2.depth, "long")

        # Left-handed opponent mirrors left/right forehand-backhand mapping
        cal_lh = TableCalibrator(self.corners, server_side="near", opponent_handedness="left")
        _, pl_lh = cal_lh.classify_placement(250.0, 1150.0)
        self.assertEqual(pl_lh.side, "backhand")
        self.assertEqual(pl_lh.depth, "short")

    def test_rejects_invalid_corner_count(self) -> None:
        with self.assertRaises(ValueError):
            TableCalibrator([[0, 0], [10, 0], [10, 10]])


if __name__ == "__main__":
    unittest.main()
