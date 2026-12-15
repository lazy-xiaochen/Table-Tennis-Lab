"""Typed telemetry data contract shared with the PingPong Lab TypeScript frontend."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
import json
import os
from typing import Any, Literal, Optional


TableSide = Literal["forehand", "middle", "backhand"]
TableDepth = Literal["short", "half_long", "long"]
Handedness = Literal["right", "left"]
PoseBackend = Literal["mediapipe_pose", "yolo_pose", "optical_flow_fallback"]


def sanitize_filename(path_or_name: str) -> str:
    """Strip directory paths so exported telemetry never leaks local OS user paths."""
    base = os.path.basename(path_or_name.replace("\\", "/")).strip()
    return base or "unknown_video.mp4"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


@dataclass
class Placement:
    side: TableSide
    depth: TableDepth

    def to_dict(self) -> dict[str, Any]:
        return {"side": self.side, "depth": self.depth}


@dataclass
class TelemetryVideoInfo:
    filename: str
    fps: float
    width: int
    height: int
    duration_sec: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "filename": sanitize_filename(self.filename),
            "fps": round(float(self.fps), 3),
            "width": int(self.width),
            "height": int(self.height),
            "durationSec": round(float(self.duration_sec), 3),
        }


@dataclass
class TelemetryCalibration:
    table_width_mm: float
    table_length_mm: float
    image_corners_px: list[list[float]]
    homography_matrix: list[list[float]]
    reprojection_error_mm: float
    server_side: Literal["near", "far"] = "near"
    opponent_handedness: Handedness = "right"

    def to_dict(self) -> dict[str, Any]:
        return {
            "tableWidthMm": round(float(self.table_width_mm), 2),
            "tableLengthMm": round(float(self.table_length_mm), 2),
            "imageCornersPx": [
                [round(float(pt[0]), 2), round(float(pt[1]), 2)]
                for pt in self.image_corners_px
            ],
            "homographyMatrix": [
                [round(float(v), 6) for v in row] for row in self.homography_matrix
            ],
            "reprojectionErrorMm": round(float(self.reprojection_error_mm), 3),
            "serverSide": self.server_side,
            "opponentHandedness": self.opponent_handedness,
        }


@dataclass
class TelemetryBounce:
    timestamp_sec: float
    table_x_mm: float
    table_y_mm: float
    half: Literal["opponent", "self"]
    placement: Placement
    confidence: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "timestampSec": round(float(self.timestamp_sec), 3),
            "tableXMm": round(float(self.table_x_mm), 1),
            "tableYMm": round(float(self.table_y_mm), 1),
            "half": self.half,
            "placement": self.placement.to_dict(),
            "confidence": round(max(0.0, min(1.0, float(self.confidence))), 3),
        }


@dataclass
class TelemetrySwingEvent:
    timestamp_sec: float
    side: Literal["forehand", "backhand", "neutral"]
    recovery_time_sec: Optional[float]
    peak_speed_norm: float
    confidence: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "timestampSec": round(float(self.timestamp_sec), 3),
            "side": self.side,
            "recoveryTimeSec": (
                round(float(self.recovery_time_sec), 3)
                if self.recovery_time_sec is not None
                else None
            ),
            "peakSpeedNorm": round(float(self.peak_speed_norm), 3),
            "confidence": round(max(0.0, min(1.0, float(self.confidence))), 3),
        }


@dataclass
class TelemetryPoseMetrics:
    backend: PoseBackend
    dominant_side: Literal["forehand", "backhand", "mixed", "unknown"]
    avg_swing_interval_sec: Optional[float]
    avg_recovery_time_sec: Optional[float]
    peak_wrist_speed_norm: Optional[float]
    swing_events: list[TelemetrySwingEvent] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "backend": self.backend,
            "dominantSide": self.dominant_side,
            "avgSwingIntervalSec": (
                round(float(self.avg_swing_interval_sec), 3)
                if self.avg_swing_interval_sec is not None
                else None
            ),
            "avgRecoveryTimeSec": (
                round(float(self.avg_recovery_time_sec), 3)
                if self.avg_recovery_time_sec is not None
                else None
            ),
            "peakWristSpeedNorm": (
                round(float(self.peak_wrist_speed_norm), 3)
                if self.peak_wrist_speed_norm is not None
                else None
            ),
            "swingEvents": [ev.to_dict() for ev in self.swing_events],
        }


@dataclass
class TelemetryRallyClip:
    clip_id: str
    index: int
    start_sec: float
    end_sec: float
    duration_sec: float
    confidence: float
    estimated_hit_count: int
    bounces: list[TelemetryBounce] = field(default_factory=list)
    pose_metrics: TelemetryPoseMetrics = field(
        default_factory=lambda: TelemetryPoseMetrics(
            backend="optical_flow_fallback",
            dominant_side="unknown",
            avg_swing_interval_sec=None,
            avg_recovery_time_sec=None,
            peak_wrist_speed_norm=None,
            swing_events=[],
        )
    )
    suggested_rally_stage: Optional[str] = None
    suggested_serve_placement: Optional[Placement] = None

    def to_dict(self) -> dict[str, Any]:
        suggested: dict[str, Any] = {}
        if self.suggested_rally_stage:
            suggested["rallyStage"] = self.suggested_rally_stage
        if self.suggested_serve_placement:
            suggested["servePlacement"] = self.suggested_serve_placement.to_dict()
        return {
            "clipId": self.clip_id,
            "index": int(self.index),
            "startSec": round(float(self.start_sec), 3),
            "endSec": round(float(self.end_sec), 3),
            "durationSec": round(float(self.duration_sec), 3),
            "confidence": round(max(0.0, min(1.0, float(self.confidence))), 3),
            "estimatedHitCount": int(self.estimated_hit_count),
            "bounces": [b.to_dict() for b in self.bounces],
            "poseMetrics": self.pose_metrics.to_dict(),
            "suggestedFields": suggested,
        }


@dataclass
class TelemetrySummary:
    total_video_duration_sec: float
    active_play_duration_sec: float
    dead_time_removed_sec: float
    dead_time_ratio: float
    rally_count: int
    avg_rally_duration_sec: float
    detected_bounce_count: int
    avg_swing_interval_sec: Optional[float]
    avg_recovery_time_sec: Optional[float]

    def to_dict(self) -> dict[str, Any]:
        return {
            "totalVideoDurationSec": round(float(self.total_video_duration_sec), 3),
            "activePlayDurationSec": round(float(self.active_play_duration_sec), 3),
            "deadTimeRemovedSec": round(float(self.dead_time_removed_sec), 3),
            "deadTimeRatio": round(max(0.0, min(1.0, float(self.dead_time_ratio))), 4),
            "rallyCount": int(self.rally_count),
            "avgRallyDurationSec": round(float(self.avg_rally_duration_sec), 3),
            "detectedBounceCount": int(self.detected_bounce_count),
            "avgSwingIntervalSec": (
                round(float(self.avg_swing_interval_sec), 3)
                if self.avg_swing_interval_sec is not None
                else None
            ),
            "avgRecoveryTimeSec": (
                round(float(self.avg_recovery_time_sec), 3)
                if self.avg_recovery_time_sec is not None
                else None
            ),
        }


@dataclass
class TelemetryAnalysisBundle:
    video: TelemetryVideoInfo
    calibration: TelemetryCalibration
    rallies: list[TelemetryRallyClip]
    summary: TelemetrySummary
    analyzer_version: str = "0.1.0"
    generated_at: str = field(default_factory=utc_now_iso)
    is_demo: bool = False

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "schemaVersion": 1,
            "appName": "PingPong Lab Telemetry",
            "analyzerVersion": self.analyzer_version,
            "generatedAt": self.generated_at,
            "video": self.video.to_dict(),
            "calibration": self.calibration.to_dict(),
            "rallies": [r.to_dict() for r in self.rallies],
            "summary": self.summary.to_dict(),
        }
        if self.is_demo:
            payload["isDemo"] = True
        return payload

    def to_json(self, indent: int = 2) -> str:
        return json.dumps(self.to_dict(), ensure_ascii=False, indent=indent)

    def save_json(self, output_path: str) -> None:
        os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(self.to_json(indent=2))


__all__ = [
    "asdict",
    "sanitize_filename",
    "utc_now_iso",
    "Placement",
    "TelemetryVideoInfo",
    "TelemetryCalibration",
    "TelemetryBounce",
    "TelemetrySwingEvent",
    "TelemetryPoseMetrics",
    "TelemetryRallyClip",
    "TelemetrySummary",
    "TelemetryAnalysisBundle",
]
