"""End-to-end local CV/ML video analysis pipeline for PingPong Lab."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Optional, Sequence
import cv2
import numpy as np

from . import __version__
from .ball_tracker import track_rally_bounces
from .calibration import TableCalibrator, estimate_default_corners
from .pose_analyzer import PoseStrokeAnalyzer
from .rally_segmenter import (
    SegmentationConfig,
    export_highlight_video,
    segment_video_rallies,
)
from .schema import (
    Handedness,
    Placement,
    TelemetryAnalysisBundle,
    TelemetryBounce,
    TelemetryPoseMetrics,
    TelemetryRallyClip,
    TelemetrySummary,
    TelemetrySwingEvent,
    TelemetryVideoInfo,
)


@dataclass
class PipelineConfig:
    corners_px: Optional[Sequence[Sequence[float]]] = None
    server_side: Literal["near", "far"] = "near"
    player_handedness: Handedness = "right"
    opponent_handedness: Handedness = "right"
    pose_backend: Literal["auto", "mediapipe", "yolo", "optical_flow"] = "auto"
    segmentation: Optional[SegmentationConfig] = None
    max_rally_analysis_fps: float = 30.0
    export_highlights_path: Optional[str] = None


def _suggest_rally_stage(hit_count: int) -> str:
    if hit_count <= 2:
        return "serve_receive"
    if hit_count <= 4:
        return "third_fourth"
    if hit_count <= 6:
        return "short_rally"
    return "long_rally"


def _read_rally_frames(
    video_path: str,
    start_sec: float,
    end_sec: float,
    video_fps: float,
    max_fps: float = 30.0,
) -> tuple[list[np.ndarray], list[float], float]:
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise FileNotFoundError(f"Unable to open video: {video_path}")

    stride = max(1, int(round(video_fps / max(1.0, max_fps))))
    effective_fps = video_fps / stride
    start_frame = max(0, int(round(start_sec * video_fps)))
    end_frame = max(start_frame + 1, int(round(end_sec * video_fps)))

    cap.set(cv2.CAP_PROP_POS_FRAMES, start_frame)
    frames: list[np.ndarray] = []
    timestamps: list[float] = []

    idx = start_frame
    while idx <= end_frame:
        ok, frame = cap.read()
        if not ok or frame is None:
            break
        if (idx - start_frame) % stride == 0:
            frames.append(frame)
            timestamps.append(idx / max(video_fps, 1.0))
        idx += 1

    cap.release()
    return frames, timestamps, effective_fps


class TableTennisPipeline:
    """Runs calibration -> dead-time removal -> ball bounce tracking -> pose cadence -> JSON."""

    def __init__(self, config: Optional[PipelineConfig] = None) -> None:
        self.config = config or PipelineConfig()

    def run(self, video_path: str) -> TelemetryAnalysisBundle:
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise FileNotFoundError(f"Unable to open video: {video_path}")
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 30.0)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        cap.release()

        duration_sec = frame_count / fps if fps > 0 else 0.0
        corners = (
            self.config.corners_px
            if self.config.corners_px is not None
            else estimate_default_corners(width, height)
        )
        calibrator = TableCalibrator(
            corners,
            server_side=self.config.server_side,
            opponent_handedness=self.config.opponent_handedness,
        )

        # 1. Dead-time removal & rally segmentation
        windows, detected_duration = segment_video_rallies(
            video_path,
            roi_polygon=calibrator.table_polygon_px(),
            config=self.config.segmentation,
        )
        total_duration = max(duration_sec, detected_duration)

        if self.config.export_highlights_path and windows:
            export_highlight_video(video_path, windows, self.config.export_highlights_path)

        # 2. Per-rally ball bounce tracking & pose cadence
        pose_analyzer = PoseStrokeAnalyzer(
            handedness=self.config.player_handedness,
            preferred_backend=self.config.pose_backend,
        )

        rally_clips: list[TelemetryRallyClip] = []
        for idx, win in enumerate(windows, start=1):
            frames, timestamps, eff_fps = _read_rally_frames(
                video_path,
                win.start_sec,
                win.end_sec,
                fps,
                max_fps=self.config.max_rally_analysis_fps,
            )
            _, bounces = track_rally_bounces(frames, timestamps, eff_fps, calibrator)
            pose_metrics = pose_analyzer.analyze_rally(frames, timestamps)

            # First opponent-half bounce is the suggested serve placement
            opp_bounces = [b for b in bounces if b.half == "opponent"]
            suggested_serve = opp_bounces[0].placement if opp_bounces else None
            hit_estimate = max(
                win.estimated_hit_count,
                len(bounces),
                len(pose_metrics.swing_events) * 2,
            )

            rally_clips.append(
                TelemetryRallyClip(
                    clip_id=f"rally_{idx:03d}",
                    index=idx,
                    start_sec=win.start_sec,
                    end_sec=win.end_sec,
                    duration_sec=win.duration_sec,
                    confidence=win.confidence,
                    estimated_hit_count=hit_estimate,
                    bounces=bounces,
                    pose_metrics=pose_metrics,
                    suggested_rally_stage=_suggest_rally_stage(hit_estimate),
                    suggested_serve_placement=suggested_serve,
                )
            )

        active_play_sec = sum(r.duration_sec for r in rally_clips)
        dead_time_sec = max(0.0, total_duration - active_play_sec)
        dead_ratio = dead_time_sec / total_duration if total_duration > 0 else 0.0
        avg_rally_dur = active_play_sec / len(rally_clips) if rally_clips else 0.0

        swing_intervals = [
            r.pose_metrics.avg_swing_interval_sec
            for r in rally_clips
            if r.pose_metrics.avg_swing_interval_sec is not None
        ]
        recovery_times = [
            r.pose_metrics.avg_recovery_time_sec
            for r in rally_clips
            if r.pose_metrics.avg_recovery_time_sec is not None
        ]

        summary = TelemetrySummary(
            total_video_duration_sec=total_duration,
            active_play_duration_sec=active_play_sec,
            dead_time_removed_sec=dead_time_sec,
            dead_time_ratio=dead_ratio,
            rally_count=len(rally_clips),
            avg_rally_duration_sec=avg_rally_dur,
            detected_bounce_count=sum(len(r.bounces) for r in rally_clips),
            avg_swing_interval_sec=(
                float(np.mean(swing_intervals)) if swing_intervals else None
            ),
            avg_recovery_time_sec=(
                float(np.mean(recovery_times)) if recovery_times else None
            ),
        )

        return TelemetryAnalysisBundle(
            video=TelemetryVideoInfo(
                filename=video_path,
                fps=fps,
                width=width,
                height=height,
                duration_sec=total_duration,
            ),
            calibration=calibrator.to_schema(),
            rallies=rally_clips,
            summary=summary,
            analyzer_version=__version__,
        )


def build_demo_telemetry_bundle() -> TelemetryAnalysisBundle:
    """Generate a realistic schema-valid demo telemetry package (marked isDemo=True)."""
    calibrator = TableCalibrator(estimate_default_corners(1920, 1080), server_side="near", opponent_handedness="right")
    rallies = [
        TelemetryRallyClip(
            clip_id="demo_rally_001",
            index=1,
            start_sec=6.4,
            end_sec=11.2,
            duration_sec=4.8,
            confidence=0.91,
            estimated_hit_count=4,
            bounces=[
                TelemetryBounce(6.95, 290.0, 1080.0, "opponent", Placement("forehand", "short"), 0.88),
                TelemetryBounce(7.62, 1180.0, 2320.0, "self", Placement("backhand", "long"), 0.84),
                TelemetryBounce(8.30, 1290.0, 260.0, "opponent", Placement("backhand", "long"), 0.86),
            ],
            pose_metrics=TelemetryPoseMetrics(
                backend="mediapipe_pose",
                dominant_side="forehand",
                avg_swing_interval_sec=0.68,
                avg_recovery_time_sec=0.29,
                peak_wrist_speed_norm=2.64,
                swing_events=[
                    TelemetrySwingEvent(7.85, "forehand", 0.29, 2.64, 0.87),
                ],
            ),
            suggested_rally_stage="third_fourth",
            suggested_serve_placement=Placement("forehand", "short"),
        ),
        TelemetryRallyClip(
            clip_id="demo_rally_002",
            index=2,
            start_sec=28.5,
            end_sec=36.9,
            duration_sec=8.4,
            confidence=0.87,
            estimated_hit_count=8,
            bounces=[
                TelemetryBounce(29.10, 760.0, 1040.0, "opponent", Placement("middle", "short"), 0.85),
                TelemetryBounce(30.40, 320.0, 2410.0, "self", Placement("forehand", "long"), 0.82),
                TelemetryBounce(31.15, 240.0, 210.0, "opponent", Placement("forehand", "long"), 0.81),
                TelemetryBounce(32.55, 1190.0, 340.0, "opponent", Placement("backhand", "long"), 0.79),
            ],
            pose_metrics=TelemetryPoseMetrics(
                backend="mediapipe_pose",
                dominant_side="mixed",
                avg_swing_interval_sec=0.61,
                avg_recovery_time_sec=0.34,
                peak_wrist_speed_norm=2.91,
                swing_events=[
                    TelemetrySwingEvent(30.65, "forehand", 0.31, 2.91, 0.85),
                    TelemetrySwingEvent(31.95, "backhand", 0.37, 2.38, 0.81),
                ],
            ),
            suggested_rally_stage="long_rally",
            suggested_serve_placement=Placement("middle", "short"),
        ),
        TelemetryRallyClip(
            clip_id="demo_rally_003",
            index=3,
            start_sec=55.2,
            end_sec=59.1,
            duration_sec=3.9,
            confidence=0.64,
            estimated_hit_count=3,
            bounces=[
                TelemetryBounce(55.70, 1210.0, 680.0, "opponent", Placement("backhand", "half_long"), 0.62),
            ],
            pose_metrics=TelemetryPoseMetrics(
                backend="mediapipe_pose",
                dominant_side="backhand",
                avg_swing_interval_sec=0.72,
                avg_recovery_time_sec=0.41,
                peak_wrist_speed_norm=2.05,
                swing_events=[
                    TelemetrySwingEvent(56.80, "backhand", 0.41, 2.05, 0.66),
                ],
            ),
            suggested_rally_stage="third_fourth",
            suggested_serve_placement=Placement("backhand", "half_long"),
        ),
    ]
    total_dur = 82.0
    active_dur = sum(r.duration_sec for r in rallies)
    return TelemetryAnalysisBundle(
        video=TelemetryVideoInfo("demo_match_60fps.mp4", 60.0, 1920, 1080, total_dur),
        calibration=calibrator.to_schema(),
        rallies=rallies,
        summary=TelemetrySummary(
            total_video_duration_sec=total_dur,
            active_play_duration_sec=active_dur,
            dead_time_removed_sec=total_dur - active_dur,
            dead_time_ratio=(total_dur - active_dur) / total_dur,
            rally_count=len(rallies),
            avg_rally_duration_sec=active_dur / len(rallies),
            detected_bounce_count=sum(len(r.bounces) for r in rallies),
            avg_swing_interval_sec=0.67,
            avg_recovery_time_sec=0.35,
        ),
        analyzer_version=__version__,
        is_demo=True,
    )
