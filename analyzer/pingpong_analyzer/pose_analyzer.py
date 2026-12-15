"""Stroke cadence, forehand/backhand side, and recovery speed analysis.

Supports three pluggable backends in priority order:
1. MediaPipe Pose (if `mediapipe` is installed)
2. Ultralytics YOLO-Pose (if `ultralytics` is installed)
3. Pure OpenCV Dense Optical Flow fallback (zero extra ML weights required)
"""

from __future__ import annotations

import importlib.util
from typing import Literal, Optional, Sequence
import cv2
import numpy as np
from scipy.ndimage import uniform_filter1d
from scipy.signal import find_peaks

from .schema import Handedness, PoseBackend, TelemetryPoseMetrics, TelemetrySwingEvent


def resolve_pose_backend(preferred: Literal["auto", "mediapipe", "yolo", "optical_flow"] = "auto") -> PoseBackend:
    has_mp = importlib.util.find_spec("mediapipe") is not None
    has_yolo = importlib.util.find_spec("ultralytics") is not None

    if preferred == "mediapipe" and has_mp:
        return "mediapipe_pose"
    if preferred == "yolo" and has_yolo:
        return "yolo_pose"
    if preferred == "optical_flow":
        return "optical_flow_fallback"

    if has_mp:
        return "mediapipe_pose"
    if has_yolo:
        return "yolo_pose"
    return "optical_flow_fallback"


def _compute_swing_events_from_series(
    timestamps: np.ndarray,
    speeds: np.ndarray,
    lateral_offsets: np.ndarray,
    handedness: Handedness,
    base_confidence: float,
) -> list[TelemetrySwingEvent]:
    """Identify stroke peaks, classify FH/BH side, and compute recovery-to-ready time."""
    if timestamps.size < 4 or speeds.size < 4:
        return []

    dt = float(np.median(np.diff(timestamps)))
    smooth_speed = uniform_filter1d(speeds.astype(np.float64), size=max(1, int(round(0.12 / max(dt, 1e-3)))))
    p90 = float(np.percentile(smooth_speed, 90))
    if p90 < 1e-5:
        return []

    norm_speed = smooth_speed / max(p90, 1e-6)
    min_dist = max(1, int(round(0.32 / max(dt, 1e-3))))
    peaks, _ = find_peaks(norm_speed, height=0.62, prominence=0.22, distance=min_dist)

    events: list[TelemetrySwingEvent] = []
    for pk in peaks:
        t_pk = float(timestamps[pk])
        peak_val = float(norm_speed[pk])

        # Classify FH vs BH using dominant wrist / motion offset relative to player torso midline
        lat = float(lateral_offsets[pk]) if pk < lateral_offsets.size else 0.0
        if abs(lat) < 0.04:
            side: Literal["forehand", "backhand", "neutral"] = "neutral"
        elif handedness == "right":
            side = "forehand" if lat > 0 else "backhand"
        else:
            side = "forehand" if lat < 0 else "backhand"

        # Recovery time: time after swing peak until speed returns below 35% of peak (ready stance)
        recovery_sec: Optional[float] = None
        settle_threshold = max(0.28, peak_val * 0.35)
        max_lookahead = min(len(norm_speed) - 1, pk + int(round(1.2 / max(dt, 1e-3))))
        for j in range(pk + 1, max_lookahead + 1):
            if norm_speed[j] <= settle_threshold:
                recovery_sec = float(timestamps[j] - t_pk)
                break

        conf = float(np.clip(base_confidence + 0.12 * min(1.0, peak_val - 0.5), 0.35, 0.94))
        events.append(
            TelemetrySwingEvent(
                timestamp_sec=t_pk,
                side=side,
                recovery_time_sec=recovery_sec,
                peak_speed_norm=peak_val,
                confidence=conf,
            )
        )

    return events


