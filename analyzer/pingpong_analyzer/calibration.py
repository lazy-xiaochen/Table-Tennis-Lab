"""ITTF table homography calibration and physical-to-tactical placement mapping.

Official ITTF table dimensions:
- Width  (X axis, left -> right from near server perspective): 1525.0 mm
- Length (Y axis, far opponent endline -> near server endline): 2740.0 mm
- Net plane: Y = 1370.0 mm
"""

from __future__ import annotations

from typing import Literal, Sequence
import cv2
import numpy as np

from .schema import Handedness, Placement, TableDepth, TableSide, TelemetryCalibration

TABLE_WIDTH_MM = 1525.0
TABLE_LENGTH_MM = 2740.0
NET_Y_MM = TABLE_LENGTH_MM / 2.0  # 1370.0 mm

# Canonical 4 corner physical coordinates [TL, TR, BR, BL]:
# TL: far-left (0, 0), TR: far-right (1525, 0),
# BR: near-right (1525, 2740), BL: near-left (0, 2740)
CANONICAL_TABLE_CORNERS_MM = np.array(
    [
        [0.0, 0.0],
        [TABLE_WIDTH_MM, 0.0],
        [TABLE_WIDTH_MM, TABLE_LENGTH_MM],
        [0.0, TABLE_LENGTH_MM],
    ],
    dtype=np.float64,
)


class TableCalibrator:
    """Computes and applies perspective homography between image pixels and ITTF table mm."""

    def __init__(
        self,
        image_corners_px: Sequence[Sequence[float]],
        server_side: Literal["near", "far"] = "near",
        opponent_handedness: Handedness = "right",
    ) -> None:
        pts = np.asarray(image_corners_px, dtype=np.float64)
        if pts.shape != (4, 2):
            raise ValueError(
                f"image_corners_px must have shape (4, 2) [TL, TR, BR, BL], got {pts.shape}"
            )
        self.image_corners_px = pts
        self.server_side = server_side
        self.opponent_handedness = opponent_handedness

        h_mat, _ = cv2.findHomography(pts, CANONICAL_TABLE_CORNERS_MM, method=0)
        if h_mat is None or not np.all(np.isfinite(h_mat)):
            raise ValueError("Degenerate corner points: unable to compute homography matrix")

        self.homography: np.ndarray = h_mat
        self.inv_homography: np.ndarray = np.linalg.inv(h_mat)
        self.reprojection_error_mm: float = self._compute_reprojection_error()

    def _compute_reprojection_error(self) -> float:
        projected = np.array(
            [self.pixel_to_table_mm(p[0], p[1]) for p in self.image_corners_px],
            dtype=np.float64,
        )
        diffs = np.linalg.norm(projected - CANONICAL_TABLE_CORNERS_MM, axis=1)
        return float(np.mean(diffs))

    def pixel_to_table_mm(self, u: float, v: float) -> tuple[float, float]:
        """Project image pixel (u, v) to table physical coordinates (x_mm, y_mm)."""
        vec = np.array([float(u), float(v), 1.0], dtype=np.float64)
        mapped = self.homography @ vec
        if abs(mapped[2]) < 1e-9:
            raise ValueError("Homography projection denominator is near zero")
        return float(mapped[0] / mapped[2]), float(mapped[1] / mapped[2])

    def table_mm_to_pixel(self, x_mm: float, y_mm: float) -> tuple[float, float]:
        """Project table physical coordinates (x_mm, y_mm) back to image pixels (u, v)."""
        vec = np.array([float(x_mm), float(y_mm), 1.0], dtype=np.float64)
        mapped = self.inv_homography @ vec
        if abs(mapped[2]) < 1e-9:
            raise ValueError("Inverse homography projection denominator is near zero")
        return float(mapped[0] / mapped[2]), float(mapped[1] / mapped[2])

    def is_on_table(self, x_mm: float, y_mm: float, margin_mm: float = 45.0) -> bool:
        """Check whether projected coordinates lie within the ITTF surface (+ tolerance)."""
        return (
            -margin_mm <= x_mm <= TABLE_WIDTH_MM + margin_mm
            and -margin_mm <= y_mm <= TABLE_LENGTH_MM + margin_mm
        )

    def table_polygon_px(self, expand_px: int = 0) -> np.ndarray:
        """Return integer polygon vertices of the calibrated table in image pixels."""
        poly = self.image_corners_px.copy()
        if expand_px != 0:
            center = np.mean(poly, axis=0)
            vectors = poly - center
            norms = np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-6)
            poly = poly + (vectors / norms) * expand_px
        return np.round(poly).astype(np.int32)

    def classify_placement(
        self, x_mm: float, y_mm: float
    ) -> tuple[Literal["opponent", "self"], Placement]:
        """Map physical (x_mm, y_mm) to half ('opponent' | 'self') and 3x3 tactical zone.

        Coordinate convention (server_side='near'):
        - Opponent half: 0 <= y_mm <= 1370 (0 = opponent endline, 1370 = net)
          - short:     distance from net <= 457 mm (y in [913, 1370])
          - half_long: distance from net in (457, 913] mm (y in [457, 913))
          - long:      near endline (y < 457)
        - Facing a right-handed opponent from near side:
          - Left third (x < 508.3 mm)  -> opponent forehand
          - Middle third               -> middle
          - Right third (x > 1016.7 mm)-> opponent backhand
          Mirrored when opponent_handedness == 'left'.
        """
        clamped_x = float(np.clip(x_mm, 0.0, TABLE_WIDTH_MM))
        clamped_y = float(np.clip(y_mm, 0.0, TABLE_LENGTH_MM))

        if self.server_side == "near":
            half: Literal["opponent", "self"] = (
                "opponent" if clamped_y <= NET_Y_MM else "self"
            )
            dist_from_net = abs(NET_Y_MM - clamped_y)
        else:
            half = "opponent" if clamped_y >= NET_Y_MM else "self"
            dist_from_net = abs(clamped_y - NET_Y_MM)

        third_depth = NET_Y_MM / 3.0  # ~456.7 mm
        if dist_from_net <= third_depth:
            depth: TableDepth = "short"
        elif dist_from_net <= 2.0 * third_depth:
            depth = "half_long"
        else:
            depth = "long"

        third_width = TABLE_WIDTH_MM / 3.0  # ~508.3 mm
        if clamped_x < third_width:
            side: TableSide = (
                "forehand" if self.opponent_handedness == "right" else "backhand"
            )
        elif clamped_x <= 2.0 * third_width:
            side = "middle"
        else:
            side = "backhand" if self.opponent_handedness == "right" else "forehand"

        return half, Placement(side=side, depth=depth)

    def to_schema(self) -> TelemetryCalibration:
        return TelemetryCalibration(
            table_width_mm=TABLE_WIDTH_MM,
            table_length_mm=TABLE_LENGTH_MM,
            image_corners_px=self.image_corners_px.tolist(),
            homography_matrix=self.homography.tolist(),
            reprojection_error_mm=self.reprojection_error_mm,
            server_side=self.server_side,
            opponent_handedness=self.opponent_handedness,
        )


