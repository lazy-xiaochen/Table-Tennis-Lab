"""Ball detection, 2D Kalman tracking, and table bounce placement estimation."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional, Sequence
import cv2
import numpy as np

from .calibration import TableCalibrator
from .schema import TelemetryBounce


@dataclass
class TrackPoint:
    timestamp_sec: float
    u_px: float
    v_px: float
    vx_px_s: float
    vy_px_s: float
    detected: bool


class BallKalmanTracker:
    """Constant-velocity 2D Kalman Filter for smoothing fast 40mm table tennis ball tracks."""

    def __init__(self, dt: float = 1.0 / 30.0) -> None:
        self.dt = max(1e-4, float(dt))
        self.kf = cv2.KalmanFilter(4, 2)
        self.kf.transitionMatrix = np.array(
            [
                [1, 0, self.dt, 0],
                [0, 1, 0, self.dt],
                [0, 0, 1, 0],
                [0, 0, 0, 1],
            ],
            dtype=np.float32,
        )
        self.kf.measurementMatrix = np.array(
            [
                [1, 0, 0, 0],
                [0, 1, 0, 0],
            ],
            dtype=np.float32,
        )
        self.kf.processNoiseCov = np.eye(4, dtype=np.float32) * 2.5
        self.kf.measurementNoiseCov = np.eye(2, dtype=np.float32) * 4.0
        self.kf.errorCovPost = np.eye(4, dtype=np.float32) * 50.0
        self.initialized = False
        self.missed_frames = 0

    def update(self, measurement: Optional[tuple[float, float]]) -> Optional[tuple[float, float, float, float]]:
        """Step filter with optional (u, v) pixel measurement -> (u, v, vx, vy)."""
        if measurement is not None:
            meas = np.array([[np.float32(measurement[0])], [np.float32(measurement[1])]])
            if not self.initialized:
                self.kf.statePost = np.array(
                    [[meas[0, 0]], [meas[1, 0]], [0.0], [0.0]], dtype=np.float32
                )
                self.initialized = True
                self.missed_frames = 0
                return float(meas[0, 0]), float(meas[1, 0]), 0.0, 0.0

            self.kf.predict()
            corrected = self.kf.correct(meas)
            self.missed_frames = 0
            return (
                float(corrected[0, 0]),
                float(corrected[1, 0]),
                float(corrected[2, 0]),
                float(corrected[3, 0]),
            )

        if not self.initialized:
            return None

        self.missed_frames += 1
        if self.missed_frames > 6:
            self.initialized = False
            return None

        pred = self.kf.predict()
        return (
            float(pred[0, 0]),
            float(pred[1, 0]),
            float(pred[2, 0]),
            float(pred[3, 0]),
        )


def detect_ball_candidate(
    prev_gray: np.ndarray,
    curr_frame: np.ndarray,
    next_gray: np.ndarray,
    search_mask: Optional[np.ndarray] = None,
    last_pos: Optional[tuple[float, float]] = None,
) -> Optional[tuple[float, float]]:
    """Detect a bright fast-moving white/orange ball using 3-frame difference + HSV bright filter."""
    curr_gray = cv2.cvtColor(curr_frame, cv2.COLOR_BGR2GRAY)
    diff1 = cv2.absdiff(curr_gray, prev_gray)
    diff2 = cv2.absdiff(next_gray, curr_gray)
    motion = cv2.bitwise_and(
        cv2.threshold(diff1, 20, 255, cv2.THRESH_BINARY)[1],
        cv2.threshold(diff2, 20, 255, cv2.THRESH_BINARY)[1],
    )

    hsv = cv2.cvtColor(curr_frame, cv2.COLOR_BGR2HSV)
    # Bright white ball OR bright orange ball
    white_mask = cv2.inRange(hsv, np.array([0, 0, 175]), np.array([180, 75, 255]))
    orange_mask = cv2.inRange(hsv, np.array([8, 120, 150]), np.array([30, 255, 255]))
    color_mask = cv2.bitwise_or(white_mask, orange_mask)

    combined = cv2.bitwise_and(motion, color_mask)
    if search_mask is not None:
        combined = cv2.bitwise_and(combined, search_mask)

    combined = cv2.morphologyEx(combined, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(combined, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None

    best_score = -1e9
    best_center: Optional[tuple[float, float]] = None

    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area < 4.0 or area > 420.0:
            continue
        perimeter = cv2.arcLength(cnt, True)
        if perimeter <= 1e-3:
            continue
        circularity = 4.0 * np.pi * area / (perimeter * perimeter)
        if circularity < 0.35:
            continue

        moments = cv2.moments(cnt)
        if moments["m00"] <= 1e-5:
            continue
        cx = moments["m10"] / moments["m00"]
        cy = moments["m01"] / moments["m00"]

        dist_penalty = 0.0
        if last_pos is not None:
            dist = float(np.hypot(cx - last_pos[0], cy - last_pos[1]))
            if dist > 180.0:
                continue
            dist_penalty = dist * 0.015

        score = circularity * 2.0 - dist_penalty
        if score > best_score:
            best_score = score
            best_center = (float(cx), float(cy))

    return best_center


def detect_bounces_from_track(
    track: Sequence[TrackPoint],
    calibrator: TableCalibrator,
    min_bounce_gap_sec: float = 0.25,
) -> list[TelemetryBounce]:
    """Identify table bounces from vertical-velocity inflection points and project onto ITTF table."""
    if len(track) < 5:
        return []

    bounces: list[TelemetryBounce] = []
    last_bounce_t = -1e9

    for i in range(2, len(track) - 2):
        prev_pt = track[i - 1]
        curr_pt = track[i]
        next_pt = track[i + 1]

        # In image coordinates, +v points downward.
        # A bounce corresponds to a local maximum of v (ball descending then ascending).
        dv_before = curr_pt.v_px - prev_pt.v_px
        dv_after = next_pt.v_px - curr_pt.v_px
        dv_before2 = prev_pt.v_px - track[i - 2].v_px
        dv_after2 = track[i + 2].v_px - next_pt.v_px

        is_local_bottom = (
            dv_before > 1.2
            and dv_after < -1.2
            and (dv_before + dv_before2) > 2.5
            and (dv_after + dv_after2) < -2.5
        )
        if not is_local_bottom:
            continue
        if (curr_pt.timestamp_sec - last_bounce_t) < min_bounce_gap_sec:
            continue

        x_mm, y_mm = calibrator.pixel_to_table_mm(curr_pt.u_px, curr_pt.v_px)
        if not calibrator.is_on_table(x_mm, y_mm, margin_mm=60.0):
            continue

        half, placement = calibrator.classify_placement(x_mm, y_mm)

        # Confidence combines direct detection support + sharpness of bounce inflection
        local_detected = sum(1 for pt in track[i - 2 : i + 3] if pt.detected) / 5.0
        sharpness = min(1.0, abs(dv_before - dv_after) / 16.0)
        on_surface_bonus = 0.1 if calibrator.is_on_table(x_mm, y_mm, margin_mm=0.0) else -0.1
        confidence = float(np.clip(0.35 + 0.35 * local_detected + 0.25 * sharpness + on_surface_bonus, 0.3, 0.95))

        bounces.append(
            TelemetryBounce(
                timestamp_sec=curr_pt.timestamp_sec,
                table_x_mm=float(np.clip(x_mm, 0.0, 1525.0)),
                table_y_mm=float(np.clip(y_mm, 0.0, 2740.0)),
                half=half,
                placement=placement,
                confidence=confidence,
            )
        )
        last_bounce_t = curr_pt.timestamp_sec

    return bounces


def track_rally_bounces(
    frames: Sequence[np.ndarray],
    timestamps_sec: Sequence[float],
    fps: float,
    calibrator: TableCalibrator,
) -> tuple[list[TrackPoint], list[TelemetryBounce]]:
    """Run ball detection + Kalman tracking + bounce projection on a rally frame sequence."""
    if len(frames) < 5:
        return [], []

    h, w = frames[0].shape[:2]
    search_mask = np.zeros((h, w), dtype=np.uint8)
    expanded_poly = calibrator.table_polygon_px(expand_px=max(40, int(h * 0.18)))
    cv2.fillPoly(search_mask, [expanded_poly], 255)

    grays = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for f in frames]
    tracker = BallKalmanTracker(dt=1.0 / max(fps, 1.0))
    track: list[TrackPoint] = []
    last_pos: Optional[tuple[float, float]] = None

    for i in range(1, len(frames) - 1):
        cand = detect_ball_candidate(
            grays[i - 1], frames[i], grays[i + 1], search_mask=search_mask, last_pos=last_pos
        )
        state = tracker.update(cand)
        if state is not None:
            u, v, vx, vy = state
            last_pos = (u, v)
            track.append(
                TrackPoint(
                    timestamp_sec=float(timestamps_sec[i]),
                    u_px=u,
                    v_px=v,
                    vx_px_s=vx,
                    vy_px_s=vy,
                    detected=(cand is not None),
                )
            )
        else:
            last_pos = None

    bounces = detect_bounces_from_track(track, calibrator)
    return track, bounces