def _summarize_pose_events(
    backend: PoseBackend, events: list[TelemetrySwingEvent]
) -> TelemetryPoseMetrics:
    if not events:
        return TelemetryPoseMetrics(
            backend=backend,
            dominant_side="unknown",
            avg_swing_interval_sec=None,
            avg_recovery_time_sec=None,
            peak_wrist_speed_norm=None,
            swing_events=[],
        )

    intervals = [
        events[i].timestamp_sec - events[i - 1].timestamp_sec
        for i in range(1, len(events))
        if events[i].timestamp_sec > events[i - 1].timestamp_sec
    ]
    recoveries = [e.recovery_time_sec for e in events if e.recovery_time_sec is not None]
    fh = sum(1 for e in events if e.side == "forehand")
    bh = sum(1 for e in events if e.side == "backhand")

    if fh == 0 and bh == 0:
        dom: Literal["forehand", "backhand", "mixed", "unknown"] = "unknown"
    elif fh >= bh * 1.5:
        dom = "forehand"
    elif bh >= fh * 1.5:
        dom = "backhand"
    else:
        dom = "mixed"

    return TelemetryPoseMetrics(
        backend=backend,
        dominant_side=dom,
        avg_swing_interval_sec=float(np.mean(intervals)) if intervals else None,
        avg_recovery_time_sec=float(np.mean(recoveries)) if recoveries else None,
        peak_wrist_speed_norm=float(max(e.peak_speed_norm for e in events)),
        swing_events=events,
    )