def estimate_default_corners(width: int, height: int) -> list[list[float]]:
    """Reasonable trapezoidal fallback when a user hasn't calibrated yet (near-behind camera)."""
    return [
        [width * 0.28, height * 0.34],  # Far-Left (TL)
        [width * 0.72, height * 0.34],  # Far-Right (TR)
        [width * 0.86, height * 0.78],  # Near-Right (BR)
        [width * 0.14, height * 0.78],  # Near-Left (BL)
    ]


def interactive_select_corners(video_path: str) -> list[list[float]]:
    """Open frame 0 in an OpenCV window and let the user click the 4 table corners [TL, TR, BR, BL]."""
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise FileNotFoundError(f"Unable to open video: {video_path}")
    ok, frame = cap.read()
    cap.release()
    if not ok or frame is None:
        raise RuntimeError(f"Unable to read first frame from: {video_path}")

    points: list[list[float]] = []
    labels = ["1: Far-Left (TL)", "2: Far-Right (TR)", "3: Near-Right (BR)", "4: Near-Left (BL)"]
    window_name = "PingPong Lab Calibration - Click 4 Table Corners (ESC to cancel)"

    def on_mouse(event: int, x: int, y: int, _flags: int, _param: object) -> None:
        if event == cv2.EVENT_LBUTTONDOWN and len(points) < 4:
            points.append([float(x), float(y)])

    cv2.namedWindow(window_name, cv2.WINDOW_NORMAL)
    cv2.setMouseCallback(window_name, on_mouse)

    while True:
        canvas = frame.copy()
        prompt = (
            f"Click {labels[len(points)]}"
            if len(points) < 4
            else "Press ENTER/SPACE to confirm, R to reset"
        )
        cv2.putText(
            canvas,
            prompt,
            (20, 36),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.85,
            (0, 255, 180),
            2,
            cv2.LINE_AA,
        )
        for idx, pt in enumerate(points):
            p = (int(pt[0]), int(pt[1]))
            cv2.circle(canvas, p, 7, (0, 140, 255), -1)
            cv2.putText(
                canvas,
                str(idx + 1),
                (p[0] + 10, p[1] - 8),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (255, 255, 255),
                2,
            )
        if len(points) >= 2:
            arr = np.array(points, dtype=np.int32).reshape((-1, 1, 2))
            cv2.polylines(canvas, [arr], isClosed=(len(points) == 4), color=(0, 230, 140), thickness=2)

        cv2.imshow(window_name, canvas)
        key = cv2.waitKey(30) & 0xFF
        if key == 27:  # ESC
            cv2.destroyAllWindows()
            raise KeyboardInterrupt("Calibration cancelled by user")
        if key in (ord("r"), ord("R")):
            points.clear()
        if len(points) == 4 and key in (13, 32):  # ENTER or SPACE
            break

    cv2.destroyAllWindows()
    return points