class PoseStrokeAnalyzer:
    """Analyzes near-side player swing cadence, FH/BH tendency, and recovery speed."""

    def __init__(
        self,
        handedness: Handedness = "right",
        preferred_backend: Literal["auto", "mediapipe", "yolo", "optical_flow"] = "auto",
    ) -> None:
        self.handedness = handedness
        self.backend = resolve_pose_backend(preferred_backend)

    def analyze_rally(
        self,
        frames: Sequence[np.ndarray],
        timestamps_sec: Sequence[float],
    ) -> TelemetryPoseMetrics:
        if len(frames) < 5:
            return _summarize_pose_events(self.backend, [])

        if self.backend == "mediapipe_pose":
            return self._analyze_mediapipe(frames, timestamps_sec)
        if self.backend == "yolo_pose":
            return self._analyze_yolo(frames, timestamps_sec)
        return self._analyze_optical_flow(frames, timestamps_sec)

    def _analyze_mediapipe(
        self, frames: Sequence[np.ndarray], timestamps_sec: Sequence[float]
    ) -> TelemetryPoseMetrics:
        import mediapipe as mp  # type: ignore

        pose_cls = mp.solutions.pose.Pose
        wrist_idx = 16 if self.handedness == "right" else 15
        l_sh, r_sh = 11, 12

        ts_list: list[float] = []
        wrist_pts: list[tuple[float, float]] = []
        lat_offsets: list[float] = []

        with pose_cls(static_image_mode=False, model_complexity=1, min_detection_confidence=0.5) as pose:
            for frame, ts in zip(frames, timestamps_sec):
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                res = pose.process(rgb)
                if not res.pose_landmarks:
                    continue
                lm = res.pose_landmarks.landmark
                mid_x = 0.5 * (lm[l_sh].x + lm[r_sh].x)
                shoulder_w = max(0.05, abs(lm[r_sh].x - lm[l_sh].x))
                wx, wy = lm[wrist_idx].x, lm[wrist_idx].y
                ts_list.append(float(ts))
                wrist_pts.append((wx / shoulder_w, wy / shoulder_w))
                lat_offsets.append((wx - mid_x) / shoulder_w)

        if len(ts_list) < 4:
            return self._analyze_optical_flow(frames, timestamps_sec)

        ts_arr = np.asarray(ts_list, dtype=np.float64)
        pts_arr = np.asarray(wrist_pts, dtype=np.float64)
        dt = np.maximum(np.diff(ts_arr), 1e-3)
        vels = np.linalg.norm(np.diff(pts_arr, axis=0), axis=1) / dt
        speeds = np.concatenate([[0.0], vels])

        events = _compute_swing_events_from_series(
            ts_arr, speeds, np.asarray(lat_offsets, dtype=np.float64), self.handedness, base_confidence=0.78
        )
        return _summarize_pose_events("mediapipe_pose", events)

    def _analyze_yolo(
        self, frames: Sequence[np.ndarray], timestamps_sec: Sequence[float]
    ) -> TelemetryPoseMetrics:
        from ultralytics import YOLO  # type: ignore

        model = YOLO("yolov8n-pose.pt")
        wrist_idx = 10 if self.handedness == "right" else 9
        l_sh, r_sh = 5, 6

        ts_list: list[float] = []
        wrist_pts: list[tuple[float, float]] = []
        lat_offsets: list[float] = []

        for frame, ts in zip(frames, timestamps_sec):
            results = model.predict(frame, verbose=False)
            if not results or results[0].keypoints is None or len(results[0].keypoints.xy) == 0:
                continue
            # Pick largest / nearest player (highest bounding box bottom y)
            kpts = results[0].keypoints.xy[0].cpu().numpy()
            if kpts.shape[0] <= max(wrist_idx, r_sh):
                continue
            mid_x = 0.5 * (kpts[l_sh, 0] + kpts[r_sh, 0])
            shoulder_w = max(20.0, abs(kpts[r_sh, 0] - kpts[l_sh, 0]))
            wx, wy = float(kpts[wrist_idx, 0]), float(kpts[wrist_idx, 1])
            ts_list.append(float(ts))
            wrist_pts.append((wx / shoulder_w, wy / shoulder_w))
            lat_offsets.append((wx - mid_x) / shoulder_w)

        if len(ts_list) < 4:
            return self._analyze_optical_flow(frames, timestamps_sec)

        ts_arr = np.asarray(ts_list, dtype=np.float64)
        pts_arr = np.asarray(wrist_pts, dtype=np.float64)
        dt = np.maximum(np.diff(ts_arr), 1e-3)
        vels = np.linalg.norm(np.diff(pts_arr, axis=0), axis=1) / dt
        speeds = np.concatenate([[0.0], vels])

        events = _compute_swing_events_from_series(
            ts_arr, speeds, np.asarray(lat_offsets, dtype=np.float64), self.handedness, base_confidence=0.78
        )
        return _summarize_pose_events("yolo_pose", events)

    def _analyze_optical_flow(
        self, frames: Sequence[np.ndarray], timestamps_sec: Sequence[float]
    ) -> TelemetryPoseMetrics:
        """CPU-friendly OpenCV optical-flow swing cadence & recovery fallback."""
        h, w = frames[0].shape[:2]
        # Focus on near-side player zone (lower 50% of frame)
        y0 = int(h * 0.45)
        scale = min(1.0, 240.0 / max(1, w))

        prev_gray: Optional[np.ndarray] = None
        ts_list: list[float] = []
        speeds: list[float] = []
        lat_offsets: list[float] = []

        for frame, ts in zip(frames, timestamps_sec):
            roi = frame[y0:, :]
            gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
            small = cv2.resize(
                gray,
                (max(16, int(roi.shape[1] * scale)), max(16, int(roi.shape[0] * scale))),
                interpolation=cv2.INTER_AREA,
            )
            if prev_gray is not None:
                flow = cv2.calcOpticalFlowFarneback(
                    prev_gray, small, None, 0.5, 2, 11, 2, 5, 1.1, 0
                )
                mag = np.hypot(flow[..., 0], flow[..., 1])
                energy = float(np.percentile(mag, 92))
                # Center-of-mass of active motion relative to horizontal center (-0.5..+0.5)
                weights = np.maximum(mag - np.median(mag), 0.0)
                w_sum = float(np.sum(weights))
                if w_sum > 1e-5:
                    xs = np.linspace(-0.5, 0.5, small.shape[1], dtype=np.float64)
                    com_x = float(np.sum(np.sum(weights, axis=0) * xs) / w_sum)
                else:
                    com_x = 0.0

                ts_list.append(float(ts))
                speeds.append(energy)
                lat_offsets.append(com_x)
            prev_gray = small

        events = _compute_swing_events_from_series(
            np.asarray(ts_list, dtype=np.float64),
            np.asarray(speeds, dtype=np.float64),
            np.asarray(lat_offsets, dtype=np.float64),
            self.handedness,
            base_confidence=0.58,
        )
        return _summarize_pose_events("optical_flow_fallback", events)
